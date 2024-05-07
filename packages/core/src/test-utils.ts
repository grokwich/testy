import { ValidationResult, VerifyChain } from './types.js';

/**
 * Test helper to access protected _satisfies method
 */
export function satisfies<T>(chain: VerifyChain<T>, result: ValidationResult) {
    return (chain as any)._satisfies(result);
}
