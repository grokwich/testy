/**
 * Runtime verification system for Testy.
 */

import {
    VerifyExpression,
    VerificationError,
    TestyError,
    UserError,
    InternalError,
    NodeEvaluationError,
    ContextEvaluationError
} from "./types.js";
import { formatMessage, buildEvaluationSteps, findRootNode } from "./utils.js";
import { getLogger, LogLevel } from '@cmdr-dev/testy-shared';

// Module logger
const logger = getLogger('core:verify');

/**
 * Evaluates a VerifyExpression and throws an error if verification fails.
 *
 * @param verifyExpr The VerifyExpression to evaluate
 * @param context Optional context object with values
 * @returns true if verification succeeds, never returns false (throws instead)
 * @throws VerificationError if verification fails
 */
export function _testy_verify(verifyExpr: VerifyExpression, context: Record<string, any> = {}): boolean {
    // Skip if disabled
    if (verifyExpr.enabled === false) {
        return true;
    }

    try {
        // First evaluate with expressions to build context
        const withContext = buildWithContext(verifyExpr, context);

        // Then evaluate main expression
        const result = evaluateExpression(verifyExpr.verify.nodes, withContext);

        // Check result
        if (!result) {
            throw new VerificationError({
                message: formatErrorMessage(verifyExpr, withContext),
                context: withContext,
                result: false,
                verifyExpr
            });
        }

        return true;
    } catch (err: unknown) {
        // Primary verification failures bubble up
        if (err instanceof VerificationError) {
            throw err;
        }

        // User errors are reported but don't throw
        if (err instanceof UserError) {
            reportUserError(err);
            return true;
        }

        // Handle unexpected errors
        let unexpectedError: InternalError;

        if (err instanceof InternalError) {
            unexpectedError = err;
        } else {
            // Wrap unknown errors
            const wrappedError = err instanceof Error ? err : new Error(String(err));
            unexpectedError = new InternalError({
                code: 'UNEXPECTED_ERROR',
                message: `An unexpected error occurred during verification: ${wrappedError.message}`,
                details: {
                    originalError: wrappedError,
                    source: verifyExpr?.verify?.code || 'unknown',
                    context
                }
            });
        }

        // Report the unexpected error but don't throw
        reportUnexpectedError(unexpectedError);
        return true;
    }
}

/**
 * Build context from with expressions.
 *
 * @param verifyExpr The VerifyExpression
 * @param outerContext Outer context object
 * @returns Combined context object
 */
function buildWithContext(verifyExpr: VerifyExpression, outerContext: Record<string, any>): Record<string, any> {
    const context = { ...outerContext };

    // Evaluate each with expression
    for (const withExpr of verifyExpr.with) {
        try {
            const result = evaluateExpression(withExpr.nodes, context);
            context[withExpr.name] = result;
        } catch (err: unknown) {
            // Wrap non-TestyError exceptions
            if (!(err instanceof TestyError)) {
                const error = err instanceof Error ? err : new Error(String(err));
                throw new ContextEvaluationError({
                    code: 'WITH_EXPRESSION_FAILED',
                    message: `Failed to evaluate with expression: ${withExpr.name}`,
                    details: {
                        withExpression: withExpr.name,
                        code: withExpr.code,
                        originalError: error
                    }
                });
            }

            // Re-throw TestyError
            throw err;
        }
    }

    return context;
}

/**
 * Evaluate an expression using its nodes.
 *
 * @param nodes Expression nodes
 * @param context Context object
 * @returns Evaluation result
 */
function evaluateExpression(nodes: Record<number, any>, context: Record<string, any>): any {
    // Track results for each node
    const results: Record<number, any> = {};

    // Find root node
    const rootId = findRootNode(nodes);

    if (rootId === null) {
        throw new InternalError({
            code: 'MISSING_ROOT_NODE',
            message: 'No root node found in expression',
            details: { nodes }
        });
    }

    // Evaluate from root (recursively evaluates children first)
    return evaluateNode(rootId, nodes, context, results);
}

/**
 * Evaluate a node and its dependencies.
 *
 * @param nodeId Node ID to evaluate
 * @param nodes All nodes
 * @param context Context object
 * @param results Results cache
 * @returns Evaluation result
 */
function evaluateNode(
    nodeId: number,
    nodes: Record<number, any>,
    context: Record<string, any>,
    results: Record<number, any>
): any {
    // Return cached result if available
    if (nodeId in results) {
        return results[nodeId];
    }

    const node = nodes[nodeId];

    // First evaluate child nodes (any node that has this node as parent)
    const children = Object.entries(nodes)
        .filter(([_, n]) => n.parent === nodeId)
        .map(([id]) => Number(id));

    for (const childId of children) {
        try {
            results[childId] = evaluateNode(childId, nodes, context, results);
        } catch (err: unknown) {
            // Wrap non-TestyError exceptions
            if (!(err instanceof TestyError)) {
                const error = err instanceof Error ? err : new Error(String(err));
                throw new NodeEvaluationError({
                    code: 'CHILD_EVALUATION_FAILED',
                    message: `Failed to evaluate node: ${nodes[childId]?.code}`,
                    details: {
                        nodeId: childId,
                        code: nodes[childId]?.code,
                        originalError: error
                    }
                });
            } else {
                throw err;
            }
        }
    }

    try {
        // Evaluate this node
        results[nodeId] = node.eval(context, results);
        return results[nodeId];
    } catch (err: unknown) {
        // Wrap non-TestyError exceptions
        if (!(err instanceof TestyError)) {
            const error = err instanceof Error ? err : new Error(String(err));
            throw new NodeEvaluationError({
                code: 'NODE_EVALUATION_FAILED',
                message: `Failed to evaluate node: ${node.code}`,
                details: {
                    nodeId,
                    code: node.code,
                    originalError: error,
                    evaluationSteps: buildEvaluationSteps(results, nodes)
                }
            });
        } else {
            throw err;
        }
    }
}

/**
 * Format error message from VerifyExpression and context.
 *
 * @param verifyExpr The VerifyExpression
 * @param context Context object
 * @returns Formatted error message
 */
function formatErrorMessage(verifyExpr: VerifyExpression, context: Record<string, any>): string {
    if (!verifyExpr.msg) {
        return "Verification failed";
    }

    return formatMessage(verifyExpr.msg.template, context);
}

/**
 * Report a user error with helpful guidance.
 *
 * @param error The UserError to report
 */
function reportUserError(error: UserError): void {
    logger.error('Testy Usage Error:', {
        message: error.message,
        code: error.code,
        details: error.details,
        // Add helpful guidance based on error type
        help: getErrorGuidance(error)
    });
}

/**
 * Report an unexpected error with detailed context.
 *
 * @param error The InternalError to report
 */
function reportUnexpectedError(error: InternalError): void {
    logger.error('Testy Internal Error:', {
        message: error.message,
        code: error.code,
        details: error.details,
        stack: error.stack
    });
}

/**
 * Get user-friendly guidance based on error type.
 *
 * @param error The UserError to get guidance for
 * @returns A helpful guidance message
 */
function getErrorGuidance(error: UserError): string {
    const errorName = error.constructor.name;

    switch (errorName) {
        case 'ChainSyntaxError':
            return 'Check the order of your chain methods. The correct order is: verify() → msg() → with() → throws()';
        case 'ExpressionSyntaxError':
            return 'The expression contains syntax errors. Check for missing parentheses, operators, or typos.';
        case 'ContextError':
            return 'Check that all variables referenced in your template are properly defined with .with() calls.';
        default:
            return 'See the documentation for correct usage.';
    }
}
