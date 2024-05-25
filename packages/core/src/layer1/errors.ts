/**
 * Error types and utilities for the Testy validation system.
 */

// Import the interfaces from types.ts to avoid duplication
import type { TestyScript } from './types.js';

/**
 *  The set of all concrete TestyError codes.
 */
export const ErrorCodes = {
    VALIDATION_ERROR: "VALIDATION_ERROR",

    // User Errors
    USER_ERROR: "USER_ERROR",
    DSL_SYNTAX_USER_ERROR: "DSL_SYNTAX_USER_ERROR",
    EXPRESSION_SYNTAX_USER_ERROR: "EXPRESSION_SYNTAX_USER_ERROR",
    CONTEXT_USER_ERROR: "CONTEXT_USER_ERROR",

    // Internal Errors
    INTERNAL_ERROR: "INTERNAL_ERROR",
    UNEXPECTED_INTERNAL_ERROR: "UNEXPECTED_INTERNAL_ERROR",
    NODE_EVALUATION_INTERNAL_ERROR: "NODE_EVALUATION_INTERNAL_ERROR",
    DSL_PARSER_INTERNAL_ERROR: "DSL_PARSER_INTERNAL_ERROR",
    TRANSFORMATION_INTERNAL_ERROR: "TRANSFORMATION_INTERNAL_ERROR",
    CONTEXT_EVALUATION_INTERNAL_ERROR: "CONTEXT_EVALUATION_INTERNAL_ERROR",
    BAD_VALIDATION_EXPRESSION_INTERNAL_ERROR: "BAD_VALIDATION_EXPRESSION_INTERNAL_ERROR",
} as const;

export type ErrorCode = typeof ErrorCodes[keyof typeof ErrorCodes];

/**
 *  TestyError Options.
 */
interface TestyErrorOptions extends ErrorOptions {
    cause?: unknown
    details?: Record<string, any>;
}

/**
 * Base error class for all Testy errors
 */
export class TestyError extends Error {
    /**
     * Error code for categorization
     */
    code: ErrorCode;

    /**
     * Additional error details
     */
    details?: Record<string, any>;

    /**
     * Constructor
     * @param message Error message
     * @param options  Optional additional error details.
     */
    constructor(message: string, code: ErrorCode, options: TestyErrorOptions = {}) {
        super(message, options);
        this.name = this.constructor.name;
        this.code = code;
        this.details = options?.details;
    }
}

/**
 * Primary error type representing a legitimate Testy validation failure.
 */
export class ValidationError extends TestyError {
    /**
     * TestyScript that failed validation
     */
    readonly failedTarget: TestyScript;

    /**
     * Validation context at the time of failure (with entries)
     */
    readonly context: Record<string, any>;

    /**
     * Intermediate evaluation results for each node (nodeID -> result)
     */
    readonly results: Record<number, any>;

    /**
     * Constructor for ValidationError
     *
     * @param message Error message explaining the validation failure
     * @param failedTarget The TestyScript that failed validation
     * @param context The execution context at the time of validation failure
     * @param results The intermediate evaluation results from each node
     * @param options Additional options (cause, extra details)
     */
    constructor(
        message: string,
        failedTarget: TestyScript,
        context: Record<string, any>,
        results: Record<number, any> = {},
        options: TestyErrorOptions = {}
    ) {
        // Merge context and results into details to make them accessible via standard error properties
        const mergedOptions: TestyErrorOptions = {
            ...options,
            details: {
                ...options.details,
                context,
                results
            }
        };

        super(message, ErrorCodes.VALIDATION_ERROR, mergedOptions);
        this.name = 'ValidationError';
        this.failedTarget = failedTarget;
        this.context = {...context};
        this.results = {...results};
    }
}

/**
 *  User errors (developer mistakes in using Testy).
 *  Subtypes can be distinguished using a unique ErrorCode.
 */
export abstract class UserError extends TestyError {
    constructor(message: string, code: ErrorCode, options: TestyErrorOptions) {
        super(message, code, options);
        this.name = 'UserError';
    }
}

/**
 * Error for Invalid DSL syntax
 */
