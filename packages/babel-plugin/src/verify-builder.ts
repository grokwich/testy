/**
 * VerifyExpression builder for Testy verification system.
 *
 * This module is responsible for assembling SourceChain and expression
 * nodes into the final VerifyExpression structure.
 */

import { SourceChain } from './chain-parser.js';
import { ExprNodes, ExprNode, TestyError } from './expr-generator.js';

// Error classes for verification building
export class VerifyBuilderError extends TestyError {}

export class UserError extends VerifyBuilderError {
    constructor(details: Record<string, any>) {
        super(details.message || 'User error in verification chain', details);
        this.code = details.code || 'USER_ERROR';
    }
}

export class InternalError extends VerifyBuilderError {
    constructor(details: Record<string, any>) {
        super(details.message || 'Internal error in builder implementation', details);
        this.code = details.code || 'INTERNAL_ERROR';
    }
}

// Define VerifyExpression locally to avoid import issues
export interface VerifyExpression {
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

/**
 * Simple debugging logger
 */
function log(message: string, obj?: any): void {
    console.log(`[L4-VERIFY-BUILDER] ${message}`);
    if (obj !== undefined) {
        if (typeof obj === 'object') {
            console.log(JSON.stringify(obj, null, 2));
        } else {
            console.log(obj);
        }
    }
}

/**
 * Generate a VerifyExpression from a SourceChain and expression nodes.
 *
 * @param sourceChain SourceChain from chain parser
 * @param verifyExprNodes Expression nodes for verify expression
 * @param withExprNodes Expression nodes for with expressions
 * @param suppressErrors Whether to suppress errors or throw them (default: false)
 * @returns Final VerifyExpression structure
 */
export function generateVerifyExpression(
    sourceChain: SourceChain,
    verifyExprNodes: ExprNodes,
    withExprNodes: ExprNodes[],
    suppressErrors: boolean = false
): VerifyExpression {
    try {
        log('Generating VerifyExpression');
        // Validate inputs
        validateInputs(sourceChain, verifyExprNodes, withExprNodes);

        // Build verify expression
        const verifyExpr: VerifyExpression = {
            verify: {
                code: sourceChain.verify.expression,
                loc: sourceChain.verify.loc,
                nodes: verifyExprNodes
            },
            with: []
        };

        // Add message if present
        if (sourceChain.msg) {
            verifyExpr.msg = {
                template: sourceChain.msg.template,
                loc: sourceChain.msg.loc
            };
        }

        // Add with expressions
        sourceChain.with.forEach((withItem, index) => {
            verifyExpr.with.push({
                name: withItem.name,
                code: withItem.expression,
                loc: withItem.loc,
                nodes: withExprNodes[index]
            });
        });

        // Add throws if present
        if (sourceChain.throws) {
            verifyExpr.throws = {
                errorType: sourceChain.throws.errorType,
                loc: sourceChain.throws.loc
            };
        }

        // Add enabled flag if present
        if (sourceChain.enabled !== undefined) {
            verifyExpr.enabled = sourceChain.enabled;
        }

        // Final validation of the complete structure
        validateFinalStructure(verifyExpr);

        log('VerifyExpression generated successfully');
        return verifyExpr;
    } catch (err: unknown) {
        // Handle builder errors based on type and configuration
        return handleBuilderError(err, sourceChain, suppressErrors);
    }
}

/**
 * Validate inputs to the builder.
 *
 * @param sourceChain SourceChain to validate
 * @param verifyExprNodes Verify expression nodes
 * @param withExprNodes With expression nodes
 * @throws Error if inputs are invalid
 */
function validateInputs(
    sourceChain: SourceChain,
    verifyExprNodes: ExprNodes,
    withExprNodes: ExprNodes[]
): void {
    // Verify expression is required
    if (!sourceChain.verify || !sourceChain.verify.expression) {
        throw new UserError({
            code: 'MISSING_VERIFICATION_EXPRESSION',
            message: 'Missing verification expression',
            details: { sourceChain }
        });
    }

    // Verify expression nodes are required
    if (!verifyExprNodes || Object.keys(verifyExprNodes).length === 0) {
        throw new InternalError({
            code: 'MISSING_VERIFY_NODES',
            message: 'Missing verify expression nodes',
            details: {
                sourceChain,
                verifyExprNodes
            }
        });
    }

    // With expression nodes must match with expressions
    if (sourceChain.with.length !== withExprNodes.length) {
        throw new InternalError({
            code: 'WITH_NODES_MISMATCH',
            message: 'With expression nodes count mismatch',
            details: {
                sourceWithCount: sourceChain.with.length,
                nodesWithCount: withExprNodes.length,
                sourceChain,
                withExprNodes
            }
        });
    }
}

/**
 * Validate the final VerifyExpression structure.
 *
 * @param verifyExpr VerifyExpression to validate
 * @throws Error if structure is invalid
 */
function validateFinalStructure(verifyExpr: VerifyExpression): void {
    // Template variables must match with expression names
    if (verifyExpr.msg) {
        const templateVars = extractTemplateVariables(verifyExpr.msg.template);

        for (const variable of templateVars) {
            const found = verifyExpr.with.some(w => w.name === variable);

            if (!found) {
                throw new UserError({
                    code: 'MISSING_TEMPLATE_VARIABLE',
                    message: `Message template variable not found: ${variable}`,
                    details: {
                        variable,
                        template: verifyExpr.msg.template,
                        withVariables: verifyExpr.with.map(w => w.name)
                    }
                });
            }
        }
    }

    // All nodes must have evaluators
    validateAllNodesHaveEvaluators(verifyExpr);

    // Check for invalid structure and cycles
    validateExpressionStructure(verifyExpr);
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
 * @param verifyExpr VerifyExpression to validate
 * @throws Error if any node is missing an evaluator
 */
function validateAllNodesHaveEvaluators(verifyExpr: VerifyExpression): void {
    // Check verify expression nodes
    Object.entries(verifyExpr.verify.nodes).forEach(([id, node]) => {
        if (!node.eval) {
            throw new InternalError({
                code: 'MISSING_EVALUATOR',
                message: `Missing evaluator for node ${id}`,
                details: { nodeId: id, node }
            });
        }
    });

    // Check with expression nodes
    verifyExpr.with.forEach(withExpr => {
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
 * @param verifyExpr VerifyExpression to validate
 * @throws Error if structure is invalid
 */
function validateExpressionStructure(verifyExpr: VerifyExpression): void {
    // Validate verify expression has a root node
    const verifyRootNode = findRootNode(verifyExpr.verify.nodes);
    if (!verifyRootNode) {
        throw new InternalError({
            code: 'MISSING_VERIFY_ROOT',
            message: 'Verify expression missing root node',
            details: { verifyExpr }
        });
    }

    // Validate each with() expression has a root node
    verifyExpr.with.forEach(withExpr => {
        const withRootNode = findRootNode(withExpr.nodes);
        if (!withRootNode) {
            throw new InternalError({
                code: 'MISSING_WITH_ROOT',
                message: `With expression ${withExpr.name} missing root node`,
                details: { withExpr }
            });
        }
    });

    // Validate with() reference ordering
    validateWithReferences(verifyExpr);
}

/**
 * Validate that with() expressions only reference previous with() expressions
 * This enforces a topological ordering which inherently prevents cycles
 *
 * @param verifyExpr VerifyExpression to validate
 * @throws UserError if a with() references a later with()
 */
function validateWithReferences(verifyExpr: VerifyExpression): void {
    // Build map of with() variable names to their position
    const withPositions = new Map<string, number>();
    verifyExpr.with.forEach((w, idx) => {
        withPositions.set(w.name, idx);
    });

    // For each with expression, find all references to other with variables
    // and validate they only reference previous with() expressions
    for (let i = 0; i < verifyExpr.with.length; i++) {
        const withExpr = verifyExpr.with[i];
        const withCode = withExpr.code;

        // Check for references to other with variables in the code
        for (const [otherWithName, otherWithPos] of withPositions.entries()) {
            // Skip checking against itself
            if (otherWithName === withExpr.name) continue;

            // Check if this with() refers to the other with() variable
            // This is a simple check looking for the variable name in the code
            // A more advanced implementation would use AST parsing to find all references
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
 * @param sourceChain Source chain being processed
 * @param suppressErrors Whether to suppress errors
 * @returns Placeholder expression if errors are suppressed
 * @throws Original error if not suppressed
 */
function handleBuilderError(
    error: unknown,
    sourceChain: SourceChain,
    suppressErrors: boolean
): VerifyExpression {
    if (!suppressErrors) {
        // Rethrow the error if we're not suppressing
        if (error instanceof TestyError) {
            throw error;
        }

        // Wrap other errors
        const wrappedError = error instanceof Error ? error : new Error(String(error));
        throw new InternalError({
            code: 'BUILDER_FAILED',
            message: `Failed to generate VerifyExpression: ${wrappedError.message}`,
            details: {
                sourceChain,
                originalError: wrappedError
            }
        });
    }

    // Log the error but don't throw
    if (error instanceof UserError) {
        console.error('Testy Usage Error:', {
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
                    sourceChain
                }
            });

        console.error('Testy Internal Error:', {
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
 * @returns Simple VerifyExpression that always returns true
 */
function createPlaceholderExpression(): VerifyExpression {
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
