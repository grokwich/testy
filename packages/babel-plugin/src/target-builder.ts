/**
 * VerifyTarget builder for Testy verification system.
 *
 * This module is responsible for assembling VerifyAST and expression
 * nodes into the final VerifyTarget structure.
 */

import { VerifyAST } from './dsl-parser.js';
import { ExprNodes, ExprNode, TestyError, UserError, InternalError } from './expr-generator.js';

// Re-export error types for tests
export { UserError, InternalError };

/**
 * Error for verification builder failures.
 * This is a module-specific internal error type.
 */
class VerifyBuilderError extends TestyError {
    constructor(message: string, details: Record<string, any> = {}) {
        super(message, details);
        this.name = 'VerifyBuilderError';
    }
}

// Define VerifyTarget locally to avoid import issues
export interface VerifyTarget {
    verify: {
        code: string;
        loc: [number, number];
        nodes: ExprNodes;
    };
    msg?: {
        template: string;
        loc: [number, number];
    };
    with: Array<{
        name: string;
        code: string;
        loc: [number, number];
        nodes: ExprNodes;
    }>;
    throws?: {
        errorType: any;
        loc?: [number, number];
    };
    enabled?: boolean;
}

import { getLogger, LogLevel } from '@cmdr-dev/testy-shared';

// Module logger
const logger = getLogger('babel-plugin:verify-builder');


/**
 * Generate a VerifyTarget from a VerifyAST and expression nodes.
 *
 * @param VerifyAST VerifyAST from VerifyDLS parser
 * @param verifyExprNodes Expression nodes for verify expression
 * @param withExprNodes Expression nodes for with expressions
 * @param suppressErrors Whether to suppress errors or throw them (default: false)
 * @returns Final VerifyTarget structure
 */
export function buildVerifyTarget(
    VerifyAST: VerifyAST,
    verifyExprNodes: ExprNodes,
    withExprNodes: ExprNodes[],
    suppressErrors: boolean = false
): VerifyTarget {
    try {
        logger.debug('Generating VerifyTarget');
        // Validate inputs
        validateInputs(VerifyAST, verifyExprNodes, withExprNodes);

        // Build verify target
        const verifyTarget: VerifyTarget = {
            verify: {
                code: VerifyAST.verify.expression,
                loc: VerifyAST.verify.loc,
                nodes: verifyExprNodes
            },
            with: []
        };

        // Add message if present
        if (VerifyAST.msg) {
            verifyTarget.msg = {
                template: VerifyAST.msg.template,
                loc: VerifyAST.msg.loc
            };
        }

        // Add with expressions
        VerifyAST.with.forEach((withItem, index) => {
            verifyTarget.with.push({
                name: withItem.name,
                code: withItem.expression,
                loc: withItem.loc,
                nodes: withExprNodes[index]
            });
        });

        // Add throws if present
        if (VerifyAST.throws) {
            verifyTarget.throws = {
                errorType: VerifyAST.throws.errorType,
                loc: VerifyAST.throws.loc
            };
        }

        // Add enabled flag if present
        if (VerifyAST.enabled !== undefined) {
            verifyTarget.enabled = VerifyAST.enabled;
        }

        // Final validation of the complete structure
        validateFinalStructure(verifyTarget);

        logger.debug('VerifyTarget generated successfully');
        return verifyTarget;
    } catch (err: unknown) {
        // Handle builder errors based on type and configuration
        return handleBuilderError(err, VerifyAST, suppressErrors);
    }
}

/**
 * Validate inputs to the builder.
 *
 * @param VerifyAST VerifyAST to validate
 * @param verifyExprNodes Verify expression nodes
 * @param withExprNodes With expression nodes
 * @throws Error if inputs are invalid
 */
