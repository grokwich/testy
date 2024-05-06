import {
    VerifyConfig,
    VerifyFunction,
    VerifyChain,
    StringVerifyChain,
    ArrayVerifyChain,
    PromiseVerifyChain,
    ObjectVerifyChain
} from './types.js';
import { NoOpChain, createNoOpChain } from './no-op-chain.js';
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

        // Handle function inputs by evaluating them
        const value = typeof expression === 'function'
            ? expression()
            : expression;

        // Create chain with evaluated result and config
        const chain = createChain(value, config);

        // Return appropriate chain type based on value type
        if (typeof value === 'string') {
            return chain as StringVerifyChain;
        }
        if (Array.isArray(value)) {
            return chain as ArrayVerifyChain<unknown>;
        }
        if (value instanceof Promise) {
            return chain as PromiseVerifyChain<unknown>;
        }
        if (value && typeof value === 'object') {
            return chain as ObjectVerifyChain<object>;
        }
        return chain as VerifyChain<unknown>;
    }

    return verify;
}
