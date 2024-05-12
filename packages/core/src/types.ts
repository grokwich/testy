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
 * Verification error with detailed information.
 */
export class VerificationError extends Error {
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
    }) {
        super(details.message);
        Object.assign(this, details);

        if (details.error) {
            this.originalError = details.error;
        }
    }
}
