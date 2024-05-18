/**
 * Error handling for Testy validation system.
 *
 * This module is responsible for handling errors during TestyTarget building.
 */

import {
    TestyTarget,
    TestyAST,
    TestyError,
    ContextError,
    DslSyntaxError,
    ExpressionSyntaxError,
    TransformationError,
    UnexpectedError,
    ErrorCodes
} from '@cmdr-dev/testy-core';
import { getLogger } from '@cmdr-dev/testy-shared';

// Module logger
const logger = getLogger('babel-plugin:error-handling');

/**
 * Error for validation builder failures.
 * This is a module-specific internal error type.
 */
export class TestyBuilderError extends TransformationError {
    constructor(message: string, cause?: unknown, details: Record<string, any> = {}) {
        super(message, { cause, details });
        this.name = 'TestyBuilderError';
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
export function handleBuilderError(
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
        throw new TestyBuilderError(
            `Failed to generate TestyTarget: ${wrappedError.message}`,
            wrappedError,
            {
                TestyAST,
                originalError: wrappedError
            }
        );
    }

    // Log the error but don't throw
    if (error instanceof ContextError || error instanceof DslSyntaxError || error instanceof ExpressionSyntaxError) {
        logger.error('Testy Usage Error:', {
            message: error instanceof Error ? error.message : String(error),
            code: 'USER_ERROR',
            details: error instanceof TestyError ? error.details : { error }
        });
    } else {
        const unexpectedError = error instanceof TestyError
            ? error
            : new UnexpectedError(
                'An unexpected error occurred during expression building',
                {
                    cause: error,
                    details: {
                        originalError: error,
                        TestyAST
                    }
                }
            );

        logger.error('Testy Internal Error:', {
            message: unexpectedError.message,
            code: unexpectedError.code,
            details: unexpectedError.details,
            stack: unexpectedError instanceof Error ? unexpectedError.stack : undefined
        });
    }

    // Return a placeholder expression that will pass validation
    return createPlaceholderExpression();
}

/**
 * Create a placeholder expression that will pass validation.
 *
 * @returns Simple TestyTarget that always returns true
 */
export function createPlaceholderExpression(): TestyTarget {
    // Create a minimal expression that will pass validation
    return {
        validation: {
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
