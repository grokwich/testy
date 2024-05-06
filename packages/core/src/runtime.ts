import { VerifyConfig } from './types.js';

/**
 * Step in the evaluation process
 */
export interface EvaluationStep {
    type: string;
    code: string;
    value: any;
}

/**
 * Result of evaluating an expression
 */
export interface EvaluationResult {
    value: unknown;
    error?: Error;
    context?: Record<string, unknown>;
}

/**
 * Result of evaluating a with expression
 */
export interface WithEvaluationResult {
    name: string;
    result: EvaluationResult;
}

/**
 * Result of evaluating a verification chain
 */
export interface ChainEvaluationResult {
    mainResult: EvaluationResult;
    withResults: WithEvaluationResult[];
    context: Record<string, unknown>;
}

/**
 * Metadata about a transformed expression
 */
export interface ExpressionMetadata {
    id: string;
    type: string;
    code: string;
    location?: {
        start: { line: number; column: number };
        end: { line: number; column: number };
    };
    children: ExpressionMetadata[];
    evaluationOrder: number;
    dependencies: string[];
}

/**
 * Metadata about a verification chain
 */
export interface ChainMetadata {
    mainExpression: ExpressionMetadata;
    withExpressions: Array<{
        name: string;
        expression: ExpressionMetadata;
        dependencies: string[];
    }>;
    message?: string;
    evaluationOrder: string[];
}

/**
 * Runtime configuration
 */
export interface RuntimeConfig extends VerifyConfig {}

/**
 * Runtime implementation for evaluating verification chains
 */
export class VerifyRuntime {
    async evaluateChain(
        chain: ChainMetadata,
        config: RuntimeConfig
    ): Promise<ChainEvaluationResult> {
        if (!config.enabled) {
            return {
                mainResult: { value: undefined },
                withResults: [],
                context: {}
            };
        }

        // Build context by evaluating with expressions in order
        const context: Record<string, unknown> = {};
        const withResults: WithEvaluationResult[] = [];

        for (const withExpr of chain.withExpressions) {
            try {
                // Evaluate with expression
                const result = await this.evaluateExpression(withExpr.expression, context);

                // Update context with result
                if (!result.error) {
                    context[withExpr.name] = result.value;
                }

                // Store result
                withResults.push({
                    name: withExpr.name,
                    result
                });
            } catch (error) {
                withResults.push({
                    name: withExpr.name,
                    result: {
                        value: undefined,
                        error: error instanceof Error ? error : new Error(String(error))
                    }
                });
            }
        }

        // Evaluate main expression with context
        const mainResult = await this.evaluateExpression(chain.mainExpression, context);

        return {
            mainResult,
            withResults,
            context
        };
    }

    private async evaluateExpression(
        expr: ChainMetadata['mainExpression'],
        context: Record<string, unknown>
    ): Promise<EvaluationResult> {
        try {
            // Create evaluation context
            const evalContext = {
                ...context,
                // Add any runtime-specific context here
            };

            // Evaluate expression in context
            const value = await this.evaluateInContext(expr.code, evalContext);

            return {
                value,
                context: evalContext
            };
        } catch (error) {
            return {
                value: undefined,
                error: error instanceof Error ? error : new Error(String(error))
            };
        }
    }

    private evaluateInContext(
        code: string,
        context: Record<string, unknown>
    ): unknown {
        // Create function with context parameters
        const contextKeys = Object.keys(context);
        const contextValues = contextKeys.map(key => context[key]);

        // Create function that evaluates code with context
        const fn = new Function(...contextKeys, `return ${code};`);

        // Execute with context values
        return fn(...contextValues);
    }
}

/**
 * Create a new runtime instance
 */
export function createRuntime(): VerifyRuntime {
    return new VerifyRuntime();
}
