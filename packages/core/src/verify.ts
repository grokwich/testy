import { VerifyConfig, VerifyFunction, VerifyChain } from './types.js';
import { NoOpChain, createNoOpChain } from './no-op-chain.js';
import { createChain } from './chain.js';

/**
 * Create a verify function with the given configuration
 */
export function createVerify(config: VerifyConfig): VerifyFunction {
    return <T>(expression: T) => {
        if (!config.enabled) {
            return createNoOpChain(expression);
        }

        // Handle function inputs by evaluating them
        const value = typeof expression === 'function'
            ? expression()
            : expression;

        // Create chain with evaluated result and config
        return createChain(value, config);
    };
}
