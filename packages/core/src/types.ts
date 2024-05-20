/**
 * Core type definitions for the Testy validation system.
 */

/**
 * Javascript source containing the TestyDSL, when parsed, produces a TestyAST.
 */
export interface TestyAST {
    /**
     * Main validation expression.
     */
    validation: {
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
     * Whether validation is enabled.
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
     * Source location as [start_index, length] for child nodes.
     * Not included for parent/root nodes which represent the full expression.
     */
    loc?: [number, number];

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
 * Complete validation expression structure.
 */
export interface TestyTarget {
    /**
     * Main validation expression.
     */
    validation: {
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
     * Whether validation is enabled.
     */
    enabled?: boolean;
}

/**
 *  Fluent Testy DSL.
 */
export interface TestyDSL {
    /**
     * Set custom error message template.
     * @param template Message template with #{var} placeholders
     * @returns TestyDSL for further method calls
     */
    msg(template: string): TestyDSL;

    /**
     * Define context variable.
     * @param name Variable name
     * @param value Expression to evaluate
     * @returns TestyDSL for further method calls
     */
    with(name: string, value: any): TestyDSL;

    /**
     * Specify expected error type.
     * @param errorType Expected error constructor
     * @returns TestyDSL for further method calls
     */
    throws(errorType: any): TestyDSL;
}

/**
 * Configuration options for createTesty().
 */
export interface TestyConfig {
    /**
     * Name of this testy instance.
     */
    name: string;

    /**
     * Whether validations are enabled.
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
     * @param error Validation error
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
     * @param error Validation error
     */
    report(error: Error): void;
}
