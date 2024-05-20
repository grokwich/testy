/**
 * Runtime validation system for Testy.
 */

import { TestyTarget, ExprNodes } from "./types.js";
import {
    ValidationError,
    TestyError,
    UserError,
    InternalError,
    NodeEvaluationError,
    ContextEvaluationError,
    ErrorCodes,
    UnexpectedError,
    BadValidationExpressionError
} from "./errors.js";
import { formatMessage, buildEvaluationSteps, findRootNode } from "./utils.js";
import { getLogger, LogLevel } from '@cmdr-dev/testy-shared';

// Module logger
const logger = getLogger('core:testy');

/**
 * Evaluates a TestyTarget and throws an error if validation fails.
 *
 * @param testyTarget The TestyTarget to evaluate
 * @param context Optional context object with values
 * @returns true if validation succeeds, never returns false (throws instead)
 * @throws ValidationError if validation fails
 */
export function __testy_validate(testyTarget: TestyTarget | undefined, context: Record<string, any> = {}): boolean {
    // Check for invalid target (likely due to missing transformation)
    if (!testyTarget || !testyTarget.validation || !testyTarget.validation.nodes) {
        throw new Error(
            'Testy validation called with invalid target. This is likely a bug in the Babel ' +
            'transformation. Please report this issue with a reproducible example.'
        );
    }

    // Skip if disabled
    if (testyTarget.enabled === false) {
        return true;
    }

    try {
        // First evaluate with expressions to build context
        const withContext = buildWithContext(testyTarget, context);

        // Then evaluate main expression
        const result = testyValidation(testyTarget.validation.nodes, withContext);

        // Check result
        if (!result) {
            throw new ValidationError(
                formatErrorMessage(testyTarget, withContext),
                testyTarget,
                withContext);
        };
        return true;

    } catch (err: unknown) {
        // Primary validation failures bubble up
        if (err instanceof ValidationError) {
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
            unexpectedError = new UnexpectedError(
                `An unexpected error occurred during validation: ${wrappedError.message}`,
                {
                    cause: err,
                    details: {
                        source: testyTarget?.validation?.code || 'unknown',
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
 * @param testyTarget The TestyTarget
 * @param outerContext Outer context object
 * @returns Combined context object
 */
function buildWithContext(testyTarget: TestyTarget, outerContext: Record<string, any>): Record<string, any> {
    const context = { ...outerContext };

    // Evaluate each with expression
    for (const withExpr of testyTarget.with) {
        try {
            const result = testyValidation(withExpr.nodes, context);
            context[withExpr.name] = result;
        } catch (err: unknown) {
            // Wrap non-TestyError exceptions
            if (!(err instanceof TestyError)) {
                const error = err instanceof Error ? err : new Error(String(err));
                throw new ContextEvaluationError(`Failed to evaluate with expression: ${withExpr.name}`,
                    {
                        cause: err,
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
function testyValidation(nodes: ExprNodes, context: Record<string, any>): any {
    // Find root node
    const rootId = findRootNode(nodes);

    if (rootId === null) {
        throw new BadValidationExpressionError(
            'No root node found in expression', { details: { nodes } }
        );
    }

    try {
        // Use the optimized bottom-up evaluator
        return evaluateBottomUp(nodes, context, rootId);
    } catch (err: unknown) {
        // Errors from evaluateBottomUp are already properly wrapped
        throw err;
    }
}

/**
 * Evaluate nodes in bottom-up order (optimize for performance).
 * This evaluates nodes in reverse ID order to ensure all children are evaluated
 * before their parents, which is more efficient than recursive traversal.
 *
 * @param nodes All nodes
 * @param context Context object
 * @param rootId Root node ID to start evaluation from
 * @returns Evaluation result
 */
function evaluateBottomUp(
    nodes: ExprNodes,
    context: Record<string, any>,
    rootId: number
): any {
    // Results cache
    const results: Record<number, any> = {};

    // Sort node IDs in reverse order (highest to lowest)
    const nodeIds = Object.keys(nodes)
        .map(id => parseInt(id, 10))
        .sort((a, b) => b - a);

    // Evaluate all nodes in reverse order
    for (const id of nodeIds) {
        try {
            results[id] = nodes[id].eval(context, results);
        } catch (err: unknown) {
            // Only propagate errors from the root node
            if (id === rootId) {
                // Wrap non-TestyError exceptions
                if (!(err instanceof TestyError)) {
                    const error = err instanceof Error ? err : new Error(String(err));
                    throw new NodeEvaluationError(`Failed to evaluate node ${id}: ${nodes[id].code}`, {
                        cause: error,
                        details: {
                            nodeId: id,
                            code: nodes[id]?.code,
                            originalError: error
                        }
                    });
                }
                throw err;
            }
            // Otherwise continue evaluating other nodes
        }
    }

    return results[rootId];
}


/**
 * Format error message from TestyTarget and context.
 *
 * @param testyTarget The TestyTarget
 * @param context Context object
 * @returns Formatted error message
 */
function formatErrorMessage(testyTarget: TestyTarget, context: Record<string, any>): string {
    if (!testyTarget.msg) {
        return "Validation failed";
    }

    return formatMessage(testyTarget.msg.template, context);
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

    switch (error.code) {
        case ErrorCodes.DSL_SYNTAX_USER_ERROR:
            return 'Check the order of your chain methods. The correct order is: testy() → msg() → with() → throws()';
        case ErrorCodes.EXPRESSION_SYNTAX_USER_ERROR:
            return 'The expression contains syntax errors. Check for missing parentheses, operators, or typos.';
        case ErrorCodes.CONTEXT_USER_ERROR:
            return 'Check that all variables referenced in your template are properly defined with .with() calls.';
        default:
            return 'See the documentation for correct usage.';
    }
}
