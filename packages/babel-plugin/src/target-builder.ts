/**
 * TestyTarget builder for Testy verification system.
 *
 * This module is responsible for assembling TestyAST and expression
 * nodes into the final TestyTarget structure.
 */

import { TestyAST } from './dsl-parser.js';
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

// Define TestyTarget locally to avoid import issues
export interface TestyTarget {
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
 * Generate a TestyTarget from a TestyAST and expression nodes.
 *
 * @param TestyAST TestyAST from VerifyDLS parser
 * @param testyExprNodes Expression nodes for verify expression
 * @param withExprNodes Expression nodes for with expressions
 * @param suppressErrors Whether to suppress errors or throw them (default: false)
 * @returns Final TestyTarget structure
 */
export function buildTestyTarget(
    TestyAST: TestyAST,
    testyExprNodes: ExprNodes,
    withExprNodes: ExprNodes[],
    suppressErrors: boolean = false
): TestyTarget {
    try {
        logger.debug('Generating TestyTarget');
        // Validate inputs
        validateInputs(TestyAST, testyExprNodes, withExprNodes);

        // Build verify target
        const testyTarget: TestyTarget = {
            verify: {
                code: TestyAST.verify.expression,
                loc: TestyAST.verify.loc,
                nodes: testyExprNodes
            },
            with: []
        };

        // Add message if present
        if (TestyAST.msg) {
            testyTarget.msg = {
                template: TestyAST.msg.template,
                loc: TestyAST.msg.loc
            };
        }

        // Add with expressions
        TestyAST.with.forEach((withItem, index) => {
            testyTarget.with.push({
                name: withItem.name,
                code: withItem.expression,
                loc: withItem.loc,
                nodes: withExprNodes[index]
            });
        });

        // Add throws if present
        if (TestyAST.throws) {
            testyTarget.throws = {
                errorType: TestyAST.throws.errorType,
                loc: TestyAST.throws.loc
            };
        }

        // Add enabled flag if present
        if (TestyAST.enabled !== undefined) {
            testyTarget.enabled = TestyAST.enabled;
        }

        // Final validation of the complete structure
        validateFinalStructure(testyTarget);

        logger.debug('TestyTarget generated successfully');
        return testyTarget;
    } catch (err: unknown) {
        // Handle builder errors based on type and configuration
        return handleBuilderError(err, TestyAST, suppressErrors);
    }
}

/**
 * Validate inputs to the builder.
 *
 * @param TestyAST TestyAST to validate
 * @param testyExprNodes Verify expression nodes
 * @param withExprNodes With expression nodes
 * @throws Error if inputs are invalid
 */
function validateInputs(
    TestyAST: TestyAST,
    testyExprNodes: ExprNodes,
    withExprNodes: ExprNodes[]
): void {
    // Verify AST is required
    if (!TestyAST.verify || !TestyAST.verify.expression) {
        throw new UserError({
            code: 'MISSING_VERIFICATION_EXPRESSION',
            message: 'Missing verification expression',
            details: { TestyAST }
        });
    }

    // Verify expression nodes are required
    if (!testyExprNodes || Object.keys(testyExprNodes).length === 0) {
        throw new InternalError({
            code: 'MISSING_VERIFY_NODES',
            message: 'Missing verify expression nodes',
            details: {
                TestyAST,
                testyExprNodes
            }
        });
    }

    // With expression nodes must match with expressions
    if (TestyAST.with.length !== withExprNodes.length) {
        throw new InternalError({
            code: 'WITH_NODES_MISMATCH',
            message: 'With expression nodes count mismatch',
            details: {
                sourceWithCount: TestyAST.with.length,
                nodesWithCount: withExprNodes.length,
                TestyAST,
                withExprNodes
            }
        });
    }
}

/**
 * Validate the final TestyTarget structure.
 *
 * @param testyTarget TestyTarget to validate
 * @throws Error if structure is invalid
 */
function validateFinalStructure(testyTarget: TestyTarget): void {
    // Template variables must match with expression names
    if (testyTarget.msg) {
        const templateVars = extractTemplateVariables(testyTarget.msg.template);

        for (const variable of templateVars) {
            const found = testyTarget.with.some(w => w.name === variable);

            if (!found) {
                throw new UserError({
                    code: 'MISSING_TEMPLATE_VARIABLE',
                    message: `Message template variable not found: ${variable}`,
                    details: {
                        variable,
                        template: testyTarget.msg.template,
                        withVariables: testyTarget.with.map(w => w.name)
                    }
                });
            }
        }
    }

    // All nodes must have evaluators
    validateAllNodesHaveEvaluators(testyTarget);

    // Check for invalid structure and cycles
    validateExpressionStructure(testyTarget);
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
 * @param testyTarget TestyTarget to validate
 * @throws Error if any node is missing an evaluator
 */
function validateAllNodesHaveEvaluators(testyTarget: TestyTarget): void {
    // Check verify expression nodes
    Object.entries(testyTarget.verify.nodes).forEach(([id, node]) => {
        if (!node.eval) {
            throw new InternalError({
                code: 'MISSING_EVALUATOR',
                message: `Missing evaluator for node ${id}`,
                details: { nodeId: id, node }
            });
        }
    });

    // Check with expression nodes
    testyTarget.with.forEach(withExpr => {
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
 * @param testyTarget TestyTarget to validate
 * @throws Error if structure is invalid
 */
function validateExpressionStructure(testyTarget: TestyTarget): void {
    // Validate verify expression has a root node
    const verifyExpr = testyTarget.verify
    const verifyRootNode = findRootNode(verifyExpr.nodes);
    if (!verifyRootNode) {
        throw new InternalError({
            code: 'MISSING_VERIFY_ROOT',
            message: 'Verify expression missing',
            details: { testyTarget }
        });
    }

    // Validate each with() expression has a root node
    testyTarget.with.forEach(withExpr => {
        const withRootNode = findRootNode(withExpr.nodes);
        if (!withRootNode) {
            throw new InternalError({
                code: 'MISSING_WITH_ROOT',
                message: `With expression ${withExpr.name} missing`,
                details: { testyTarget }
            });
        }
    });

    // Validate with() reference ordering
    validateWithReferences(testyTarget);
}

/**
 * Validate that with() expressions only reference previous with() expressions
 * This enforces a topological ordering which inherently prevents cycles
 *
 * @param testyTarget TestyTarget to validate
 * @throws UserError if a with() references a later with()
 */
function validateWithReferences(testyTarget: TestyTarget): void {
    // Build map of with() variable names to their position
    const withPositions = new Map<string, number>();
    testyTarget.with.forEach((w, idx) => {
        withPositions.set(w.name, idx);
    });

    // For each with expression, find all references to other with variables
    // and validate they only reference previous with() expressions
    for (let i = 0; i < testyTarget.with.length; i++) {
        const withExpr = testyTarget.with[i];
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
 * @param TestyAST AST being processed
 * @param suppressErrors Whether to suppress errors
 * @returns Placeholder expression if errors are suppressed
 * @throws Original error if not suppressed
 */
function handleBuilderError(
    error: unknown,
    TestyAST: TestyAST,
    suppressErrors: boolean
): TestyTarget {
    if (!suppressErrors) {
        // Rethrow the error if we're not suppressing
        if (error instanceof TestyError) {
            throw error;
        }

        // Wrap other errors
        const wrappedError = error instanceof Error ? error : new Error(String(error));
        throw new InternalError({
            code: 'BUILDER_FAILED',
            message: `Failed to generate TestyTarget: ${wrappedError.message}`,
            details: {
                TestyAST,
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
                    TestyAST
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
 * @returns Simple TestyTarget that always returns true
 */
function createPlaceholderExpression(): TestyTarget {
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
