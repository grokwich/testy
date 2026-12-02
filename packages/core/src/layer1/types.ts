/**
 * Core type definitions for the Testy validation system.
 */

import { ValidationError } from "./errors.js";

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

        /**
         * Whether this is a context arrow function (ctx => expr).
         */
        isContextArrow?: boolean;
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

        /**
         * Whether this is a context arrow function (ctx => expr).
         */
        isContextArrow?: boolean;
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
     * Original source code (for debugging).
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
     * Absolute source location from Babel AST.
     */
    absLoc?: {
        start: { line: number; column: number };
        end: { line: number; column: number };
    };

    /**
     * Type of the AST node.
     */
    nodeType: string;

    /**
     * Node-specific data based on node type.
     */
    meta: {
        // For binary/logical expressions
        operator?: string;

        // For member expressions
        property?: string;
        computed?: boolean;

        // For call expressions
        arguments?: number[]; // IDs of argument nodes
        isMethodCall?: boolean; // Whether this is a method call (obj.method())
        methodName?: string; // Method name for non-computed method calls
        objectNodeId?: number; // Direct reference to the object node for method calls

        // For literals that need more than their code to rebuild (RegExp, BigInt, template)
        pattern?: string; // RegExp pattern
        flags?: string; // RegExp flags
        value?: string; // BigInt digits
        quasis?: Array<{ raw: string; cooked?: string | null }>; // Template literal string parts

        // For conditional expressions
        alternate?: number; // ID of alternate node
        consequent?: number; // ID of consequent node
        test?: number; // ID of test node

        // For array expressions
        elements?: number[]; // IDs of array elements

        // For object expressions
        properties?: Record<string, number>; // Property name to node ID mapping

        // For sequence expressions
        expressions?: number[]; // IDs of sequence expressions
    };

    /**
     * Babel AST expression node.
     * This is used during the transformation process.
     */
    babelExpr?: any;
}

/**
 * Collection of expression nodes indexed by numeric ID.
 */
export type ExprNodes = Record<number, ExprNode>;

/**
 * Compact tuple representation of an expression node.
 * [parent, loc, eval]
 */
export type TestyScriptNode = [
    number | null,                      // Parent node ID or null for root
    [number, number] | null,            // Source location or null
    (ctx: any, res: Record<number, any>) => any  // Evaluator function
];

/**
 * Collection of script nodes indexed by numeric ID.
 */
export type TestyScriptNodes = Record<number, TestyScriptNode>;

/**
 * Runtime representation of a Testy validation.
 * This is the compact format consumed by __testy_validate.
 */
export interface TestyScript {
    /**
     * Main validation expression.
     */
    testy: {
        /**
         * Source code of expression.
         */
        code: string;

        /**
         * Source location [line, column].
         */
        loc: [number, number];

        /**
         * Expression nodes with evaluators in compact tuple format.
         * [parent, loc, eval]
         */
        nodes: TestyScriptNodes;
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
         * Expression nodes with evaluators in compact tuple format.
         */
        nodes: TestyScriptNodes;
    }>;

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

    /**
     * The Testy instance the call was made with (e.g. `assert`, `testy`, or a
     * createTesty() instance). The Babel plugin passes the callee here when it is
     * in scope; the runtime reads its live config (name, enabled, formatter, reporter).
     */
    instance?: { config?: TestyConfig };
}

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

        /**
         * Whether this is a context arrow function (ctx => expr).
         */
        isContextArrow?: boolean;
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

        /**
         * Whether this is a context arrow function (ctx => expr).
         */
        isContextArrow?: boolean;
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
     * Format error message with rich step-by-step information.
     * @param error Validation error containing results and context
     * @returns Formatted message
     */
    format(error: ValidationError): string;
}

/**
 * Custom error reporter interface.
 */
export interface Reporter {
    /**
     * Report formatted error message and decide whether to throw.
     * @param formattedMessage The formatted error message
     * @param error The original validation error
     */
    report(formattedMessage: string, error: ValidationError): void;
}
