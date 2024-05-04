import {
    VerifyConfig, VerifyFunction, TypedVerifyChain
} from './types.js';
import { NoOpChain, asTypedVerifyChain } from './no-op-chain.js';
import { createChain } from './chain.js';

/**
 * Creates a verify function with the given configuration.
 * The returned function can be used to create verification chains.
 */
export function createVerify(config: VerifyConfig): VerifyFunction {
    return function verify<T>(expression: T | (() => T)): TypedVerifyChain<T> {
        if (!config.enabled) {
            return asTypedVerifyChain(new NoOpChain<T>());
        }

        const value = typeof expression === 'function' ? (expression as () => T)() : expression;
        const isFalsy = value === undefined || value === null || value === false;

        // Create a chain that will throw on first verification attempt if value is falsy
        return createChain(value, config, {}, isFalsy);
    };
}
