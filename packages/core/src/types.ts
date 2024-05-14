/**
 * Core type definitions for the Testy verification system.
 */

/**
 * Source chain structure produced by parsing verify() chains.
 */
export interface SourceChain {
    /**
     * Main verification expression.
     */
    verify: {
        /**
         * Expression source code.
         */
        expression: string;

        /**
         * Expression source location [line, column].
         */
        loc: [number, number];
    };

    /**
     * Optional message template.
     */
    msg?: {
        /**
         * Message template with #{var} placeholders.
         */
        template: string;

        /**
         * Message source location [line, column].
         */
        loc: [number, number];
    };

    /**
     * Associated expressions.
     */
    with: Array<{
        /**
         * Variable name in context.
         */
        name: string;

        /**
         * Expression source code.
         */
        expression: string;

        /**
         * Expression source location [line, column].
         */
        loc: [number, number];
    }>;

    /**
     * Optional expected error type.
     */
    throws?: {
        /**
         * Expected error type.
         */
        errorType: any;

        /**
         * Error type source location [line, column].
         */
        loc?: [number, number];
    };

    /**
     * Whether verification is enabled.
     */
    enabled?: boolean;
}

/**
 * Expression node with parent reference and evaluator.
 */
export interface ExprNode {
    /**
     * Original source code.
     */
    code: string;

    /**
     * Parent node ID or null for root.
     */
    parent: number | null;

    /**
     * Evaluator function.
     * @param ctx Context object with variable values
     * @param res Results object with previously evaluated nodes
     * @returns Evaluated value
     */
    eval: (ctx: any, res: Record<number, any>) => any;
}

/**
 * Collection of expression nodes indexed by numeric ID.
 */
export type ExprNodes = Record<number, ExprNode>;

/**
 * Complete verification expression structure.
 */
export interface VerifyExpression {
    /**
     * Main verification expression.
     */
    verify: {
        /**
         * Source code of expression.
         */
        code: string;

        /**
         * Source location [line, column].
         */
        loc: [number, number];

        /**
         * Expression nodes with evaluators.
         */
        nodes: ExprNodes;
    };

    /**
     * Optional message template.
     */
    msg?: {
        /**
         * Message with #{var} placeholders.
         */
        template: string;

        /**
         * Source location [line, column].
         */
        loc: [number, number];
    };

    /**
     * Associated expressions.
     */
    with: Array<{
        /**
         * Variable name in context.
         */
        name: string;

        /**
         * Source code of expression.
         */
        code: string;

        /**
         * Source location [line, column].
         */
        loc: [number, number];

        /**
         * Expression nodes with evaluators.
         */
        nodes: ExprNodes;
    }>;

    /**
     * Optional expected error type.
     */
    throws?: {
        /**
         * Expected error type.
         */
        errorType: any;

        /**
         * Source location [line, column].
         */
        loc?: [number, number];
    };

    /**
     * Whether verification is enabled.
     */
    enabled?: boolean;
}

/**
 * Chain method interface for verify() chains.
 */
export interface VerifyChain {
    /**
     * Set custom error message template.
     * @param template Message template with #{var} placeholders
     * @returns Chain for further method calls
     */
    msg(template: string): VerifyChain;

    /**
     * Define context variable.
     * @param name Variable name
     * @param value Expression to evaluate
     * @returns Chain for further method calls
     */
    with(name: string, value: any): VerifyChain;

    /**
     * Specify expected error type.
     * @param errorType Expected error constructor
     * @returns Chain for further method calls
     */
    throws(errorType: any): VerifyChain;
}

/**
 * Configuration options for createVerify().
 */
export interface VerifyConfig {
    /**
     * Name of this verification instance.
     */
    name: string;

    /**
     * Whether verifications are enabled.
     */
    enabled: boolean;

    /**
     * Optional custom error formatter.
     */
    formatter?: Formatter;

    /**
     * Optional custom error reporter.
     */
    reporter?: Reporter;
}

/**
 * Custom error formatter interface.
 */
export interface Formatter {
    /**
     * Format error message.
     * @param error Verification error
     * @returns Formatted message
     */
    format(error: Error): string;
}

/**
 * Custom error reporter interface.
 */
export interface Reporter {
    /**
     * Report error.
     * @param error Verification error
     */
    report(error: Error): void;
}

/**
 * Base error class for all Testy errors
 */
export class TestyError extends Error {
    /**
     * Error code for categorization
     */
    code: string;

