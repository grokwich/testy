import { VerifyConfig, VerifyFunction, VerifyChain } from './types.js';
import { NoOpChain } from './no-op-chain.js';
import { createChain } from './chain.js';

/**
 * Create a verify function with the given configuration
 */
export function createVerify(config: VerifyConfig): VerifyFunction {
    return (expression: any): VerifyChain<any> => {
        if (!config.enabled) {
            return new NoOpChain();
        }

        // Handle function inputs by evaluating them
        const result = typeof expression === 'function'
            ? expression()
            : expression;

        // Create chain with evaluated result and config
        return createChain(result, config);
    };
}
