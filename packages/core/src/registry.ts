import { VerifyFunction, VerifyConfig } from './types.js';
import { createVerify } from './verify.js';

/**
 * Registry of named verify instances
 */
const registry = new Map<string, VerifyFunction>();

/**
 * Get a verify instance by name. If the instance doesn't exist and a config is provided,
 * creates a new instance with that config.
 *
 * @example
 * ```typescript
 * // Get or create an instance
 * const assert = getVerify('assert', { name: 'assert', enabled: true });
 *
 * // Get an existing instance
 * const verify = getVerify('test-verify');
 * ```
 */
export function getVerify(name: string, config?: VerifyConfig): VerifyFunction {
    if (!registry.has(name)) {
        if (!config) {
            throw new Error(`No verify instance found with name: ${name}`);
        }
        registerVerify(name, createVerify(config));
    }
    return registry.get(name)!;
}

/**
 * Register a verify instance with a given name.
 *
 * @example
 * ```typescript
 * // Register a custom instance
 * registerVerify('debug', createVerify({
 *   name: 'debug',
 *   enabled: process.env.DEBUG === 'true'
 * }));
 * ```
 */
export function registerVerify(name: string, verify: VerifyFunction): void {
    if (registry.has(name)) {
        throw new Error(`Verify instance already registered with name: ${name}`);
    }
    registry.set(name, verify);
}

/**
 * Unregister a verify instance by name.
 *
 * @example
 * ```typescript
 * // Unregister when no longer needed
 * unregisterVerify('debug');
 * ```
 */
export function unregisterVerify(name: string): void {
    if (!registry.has(name)) {
        throw new Error(`No verify instance found with name: ${name}`);
    }
    registry.delete(name);
}