function validateInputs(
    VerifyAST: VerifyAST,
    verifyExprNodes: ExprNodes,
    withExprNodes: ExprNodes[]
): void {
    // Verify AST is required
    if (!VerifyAST.verify || !VerifyAST.verify.expression) {
        throw new UserError({
            code: 'MISSING_VERIFICATION_EXPRESSION',
            message: 'Missing verification expression',
            details: { VerifyAST }
        });
    }

    // Verify expression nodes are required
    if (!verifyExprNodes || Object.keys(verifyExprNodes).length === 0) {
        throw new InternalError({
            code: 'MISSING_VERIFY_NODES',
            message: 'Missing verify expression nodes',
            details: {
                VerifyAST,
                verifyExprNodes
            }
        });
    }

    // With expression nodes must match with expressions
    if (VerifyAST.with.length !== withExprNodes.length) {
        throw new InternalError({
            code: 'WITH_NODES_MISMATCH',
            message: 'With expression nodes count mismatch',
            details: {
                sourceWithCount: VerifyAST.with.length,
                nodesWithCount: withExprNodes.length,
                VerifyAST,
                withExprNodes
            }
        });
    }
}

/**
 * Validate the final VerifyTarget structure.
 *
 * @param verifyTarget VerifyTarget to validate
 * @throws Error if structure is invalid
 */
function validateFinalStructure(verifyTarget: VerifyTarget): void {
    // Template variables must match with expression names
    if (verifyTarget.msg) {
        const templateVars = extractTemplateVariables(verifyTarget.msg.template);

        for (const variable of templateVars) {
            const found = verifyTarget.with.some(w => w.name === variable);

            if (!found) {
                throw new UserError({
                    code: 'MISSING_TEMPLATE_VARIABLE',
                    message: `Message template variable not found: ${variable}`,
                    details: {
                        variable,
                        template: verifyTarget.msg.template,
                        withVariables: verifyTarget.with.map(w => w.name)
                    }
                });
            }
        }
    }

    // All nodes must have evaluators
    validateAllNodesHaveEvaluators(verifyTarget);

    // Check for invalid structure and cycles
    validateExpressionStructure(verifyTarget);
}

/**
 * Find the root node in an expression.
 *
 * @param nodes Expression nodes
 * @returns Root node or undefined if not found
 */
function findRootNode(nodes: ExprNodes): ExprNode | undefined {
    return Object.values(nodes).find(node => node.parent === null);
}

/**
 * Extract variable names from a template string.
 *
 * @param template Template string
 * @returns Array of variable names
 */