export class DslSyntaxError extends UserError {
    constructor(message: string, options: TestyErrorOptions = {}) {
        super(message, ErrorCodes.DSL_SYNTAX_USER_ERROR, options);
        this.name = 'DslSyntaxError';
    }
}

/**
 * Error for invalid expression syntax
 */
export class ExpressionSyntaxError extends UserError {
    constructor(message: string, options: TestyErrorOptions = {}) {
        super(message, ErrorCodes.EXPRESSION_SYNTAX_USER_ERROR, options);
        this.name = 'ExpressionSyntaxError';
    }
}

/**
 * Error for issues with context variables
 */
export class ContextError extends UserError {
    constructor(message: string, options: TestyErrorOptions = {}) {
        super(message, ErrorCodes.CONTEXT_USER_ERROR, options);
        this.name = 'ContextError';
    }
}

/**
 * Base class for all internal errors (bugs in Testy itself)
 */
export abstract class InternalError extends TestyError {
    constructor(message: string, code: ErrorCode, options: TestyErrorOptions = {}) {
        super(message, code, options);
        this.name = 'InternalError';
    }
}

/**
 * Unexpected Error caught during processing.
 */
export class UnexpectedError extends InternalError {
    constructor(message: string, options: TestyErrorOptions = {}) {
        super(message, ErrorCodes.UNEXPECTED_INTERNAL_ERROR, options);
        this.name = 'UnexpectedError';
    }
}

/**
 * Error for node evaluation failures
 */
export class NodeEvaluationError extends InternalError {
    constructor(message: string, options: TestyErrorOptions = {}) {
        super(message, ErrorCodes.NODE_EVALUATION_INTERNAL_ERROR, options);
        this.name = 'NodeEvaluationError';
    }
}

/**
 * Error for TestyDSL parser failures
 */
export class DslParserError extends InternalError {
    constructor(message: string, options: TestyErrorOptions = {}) {
        super(message, ErrorCodes.DSL_PARSER_INTERNAL_ERROR, options);
        this.name = 'DslParserError';
    }
}

/**
 * Error for transformation failures
 */
export class TransformationError extends InternalError {
    constructor(message: string, options: TestyErrorOptions = {}) {
        super(message, ErrorCodes.TRANSFORMATION_INTERNAL_ERROR, options);
        this.name = 'TransformationError';
    }
}

/**
 * Error for context evaluation failures
 */
export class ContextEvaluationError extends InternalError {
    constructor(message: string, options: TestyErrorOptions = {}) {
        super(message, ErrorCodes.CONTEXT_EVALUATION_INTERNAL_ERROR, options);
        this.name = 'ContextEvaluationError';
    }
}

/**
 *  Unexpected Error processing a TestyTarget Validation Expression.
 */
export class BadValidationExpressionError extends InternalError {
    constructor(message: string, options: TestyErrorOptions = {}) {
        super(message, ErrorCodes.BAD_VALIDATION_EXPRESSION_INTERNAL_ERROR, options);
        this.name = 'BadValidationExpressionError';
    }
}

// Type unions for error categories
export type UserErrorType = DslSyntaxError | ExpressionSyntaxError | ContextError;
export type InternalErrorType = TransformationError | NodeEvaluationError | BadValidationExpressionError | UnexpectedError | DslParserError | ContextEvaluationError;

/**
 * Check if an error is a user error (developer mistake)
 * @param error Error to check
 * @returns Whether the error is a user error
 */
export function isUserError(error: unknown): error is UserErrorType {
    return error instanceof DslSyntaxError ||
           error instanceof ExpressionSyntaxError ||
           error instanceof ContextError;
}

/**
 * Check if an error is an internal error (bug in Testy)
 * @param error Error to check
 * @returns Whether the error is an internal error
 */
export function isInternalError(error: unknown): error is InternalErrorType {
    return error instanceof TransformationError ||
           error instanceof NodeEvaluationError ||
           error instanceof BadValidationExpressionError ||
           error instanceof UnexpectedError ||
           error instanceof DslParserError ||
           error instanceof ContextEvaluationError;
}

/**
 * Check if an error is any type of Testy error
 * @param error Error to check
 * @returns Whether the error is a Testy error
 */
export function isTestyError(error: unknown): error is TestyError {
    return error instanceof TestyError;
}
