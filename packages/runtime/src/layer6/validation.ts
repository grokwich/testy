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
} from "@grokwich/testy-core";
import type { Formatter, TestyConfig } from "@grokwich/testy-core";
import { getLogger, getInstanceConfig, getRuntimeConfig } from '@grokwich/testy-shared';
import { DefaultFormatter } from './default-formatter.js';
import { GraphFormatter } from './graph-formatter.js';
import { LogOnlyReporter } from './reporters.js';

// Module logger
const logger = getLogger('runtime:testy');

/**
 * Evaluates a TestyScript and throws an error if validation fails.
 *
 * Honors the runtime configuration of the calling instance (`testyScript.instance`):
 * - mode 'disabled' / 'erased' (or instance not enabled): the check is skipped
 * - an instance `reporter`: called with the formatted failure; execution continues unless it throws
 * - mode 'report-fast': the formatted failure is logged and execution continues
 * - mode 'fail-fast' (default): the ValidationError is thrown
 * The formatter is the instance `formatter`, else `format.formatter` ('default' | 'graph').
 *
 * @param testyScript The TestyScript to evaluate
 * @param context Optional context object with values
 * @returns true if validation succeeds or is skipped; false if it failed and was only reported
 * @throws ValidationError if validation fails in fail-fast mode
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


    // Resolve the calling instance's configuration (live: environment and overrides apply)
    const instanceConfig = testyScript.instance?.config;
    const mode = instanceConfig?.name
        ? getInstanceConfig(instanceConfig.name).mode
        : getRuntimeConfig().mode;

    // Skip if disabled
    if (testyScript.enabled === false ||
        mode === 'disabled' || mode === 'erased' ||
        (instanceConfig && !instanceConfig.enabled)) {
        logger.debug('Validation skipped (disabled)', { mode, instance: instanceConfig?.name });
        return true;
    }

    let failure: ValidationError | null = null;

    try {
        // First evaluate with expressions to build context
        const { context: withContext, results: withResults } = buildWithContextAndResults(testyScript, context);

        // Then evaluate main expression with results tracking
        const { result, results: mainResults } = evaluateScriptNodesWithResults(testyScript.testy.nodes, withContext);

        // Combine all results for error reporting
        const allResults = { ...withResults, ...mainResults };

        // Check result
        if (!result) {
            failure = new ValidationError(
                formatErrorMessage(testyScript, withContext),
                testyScript,
                withContext,
                allResults);
        }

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

    if (failure) {
        return reportFailure(failure, instanceConfig, mode);
    }
    return true;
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
            JSON.stringify(nodes[Object.keys(nodes)[0] as unknown as number], (_key, value) => {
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
        logger.debug('No root node found in expression', { nodes });
        throw new BadValidationExpressionError(
            'No root node found in expression', { details: { nodes } }
        );
    }

    // Results of the nodes that were actually evaluated
    const results: Record<number, any> = {};
    const inProgress = new Set<number>();

    // Evaluate a node on first access. Evaluators read child values through `res[id]`,
    // so operands JavaScript would skip (the right side of a short-circuited &&, ||, ??,
    // or the untaken branch of a ? b : c) are never evaluated and stay absent from `results`.
    const evaluateNode = (id: number): any => {
        if (id in results) {
            return results[id];
        }
        if (!(id in nodes)) {
            return undefined;
        }
        if (inProgress.has(id)) {
            throw new BadValidationExpressionError(`Cyclic reference while evaluating node ${id}`, {
                details: { nodeId: id }
            });
        }

        inProgress.add(id);
        try {
            // Access the eval function at index 2 of the tuple
            const evalFn = nodes[id][EVAL];
            if (typeof evalFn !== 'function') {
                logger.debug(`Node ${id} has invalid eval function:`, nodes[id]);
                throw new Error(`Node ${id} has invalid eval function`);
            }

            const value = evalFn(context, lazyResults);
            results[id] = value;
            logger.debug(`Node ${id} evaluated to:`, value);
            return value;
        } catch (err: unknown) {
            // Wrap non-TestyError exceptions; errors from nested nodes are already wrapped
            if (!(err instanceof TestyError)) {
                // Thrown to the caller with the original error as `cause`; logging it too would duplicate it
                logger.debug(`Error evaluating node ${id}:`, err as Record<string, any>);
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
        } finally {
            inProgress.delete(id);
        }
    };

    // The `res` argument handed to evaluators: numeric keys evaluate nodes on demand
    const lazyResults = new Proxy(results, {
        get(target, key) {
            if (typeof key === 'string' && /^\d+$/.test(key)) {
                return evaluateNode(Number(key));
            }
            return Reflect.get(target, key);
        }
    });

    logger.debug(`Evaluating from root node ${rootId}`);
    evaluateNode(rootId);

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
        if (Object.hasOwn(context, varName)) {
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
    switch (error.code) {
        case ErrorCodes.DSL_SYNTAX_USER_ERROR:
            return 'Check the Testy call: testy() takes exactly one expression (or a ctx => expression arrow), msg() a string literal, and with() a string name plus a value.';
        case ErrorCodes.EXPRESSION_SYNTAX_USER_ERROR:
            return 'The expression contains syntax errors. Check for missing parentheses, operators, or typos.';
        case ErrorCodes.CONTEXT_USER_ERROR:
            return 'Check that all variables referenced in your template are properly defined with .with() calls.';
        default:
            return 'See the documentation for correct usage.';
    }
}

/**
 * Handle a failed validation according to the instance reporter and mode.
 */
function reportFailure(
    error: ValidationError,
    instanceConfig: TestyConfig | undefined,
    mode: string | undefined
): boolean {
    const reporter = instanceConfig?.reporter ?? (mode === 'report-fast' ? LogOnlyReporter : undefined);
    const formatter: Formatter = instanceConfig?.formatter ??
        (getRuntimeConfig().format?.formatter === 'graph' ? GraphFormatter : DefaultFormatter);

    // Default fail-fast behavior: throw the error itself, with the failure report in its stack
    // (between the message and the frames), so an uncaught failure or a test runner shows it
    if (!reporter) {
        addReportToStack(error, formatter.format(error));
        throw error;
    }

    reporter.report(formatter.format(error), error);
    return false;
}

/**
 * Insert the formatted report into the error's stack, before the first stack frame.
 * The report is computed first: formatters read the call location from the original stack.
 */
function addReportToStack(error: ValidationError, report: string): void {
    const stack = error.stack;
    if (!stack) return;
    const lines = stack.split('\n');
    const firstFrame = lines.findIndex(line => /^\s+at /.test(line));
    if (firstFrame === -1) return;
    error.stack = [...lines.slice(0, firstFrame), '', report, '', ...lines.slice(firstFrame)].join('\n');
}