function extractTemplateVariables(template: string): string[] {
    const matches = template.match(/#{([^}]+)}/g) || [];
    return matches.map(match => match.substring(2, match.length - 1));
}

/**
 * Validate all nodes have evaluator functions.
 *
 * @param verifyTarget VerifyTarget to validate
 * @throws Error if any node is missing an evaluator
 */
function validateAllNodesHaveEvaluators(verifyTarget: VerifyTarget): void {
    // Check verify expression nodes
    Object.entries(verifyTarget.verify.nodes).forEach(([id, node]) => {
        if (!node.eval) {
            throw new InternalError({
                code: 'MISSING_EVALUATOR',
                message: `Missing evaluator for node ${id}`,
                details: { nodeId: id, node }
            });
        }
    });

    // Check with expression nodes
    verifyTarget.with.forEach(withExpr => {
        Object.entries(withExpr.nodes).forEach(([id, node]) => {
            if (!node.eval) {
                throw new InternalError({
                    code: 'MISSING_EVALUATOR',
                    message: `Missing evaluator for with node ${id}`,
                    details: {
                        withName: withExpr.name,
                        nodeId: id,
                        node
                    }
                });
            }
        });
    });
}

/**
 * Validate node structure and with() references
 *
 * @param verifyTarget VerifyTarget to validate
 * @throws Error if structure is invalid
 */
function validateExpressionStructure(verifyTarget: VerifyTarget): void {
    // Validate verify expression has a root node
    const verifyExpr = verifyTarget.verify
    const verifyRootNode = findRootNode(verifyExpr.nodes);
    if (!verifyRootNode) {
        throw new InternalError({
            code: 'MISSING_VERIFY_ROOT',
            message: 'Verify expression missing',
            details: { verifyTarget }
        });
    }

    // Validate each with() expression has a root node
    verifyTarget.with.forEach(withExpr => {
        const withRootNode = findRootNode(withExpr.nodes);
        if (!withRootNode) {
            throw new InternalError({
                code: 'MISSING_WITH_ROOT',
                message: `With expression ${withExpr.name} missing`,
                details: { verifyTarget }
            });
        }
    });

    // Validate with() reference ordering
    validateWithReferences(verifyTarget);
}

/**
 * Validate that with() expressions only reference previous with() expressions
 * This enforces a topological ordering which inherently prevents cycles
 *
 * @param verifyTarget VerifyTarget to validate
 * @throws UserError if a with() references a later with()
 */
function validateWithReferences(verifyTarget: VerifyTarget): void {
    // Build map of with() variable names to their position
    const withPositions = new Map<string, number>();
    verifyTarget.with.forEach((w, idx) => {
        withPositions.set(w.name, idx);
    });

    // For each with expression, find all references to other with variables
    // and validate they only reference previous with() expressions
    for (let i = 0; i < verifyTarget.with.length; i++) {
        const withExpr = verifyTarget.with[i];
        const withCode = withExpr.code;

        // Check for references to other with variables in the code
        for (const [otherWithName, otherWithPos] of withPositions.entries()) {
            // Skip checking against itself
            if (otherWithName === withExpr.name) continue;

            // Check if this with() refers to the other with() variable
            // This is a simple check looking for the variable name in the code
            // Implements the constraint that a with() variable _must_ only reference previous with() variables.
            if (withCode.includes(otherWithName) && otherWithPos >= i) {
                throw new UserError({
                    code: 'INVALID_WITH_REFERENCE',
                    message: `with('${withExpr.name}') references '${otherWithName}' which is defined later in the chain`,
                    details: {
                        withExpr,
                        referencedName: otherWithName,
                        position: i,
                        referencedPosition: otherWithPos
                    }
                });
            }
        }
    }
}

/**
 * Handle errors during building.
 *
 * @param error Error that occurred
 * @param VerifyAST AST being processed
 * @param suppressErrors Whether to suppress errors
 * @returns Placeholder expression if errors are suppressed
 * @throws Original error if not suppressed
 */
function handleBuilderError(
    error: unknown,
    VerifyAST: VerifyAST,
    suppressErrors: boolean
): VerifyTarget {
    if (!suppressErrors) {
        // Rethrow the error if we're not suppressing
        if (error instanceof TestyError) {
            throw error;
        }

        // Wrap other errors
        const wrappedError = error instanceof Error ? error : new Error(String(error));
        throw new InternalError({
            code: 'BUILDER_FAILED',
            message: `Failed to generate VerifyTarget: ${wrappedError.message}`,
            details: {
                VerifyAST,
                originalError: wrappedError
            }
        });
    }

    // Log the error but don't throw
    if (error instanceof UserError) {
        logger.error('Testy Usage Error:', {
            message: error.message,
            code: error.code,
            details: error.details
        });
    } else {
        const unexpectedError = error instanceof InternalError
            ? error
            : new InternalError({
                code: 'UNEXPECTED_ERROR',
                message: 'An unexpected error occurred during expression building',
                details: {
                    originalError: error,
                    VerifyAST
                }
            });

        logger.error('Testy Internal Error:', {
            message: unexpectedError.message,
            code: unexpectedError.code,
            details: unexpectedError.details,
            stack: unexpectedError instanceof Error ? unexpectedError.stack : undefined
        });
    }

    // Return a placeholder expression that will pass verification
    return createPlaceholderExpression();
}

/**
 * Create a placeholder expression that will pass verification.
 *
 * @returns Simple VerifyTarget that always returns true
 */
function createPlaceholderExpression(): VerifyTarget {
    // Create a minimal expression that will pass verification
    return {
        verify: {
            code: 'true',
            loc: [0, 0],
            nodes: {
                0: {
                    code: 'true',
                    parent: null,
                    eval: () => true
                }
            }
        },
        with: []
    };
}

// Add function extraction support for testing
if (typeof global !== 'undefined') {
    (global as any).__extractPrivateFunction = (name: string) => {
        const fn = {
            findRootNode,
            extractTemplateVariables,
            validateInputs,
            validateFinalStructure,
            validateAllNodesHaveEvaluators,
            validateExpressionStructure,
            validateWithReferences,
            handleBuilderError,
            createPlaceholderExpression
        }[name];

        return fn;
    };
}
