import {
    VerifyConfig,
    VerifyFunction,
    VerifyChain,
    StringVerifyChain,
    ArrayVerifyChain,
    PromiseVerifyChain,
    ObjectVerifyChain
} from './types.js';
import { VerificationError } from './errors.js';
import { createNoOpChain } from './no-op-chain.js';
import { createChain } from './chain.js';

/**
 * Create a verify function with the given configuration
 */
export function createVerify(config: VerifyConfig): VerifyFunction {
    function verify<T extends string>(expression: T): StringVerifyChain;
    function verify<T extends any[]>(expression: T): ArrayVerifyChain<T[number]>;
    function verify<T extends Promise<any>>(expression: T): PromiseVerifyChain<T extends Promise<infer P> ? P : never>;
    function verify<T extends object>(expression: T): ObjectVerifyChain<T>;
    function verify<T>(expression: T): VerifyChain<T>;
    function verify(expression: unknown) {
        if (!config.enabled) {
            return createNoOpChain(expression) as any;
        }

        // Create chain with initial value
        const chain = createChain(expression, config);

        // Add implicit satisfies check for boolean expressions
        if (typeof expression === 'function') {
            try {
                const result = expression();
                if (typeof result !== 'boolean') {
                    throw new VerificationError({
                        config,
                        value: expression,
                        message: 'Function must return a boolean value',
                        evaluationSteps: `${expression.toString()} → ${result}`
                    });
                }
                chain.satisfies(() => ({
                    valid: result,
                    message: result ? undefined : `Expression returned false: ${expression.toString()}`
                }));
            } catch (error) {
                if (error instanceof VerificationError) {
                    throw error;
                }
                throw new VerificationError({
                    config,
                    value: expression,
                    message: error instanceof Error ? error.message : String(error),
                    evaluationSteps: `${expression.toString()} → threw error`
                });
            }
        } else if (typeof expression === 'boolean') {
            chain.satisfies(() => ({
                valid: expression,
                message: expression ? undefined : `Expected ${expression} to be true`
            }));
        } else if (typeof expression === 'object' && expression !== null) {
            // For objects, arrays, etc. - no implicit check
            return chain;
        } else {
            // For other values, treat as truthy/falsy
            const value = Boolean(expression);
            chain.satisfies(() => ({
                valid: value,
                message: value ? undefined : `Expected ${expression} to be truthy`
            }));
        }

        // Return appropriate chain type based on expression type
        if (typeof expression === 'string') {
            return chain as StringVerifyChain;
        }
        if (Array.isArray(expression)) {
            return chain as ArrayVerifyChain<unknown>;
        }
        if (expression instanceof Promise) {
            return chain as PromiseVerifyChain<unknown>;
        }
        if (expression && typeof expression === 'object') {
            return chain as ObjectVerifyChain<object>;
        }
        return chain as VerifyChain<unknown>;
    }

    return verify;
}
