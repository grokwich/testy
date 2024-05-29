/**
 * Layer 6: Runtime validation system for Testy.
 */

import {
    BadValidationExpressionError,
    ContextEvaluationError,
    ErrorCodes,
    EVAL,
    InternalError,
    NodeEvaluationError,
    PARENT,
    TestyError,
    TestyScript,
    TestyScriptNodes,
    UnexpectedError,
    UserError,
    ValidationError
} from "@cmdr-dev/testy-core";
import { getLogger } from '@cmdr-dev/testy-shared';

// Module logger
const logger = getLogger('runtime:testy');

/**
 * Evaluates a TestyScript and throws an error if validation fails.
 *
 * @param testyScript The TestyScript to evaluate
 * @param context Optional context object with values
 * @returns true if validation succeeds, never returns false (throws instead)
 * @throws ValidationError if validation fails
 */
export function __testy_validate(testyScript: TestyScript | undefined, context: Record<string, any> = {}): boolean {
    // Check for invalid script (likely due to missing transformation)
    if (!testyScript || !testyScript.testy || !testyScript.testy.nodes) {
        throw new Error(
            'Testy validation called with invalid target. This is likely a bug in the Babel ' +
            'transformation. Please report this issue with a reproducible example.'
        );
    }
    logger.debug('Validating TestyScript:', {
        testyScript,
        context
    });


    // Skip if disabled
    if (testyScript.enabled === false) {
        logger.debug('Validation skipped (disabled)');
        return true;
    }

    try {
        // First evaluate with expressions to build context
        const { context: withContext, results: withResults } = buildWithContextAndResults(testyScript, context);

        // Then evaluate main expression with results tracking
        const { result, results: mainResults } = evaluateScriptNodesWithResults(testyScript.testy.nodes, withContext);

        // Combine all results for error reporting
        const allResults = { ...withResults, ...mainResults };

        // Check result
        if (!result) {
            throw new ValidationError(
                formatErrorMessage(testyScript, withContext),
                testyScript,
                withContext,
                allResults);
        }
        return true;

    } catch (err: unknown) {
        // Primary validation failures bubble up
        if (err instanceof ValidationError) {
            throw err;
        }

        // Internal errors (including NodeEvaluationError and ContextEvaluationError) should propagate
        if (err instanceof InternalError) {
            throw err;
        }

        // User errors are reported but don't throw
        if (err instanceof UserError) {
            reportUserError(err);
            return true;
        }

        // Handle unexpected errors
        const wrappedError = err instanceof Error ? err : new Error(String(err));
        const unexpectedError = new UnexpectedError(
            `An unexpected error occurred during validation: ${wrappedError.message}`,
            {
                cause: err,
                details: {
                    source: testyScript?.testy?.code || 'unknown',
                    context
                }
            });

        // Report the unexpected error and re-throw it
        reportUnexpectedError(unexpectedError);
        throw unexpectedError;
    }
}


/**
 * Build context from with expressions.
 *
 * @param testyScript The TestyScript
 * @param outerContext Outer context object
 * @returns Combined context object
 */
