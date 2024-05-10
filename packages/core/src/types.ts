/**
 * Core types for the Testy verification system.
 * This is a minimal implementation for the POC.
 */

/**
 * Input structure for the verification system.
 * Contains all information needed for verification.
 */
export interface VerifyInput {
    chain: {
        expression: {
            code: string;
            location: { line: number; column: number; };
        };
        message?: {
            template: string;
            location?: { line: number; column: number; };
        };
        withValues: Array<{
            name: string;
            code: string;
            location: { line: number; column: number; };
        }>;
    };

    evaluators: {
        main: (context: Record<string, any>) => any;
        withExpressions: Array<{
            name: string;
            evaluate: (context: Record<string, any>) => any;
        }>;
    };

    ast: {
        code: string;
        nodes: Record<string, ExpressionNode>;
        rootNode: string;
        evalOrder: string[];
    };
}

/**
 * Node in the expression AST.
 * Minimal structure with just code and dependencies.
 */
export interface ExpressionNode {
    code: string;
    dependencies: string[];
}

/**
 * Test case structure for verifying the pipeline.
 */
export interface VerifyTestCase {
    name: string;
    chainCode: string;

    expectChain?: {
        withStepsCount?: number;
        hasMessage?: boolean;
        messageContains?: string;
        validate?: (chain: VerifyInput['chain']) => void;
    };

    expectTransform?: {
        validate: (input: VerifyInput) => void;
    };

    expectEvaluation?: Array<{
        name: string;
        fixture?: Record<string, any>;
        passes?: boolean;
        throws?: boolean | string | RegExp;
        validate?: (result: true | Error) => void;
    }>;
}

/**
 * Error thrown when verification fails.
 */
export class VerificationError extends Error {
    constructor(message: string) {
        super(message);
        this.name = 'VerificationError';
    }
}
