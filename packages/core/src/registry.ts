import { VerifyConfig, VerifyFunction } from './types.js';
import { createVerify } from './verify.js';

// Registry for storing named instances
const instanceRegistry = new Map<string, VerifyFunction>();

// Default configurations
const defaultAssertConfig: VerifyConfig = {
    name: 'assert',
    enabled: true,
    formatter: undefined,
    reporter: undefined
};

// Helper to check if we're in production
const isProduction = () => process.env.NODE_ENV === 'production';

// Default testy config is determined at instance creation time
function getDefaultTestyConfig(): VerifyConfig {
    return {
        name: 'testy',
        enabled: !isProduction(),
        formatter: undefined,
        reporter: undefined
    };
}

/**
 * Helper to merge configs ensuring all required properties are present
 */
function mergeConfig(base: VerifyConfig, override?: Partial<VerifyConfig>): VerifyConfig {
    if (!override) {
        return base;
    }

    return {
        ...base,
        ...override,
        // Ensure required properties are present
        name: override.name || base.name,
        enabled: override.enabled ?? base.enabled
    };
}

/**
 * Get an existing verify instance or create a new one with default or provided config
 */
export function getVerify(name: string, config?: Partial<VerifyConfig>): VerifyFunction {
    // Return existing instance if available and no new config provided
    if (instanceRegistry.has(name) && !config) {
        return instanceRegistry.get(name)!;
    }

    // Create with default config for known names
    if (name === 'assert') {
        const instance = createVerify(mergeConfig(defaultAssertConfig, config));
        instanceRegistry.set(name, instance);
        return instance;
    }

    if (name === 'testy') {
        const instance = createVerify(mergeConfig(getDefaultTestyConfig(), config));
        instanceRegistry.set(name, instance);
        return instance;
    }

    // For unknown names, require full config
    if (!config) {
        throw new Error(`No registered verify instance named "${name}" and no config provided`);
    }

    // For custom names, ensure required properties
    const fullConfig: VerifyConfig = {
        name,
        enabled: true,
        formatter: undefined,
        reporter: undefined,
        ...config
    };

    const instance = createVerify(fullConfig);
    instanceRegistry.set(name, instance);
    return instance;
}

/**
 * Register a verify instance with a name
 */
export function registerVerify(name: string, instance: VerifyFunction): VerifyFunction {
    instanceRegistry.set(name, instance);
    return instance;
}

/**
 * Unregister a verify instance
 */
export function unregisterVerify(name: string): boolean {
    return instanceRegistry.delete(name);
}