function buildWithContext(testyScript: TestyScript, outerContext: Record<string, any>): Record<string, any> {
    const context = { ...outerContext };

    // Evaluate each with expression
    for (const withExpr of testyScript.with) {
        try {
            const result = evaluateScriptNodes(withExpr.nodes, context);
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
 * Build context from with expressions and return both context and all evaluation results.
 *
 * @param testyScript The TestyScript
 * @param outerContext Outer context object
 * @returns Object with context and results
 */
function buildWithContextAndResults(testyScript: TestyScript, outerContext: Record<string, any>): { context: Record<string, any>; results: Record<number, any> } {
    const context = { ...outerContext };
    const allResults: Record<number, any> = {};

    // Evaluate each with expression
    for (const withExpr of testyScript.with) {
        try {
            const { result, results } = evaluateScriptNodesWithResults(withExpr.nodes, context);
            context[withExpr.name] = result;
            // Merge results from this with expression
            Object.assign(allResults, results);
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

    return { context, results: allResults };
}


/**
 * Evaluate script nodes in bottom-up order.
 * This evaluates nodes in reverse ID order to ensure all children are evaluated
 * before their parents, which is more efficient than recursive traversal.
 *
 * @param nodes Script nodes in tuple format
 * @param context Context object
 * @returns Evaluation result
 */
function evaluateScriptNodes(
    nodes: TestyScriptNodes,
    context: Record<string, any>
): any {
    logger.debug('Evaluating script nodes:', {
        nodeCount: Object.keys(nodes).length,
        firstNode: Object.keys(nodes).length > 0 ?
            JSON.stringify(nodes[Object.keys(nodes)[0] as unknown as number], (key, value) => {
                return typeof value === 'function' ? '[Function]' : value;
            }) : 'none',
        context: Object.keys(context)
    });

    // Find root node (node with null parent)
    let rootId: number | null = null;

    // First try to find a node with parent === null
    for (const id in nodes) {
        if (nodes[id][PARENT] === null) {
            rootId = parseInt(id, 10);
            logger.debug(`Found root node with ID ${rootId}`);
            break;
        }
    }

    // If no root node found, use the first node as root (for backward compatibility)
    if (rootId === null && Object.keys(nodes).length > 0) {
        rootId = parseInt(Object.keys(nodes)[0], 10);
        logger.debug(`No explicit root node found, using first node with ID ${rootId}`);
    }

    if (rootId === null) {
        logger.error('No root node found in expression', { nodes });
        throw new BadValidationExpressionError(
            'No root node found in expression', { details: { nodes } }
        );
    }

    // Results cache
    const results: Record<number, any> = {};

    // Sort node IDs in reverse order (highest to lowest)
    const nodeIds = Object.keys(nodes)
        .map(id => parseInt(id, 10))
        .sort((a, b) => b - a);

    logger.debug(`Evaluating ${nodeIds.length} nodes in reverse order, root ID: ${rootId}`);

    // Evaluate all nodes in reverse order
    for (const id of nodeIds) {
        try {
            // Access the eval function at index 2 of the tuple
            const evalFn = nodes[id][EVAL];
            if (typeof evalFn !== 'function') {
                logger.error(`Node ${id} has invalid eval function:`, nodes[id]);
                throw new Error(`Node ${id} has invalid eval function`);
            }

            results[id] = evalFn(context, results);
            logger.debug(`Node ${id} evaluated to:`, results[id]);
        } catch (err: unknown) {
            logger.error(`Error evaluating node ${id}:`, err as Record<string, any>);

            // Wrap non-TestyError exceptions and propagate all evaluation errors
            if (!(err instanceof TestyError)) {
                const error = err instanceof Error ? err : new Error(String(err));
                throw new NodeEvaluationError(`Failed to evaluate node ${id}`, {
                    cause: error,
                    details: {
                        nodeId: id,
                        originalError: error
                    }
                });
            }
            throw err;
        }
    }

    logger.debug(`Evaluation complete, returning result from root node ${rootId}:`, results[rootId]);
    return results[rootId];
}

/**
 * Evaluate script nodes and return both result and all intermediate results.
 * This is used for validation errors to provide detailed debugging information.
 *
 * @param nodes Script nodes in tuple format
 * @param context Context object
 * @returns Object with result and results map
 */
function evaluateScriptNodesWithResults(
    nodes: TestyScriptNodes,
    context: Record<string, any>
): { result: any; results: Record<number, any> } {
    logger.debug('Evaluating script nodes:', {
        nodeCount: Object.keys(nodes).length,
        firstNode: Object.keys(nodes).length > 0 ?
            JSON.stringify(nodes[Object.keys(nodes)[0] as unknown as number], (key, value) => {
                return typeof value === 'function' ? '[Function]' : value;
            }) : 'none',
        context: Object.keys(context)
    });

    // Find root node (node with null parent)
    let rootId: number | null = null;

    // First try to find a node with parent === null
    for (const id in nodes) {
        if (nodes[id][PARENT] === null) {
            rootId = parseInt(id, 10);
            logger.debug(`Found root node with ID ${rootId}`);
            break;
        }
    }

    // If no root node found, use the first node as root (for backward compatibility)
    if (rootId === null && Object.keys(nodes).length > 0) {
        rootId = parseInt(Object.keys(nodes)[0], 10);
        logger.debug(`No explicit root node found, using first node with ID ${rootId}`);
    }

    if (rootId === null) {
        logger.error('No root node found in expression', { nodes });
        throw new BadValidationExpressionError(
            'No root node found in expression', { details: { nodes } }
        );
    }

    // Results cache
    const results: Record<number, any> = {};

    // Sort node IDs in reverse order (highest to lowest)
    const nodeIds = Object.keys(nodes)
        .map(id => parseInt(id, 10))
        .sort((a, b) => b - a);

    logger.debug(`Evaluating ${nodeIds.length} nodes in reverse order, root ID: ${rootId}`);

    // Evaluate all nodes in reverse order
    for (const id of nodeIds) {
        try {
            // Access the eval function at index 2 of the tuple
            const evalFn = nodes[id][EVAL];
            if (typeof evalFn !== 'function') {
                logger.error(`Node ${id} has invalid eval function:`, nodes[id]);
                throw new Error(`Node ${id} has invalid eval function`);
            }

            results[id] = evalFn(context, results);
            logger.debug(`Node ${id} evaluated to:`, results[id]);
        } catch (err: unknown) {
            logger.error(`Error evaluating node ${id}:`, err as Record<string, any>);

            // Wrap non-TestyError exceptions and propagate all evaluation errors
            if (!(err instanceof TestyError)) {
                const error = err instanceof Error ? err : new Error(String(err));
                throw new NodeEvaluationError(`Failed to evaluate node ${id}`, {
                    cause: error,
                    details: {
                        nodeId: id,
                        originalError: error
                    }
                });
            }
            throw err;
        }
    }

    logger.debug(`Evaluation complete, returning result from root node ${rootId}:`, results[rootId]);
    return { result: results[rootId], results };
}

/**
 * Format error message from TestyScript and context.
 * This resolves #{context_variables} to their actual values.
 *
 * @param testyScript The TestyScript
 * @param context Context object
 * @returns Formatted message with resolved variables
 */
function formatErrorMessage(testyScript: TestyScript, context: Record<string, any>): string {
    if (!testyScript.msg) {
        return "Test validation failed";
    }

    // Process #{variable} placeholders and resolve to actual values
    return testyScript.msg.template.replace(/#\{([^}]+)\}/g, (match, varName) => {
        // Check if variable exists in context
        if (context.hasOwnProperty(varName)) {
            const value = context[varName];
            return typeof value === 'string' ? value : String(value);
        } else {
            // Return the placeholder as-is if variable not found
            return match;
        }
    });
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
