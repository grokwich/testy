import { NodePath } from '@babel/traverse';
import { CallExpression, Expression } from '@babel/types';

/**
 * Configuration options for the Testy babel plugin
 */
export interface TesyBabelPluginOptions {
    // Disable transformation in production builds
    disableInProduction?: boolean;

    // Custom runtime function name (default: '_testy_verify')
    runtimeName?: string;

    // Names of verify functions to transform
    verifyNames?: string[];

    // Source map options
    sourceMaps?: boolean;

    // Cache options
    cache?: boolean;
}

/**
 * Represents a parsed verify chain
 */
export interface ParsedVerifyChain {
    // The main verify() call
    verifyCall: {
        path: NodePath<CallExpression>;
        expression: Expression;
    };

    // Optional msg() call
    msgCall?: {
        path: NodePath<CallExpression>;
        template: string;
    };

    // with() calls in order
    withCalls: Array<{
        path: NodePath<CallExpression>;
        name: string;
        expression: Expression;
    }>;

    // Type-specific or satisfies() calls
    methodCalls: Array<{
        path: NodePath<CallExpression>;
        name: string;
        args: Expression[];
    }>;

    // The root path containing the entire chain
    rootPath: NodePath<CallExpression>;
}

/**
 * A single evaluation step
 */
export interface EvaluationStep {
    // Type of the step (e.g., BinaryOperation, UnaryOperation)
    type: string;

    // Original source code for this step
    code: string;

    // Unique identifier for this step's result
    resultId: string;

    // Dependencies on other steps
    dependencies?: string[];

    // Additional metadata based on step type
    metadata?: {
        // For binary/logical operations
        operator?: string;
        leftId?: string;
        rightId?: string;
        leftOperand?: {
            type: string;
            resolvesFromContext?: boolean;
            contextName?: string;
        };
        rightOperand?: {
            type: string;
            resolvesFromContext?: boolean;
            contextName?: string;
            value?: any;
        };

        // For unary operations
        operatorType?: string;
        argumentId?: string;

        // For member expressions
        objectId?: string;
        propertyName?: string;
        isComputed?: boolean;

        // For function calls
        calleeId?: string;
        argumentIds?: string[];

        // For conditionals
        testId?: string;
        consequentId?: string;
        alternateId?: string;

        // For literals
        literalType?: string;
        literalValue?: any;

        // For identifiers
        name?: string;
        resolvesFromContext?: boolean;
        contextName?: string;
    };
}

/**
 * Metadata about a transformed expression
 */
export interface ExpressionMetadata {
    // Original source code
    code: string;

    // Location information
    location: {
        start: { line: number; column: number };
        end: { line: number; column: number };
    };

    // Evaluation steps
    steps: EvaluationStep[];

    // Context references
    contextRefs: string[];

    // With expression context
    withContext?: {
        // Names defined by with() expressions
        definedNames: string[];
        // Order of with() expressions
        evaluationOrder: string[];
    };

    // Evaluation order graph
    evaluationOrder?: {
        // Steps in order of evaluation
        sequence: string[];
        // Dependencies between steps
        dependencies: Record<string, string[]>;
    };
}

/**
 * Result of transforming a verify chain
 */
export interface TransformResult {
    // Generated evaluation function
    evaluationFn: Expression;

    // Chain metadata
    metadata: {
        // Main verify expression
        mainExpression: {
            code: string;
            location: {
                start: { line: number; column: number };
                end: { line: number; column: number };
            };
        };

        // with() expressions in order
        withExpressions: Array<{
            name: string;
            metadata: {
                code: string;
                location: {
                    start: { line: number; column: number };
                    end: { line: number; column: number };
                };
            };
        }>;
    };
}

/**
 * Utility type guards
 */
export function isVerifyCall(
    path: NodePath<CallExpression>,
    verifyNames: string[]
): boolean {
    const callee = path.node.callee;
    return (
        callee.type === 'Identifier' &&
        verifyNames.includes(callee.name)
    );
}

export function isChainCall(
    path: NodePath<CallExpression>
): { isChain: boolean; methodName?: string } {
    console.log('\n[isChainCall] Checking:', path.toString());

    const callee = path.node.callee;
    if (callee.type !== 'MemberExpression') {
        console.log('- Not a member expression');
        return { isChain: false };
    }

    const property = callee.property;

    if (property.type !== 'Identifier') {
        console.log('- Property is not an identifier');
        return { isChain: false };
    }

    console.log('- Method name:', property.name);

    // Check if this is a method call on a verify() result
    const prevPath = path.get('callee').get('object');
    if (!prevPath.isCallExpression()) {
        console.log('- Previous path is not a call expression');
        return { isChain: false };
    }

    console.log('- Previous call:', prevPath.toString());
    console.log('- Is chain:', true);

    return {
        isChain: true,
        methodName: property.name
    };
}

export function isValidChainMethod(methodName: string): boolean {
    const validMethods = [
        'msg',
        'with',
        'satisfies',
        // String methods
        'matches',
        'startsWith',
        'endsWith',
        'includes',
        'length',
        // Array methods
        'contains',
        'every',
        'some',
        // Object methods
        'hasProperty',
        'hasProperties',
        // Promise methods
        'resolves',
        'rejects',
        'eventually'
    ];

    return validMethods.includes(methodName);
}

export function isTypeSpecificMethod(methodName: string): boolean {
    const typeSpecificMethods = [
        // String methods
        'matches',
        'startsWith',
        'endsWith',
        'includes',
        'length',
        // Array methods
        'contains',
        'every',
        'some',
        // Object methods
        'hasProperty',
        'hasProperties',
        // Promise methods
        'resolves',
        'rejects',
        'eventually'
    ];

    return typeSpecificMethods.includes(methodName);
}