    /**
     * Additional error details
     */
    details: Record<string, any>;

    /**
     * Constructor
     * @param message Error message
     * @param details Additional error details
     */
    constructor(message: string, details: Record<string, any> = {}) {
        super(message);
        this.name = this.constructor.name;
        this.code = details.code || 'UNKNOWN_ERROR';
        this.details = details;
    }
}

/**
 * Primary error type representing a legitimate verification failure
 */
export class VerificationError extends TestyError {
    /**
     * Failed node ID.
     */
    failedNode?: number;

    /**
     * Code of failed node.
     */
    nodeCode?: string;

    /**
     * Failed with expression name.
     */
    withExpression?: string;

    /**
     * Evaluation steps leading to failure.
     */
    evaluationSteps?: Array<{
        nodeId: string;
        code: string;
        value?: any;
        error?: string;
    }>;

    /**
     * Context values at time of failure.
     */
    context?: Record<string, any>;

    /**
     * Evaluation result.
     */
    result?: boolean;

    /**
     * Original error.
     */
    originalError?: Error;

    /**
     * Verification expression that failed
     */
    verifyExpr?: VerifyExpression;

    /**
     * Constructor.
     * @param details Error details
     */
    constructor(details: {
        message: string;
        failedNode?: number;
        nodeCode?: string;
        withExpression?: string;
        evaluationSteps?: Array<{
            nodeId: string;
            code: string;
            value?: any;
            error?: string;
        }>;
        context?: Record<string, any>;
        result?: boolean;
        error?: Error;
        verifyExpr?: VerifyExpression;
        code?: string;
    }) {
        super(details.message, { code: details.code || 'VERIFICATION_FAILED', ...details });
        this.name = 'VerificationError';

        this.failedNode = details.failedNode;
        this.nodeCode = details.nodeCode;
        this.withExpression = details.withExpression;
        this.evaluationSteps = details.evaluationSteps;
        this.context = details.context;
        this.result = details.result;
        this.verifyExpr = details.verifyExpr;

        if (details.error) {
            this.originalError = details.error;
        }
    }
}

/**
 * Base class for all user errors (developer mistakes in using Testy)
 */
export class UserError extends TestyError {
    constructor(details: {
        code: string;
        message: string;
        details?: Record<string, any>;
    }) {
        super(details.message, { code: details.code, ...details.details });
        this.name = 'UserError';
    }
}

/**
 * Error for invalid chain syntax
 */
export class ChainSyntaxError extends UserError {
    constructor(details: {
        code: string;
        message: string;
        details?: Record<string, any>;
    }) {
        super(details);
        this.name = 'ChainSyntaxError';
    }
}

/**
 * Error for invalid expression syntax
 */
export class ExpressionSyntaxError extends UserError {
    constructor(details: {
        code: string;
        message: string;
        details?: Record<string, any>;
    }) {
        super(details);
        this.name = 'ExpressionSyntaxError';
    }
}

/**
 * Error for issues with context variables
 */
export class ContextError extends UserError {
    constructor(details: {
        code: string;
        message: string;
        details?: Record<string, any>;
    }) {
        super(details);
        this.name = 'ContextError';
    }
}

/**
 * Base class for all internal errors (bugs in Testy itself)
 */
export class InternalError extends TestyError {
    constructor(details: {
        code: string;
        message: string;
        details?: Record<string, any>;
    }) {
        super(details.message, { code: details.code, ...details.details });
        this.name = 'InternalError';
    }
}

/**
 * Error for node evaluation failures
 */
export class NodeEvaluationError extends InternalError {
    constructor(details: {
        code: string;
        message: string;
        details?: Record<string, any>;
    }) {
        super(details);
        this.name = 'NodeEvaluationError';
    }
}

/**
 * Error for chain parser failures
 */
export class ChainParserError extends InternalError {
    constructor(details: {
        code: string;
        message: string;
        details?: Record<string, any>;
    }) {
        super(details);
        this.name = 'ChainParserError';
    }
}

/**
 * Error for transformation failures
 */
export class TransformationError extends InternalError {
    constructor(details: {
        code: string;
        message: string;
        details?: Record<string, any>;
    }) {
        super(details);
        this.name = 'TransformationError';
    }
}

/**
 * Error for context evaluation failures
 */
export class ContextEvaluationError extends InternalError {
    constructor(details: {
        code: string;
        message: string;
        details?: Record<string, any>;
    }) {
        super(details);
        this.name = 'ContextEvaluationError';
    }
}
