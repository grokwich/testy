/**
 * Unified Testy Configuration System
 *
 * This module provides a centralized configuration system that consolidates
 * all previously scattered configuration mechanisms across Testy packages.
 *
 * Configuration Priority (highest to lowest):
 * 3. createTesty(config) - Instance-level overrides
 * 2. overrideTestyConfig() - Runtime programmatic overrides
 * 1. packages/shared/src/default-config.ts - Default configuration template
 */

import { getLogger } from './logger.js';
import { defaultTestyConfig } from './default-config.js';

const logger = getLogger('shared:config');

// Runtime-configurable settings (can be overridden at any level)
export interface TestyRuntimeConfig {
    mode?: 'erased' | 'disabled' | 'fail-fast' | 'report-fast';
    format?: {
        /**
         * ANSI color output:
         * - 'auto' (default): color only when the output stream supports it
         *   (TTY detection; honors NO_COLOR / FORCE_COLOR)
         * - true: always emit colors
         * - false: never emit colors
         */
        colors?: boolean | 'auto';
        formatter?: 'default' | 'graph';
    };
}

// Instance-specific configuration
export interface TestyInstanceConfig {
    mode?: 'erased' | 'disabled' | 'fail-fast' | 'report-fast';
    enabled?: boolean;
}

// Build-time settings (locked at transform/compile time)
export interface TestyBuildConfig {
    babel: {
        clientFactories: {
            modulePatterns: string[];
            functionNames: string[];
        };
        directImports: {
            modulePatterns: string[];
            functionNames: string[];
        };
        debug: {
            logBindingResolution: boolean;
        };
    };
    cli: {
        defaultExtensions: string[];
        defaultModuleFormat: 'esm' | 'cjs' | 'auto';
    };
}

// Keys of an environment entry that override runtime settings; every other key names an instance
const RUNTIME_CONFIG_KEYS = ['mode', 'format'] as const;

/**
 * Environment-specific overrides: runtime settings (`mode`, `format`) plus
 * per-instance settings keyed by instance name (e.g. `testy`, `assert`).
 */
export type TestyEnvironmentConfig = Partial<TestyRuntimeConfig> & {
    [instanceName: string]: TestyInstanceConfig | TestyRuntimeConfig[keyof TestyRuntimeConfig];
};

// Complete configuration file structure
export interface UnifiedTestyConfig extends TestyBuildConfig {
    runtime: TestyRuntimeConfig;
    environments?: Record<string, TestyEnvironmentConfig>;
}

// Global configuration state
let resolvedConfig: UnifiedTestyConfig | null = null;
let currentEnvironment: string | null = null;
let runtimeOverrides: Partial<TestyRuntimeConfig> = {};
let registeredInstances: Set<string> = new Set(['assert', 'testy']); // Default instances

/**
 * Register a new instance name for configuration
 */
export function registerInstance(name: string): void {
    registeredInstances.add(name);
    logger.debug(`Registered Testy instance: ${name}`);
}

/**
 * Get all registered instance names
 */
export function getRegisteredInstances(): string[] {
    return Array.from(registeredInstances);
}

/**
 * Get configuration for a specific instance with fallback
 */
export function getInstanceConfig(instanceName: string): TestyInstanceConfig {
    const config = getRuntimeConfig();
    const environment = getCurrentEnvironment();

    // Check if we have environment-specific config for this instance
    const envEntry = environment ? getResolvedConfig().environments?.[environment] : undefined;
    if (envEntry && !isRuntimeConfigKey(instanceName) && envEntry[instanceName]) {
        const instanceConfig = envEntry[instanceName] as TestyInstanceConfig;
        const mode = instanceConfig.mode ?? config.mode ?? 'fail-fast';
        return {
            mode,
            enabled: instanceConfig.enabled ?? (mode !== 'disabled' && mode !== 'erased')
        };
    }

    // Fallback to default runtime mode
    logger.debug(`No specific configuration found for instance '${instanceName}', using default mode: ${config.mode || 'fail-fast'}`);
    return {
        mode: config.mode || 'fail-fast',
        enabled: config.mode !== 'disabled' && config.mode !== 'erased'
    };
}

/**
 * Get the current environment name from TESTY_ENV or programmatic override
 */
function getCurrentEnvironment(): string | null {
    return currentEnvironment || process.env.TESTY_ENV || null;
}

/**
 * Set the current environment programmatically
 */
export function setTestyEnvironment(environment: string): void {
    currentEnvironment = environment;
    // Clear resolved config to force reload with new environment
    resolvedConfig = null;
}

/**
 * Apply runtime configuration overrides
 */
export function overrideTestyConfig(overrides: Partial<TestyRuntimeConfig>): void {
    runtimeOverrides = deepMerge(runtimeOverrides, overrides);
    // Invalidate the cache so overrides apply even after config was already read
    resolvedConfig = null;
    logger.debug('Applied runtime config overrides', { overrides });
}

/**
 * Validate that requested environment exists in config
 */
function validateEnvironment(environment: string, config: UnifiedTestyConfig): void {
    if (!config.environments) {
        throw new Error(
            `Environment '${environment}' requested but no environments defined in configuration. ` +
            `Add an "environments" section or remove TESTY_ENV.`
        );
    }

    const availableEnvs = Object.keys(config.environments);
    if (!availableEnvs.includes(environment)) {
        throw new Error(
            `Environment '${environment}' not found in configuration. ` +
            `Available environments: ${availableEnvs.join(', ')}`
        );
    }
}

/**
 * Get the fully resolved configuration with environment and overrides applied
 */
export function getResolvedConfig(): UnifiedTestyConfig {
    if (resolvedConfig) {
        return resolvedConfig;
    }

    // Level 1: Start with Testy defaults from ESM import
    const config = structuredClone(defaultTestyConfig) as UnifiedTestyConfig;

    // Apply environment-specific overrides
    const environment = getCurrentEnvironment();
    if (environment) {
        validateEnvironment(environment, config);

        const envOverrides = pickRuntimeOverrides(config.environments![environment]);
        config.runtime = deepMerge(config.runtime, envOverrides);

        logger.debug(`Applied environment overrides for '${environment}'`, { envOverrides });
    }

    // Apply runtime overrides
    if (Object.keys(runtimeOverrides).length > 0) {
        config.runtime = deepMerge(config.runtime, runtimeOverrides);
    }

    resolvedConfig = config;
    logger.debug('Configuration resolved', {
        environment,
        hasRuntimeOverrides: Object.keys(runtimeOverrides).length > 0
    });

    return resolvedConfig;
}

/**
 * Get runtime configuration (with all overrides applied)
 */
export function getRuntimeConfig(): TestyRuntimeConfig {
    return getResolvedConfig().runtime;
}

/**
 * Get build-time configuration (Babel plugin settings)
 */
export function getBabelConfig() {
    return getResolvedConfig().babel;
}

/**
 * Get CLI configuration
 */
export function getCliConfig() {
    return getResolvedConfig().cli;
}

/**
 * Initialize Testy with early configuration
 */
export function initTesty(options: {
    environment?: string;
    overrides?: Partial<TestyRuntimeConfig>;
} = {}): void {
    if (options.environment) {
        setTestyEnvironment(options.environment);
    }

    if (options.overrides) {
        overrideTestyConfig(options.overrides);
    }

    // Force configuration resolution
    getResolvedConfig();

    logger.debug('Testy initialized', { options });
}

/**
 * Reset configuration state (mainly for testing)
 */
export function resetConfig(): void {
    resolvedConfig = null;
    currentEnvironment = null;
    runtimeOverrides = {};
    registeredInstances = new Set(['assert', 'testy']);
}

function isRuntimeConfigKey(key: string): boolean {
    return (RUNTIME_CONFIG_KEYS as readonly string[]).includes(key);
}

/**
 * Extract the runtime settings (mode, format) from an environment entry, ignoring instance entries
 */
function pickRuntimeOverrides(envConfig: TestyEnvironmentConfig): Partial<TestyRuntimeConfig> {
    const overrides: Partial<TestyRuntimeConfig> = {};
    if (envConfig.mode !== undefined) overrides.mode = envConfig.mode;
    if (envConfig.format !== undefined) overrides.format = envConfig.format;
    return overrides;
}

/**
 * Deep merge two objects
 */
function deepMerge<T>(target: T, source: Partial<T>): T {
    const result = { ...target };

    for (const key in source) {
        const value = source[key];
        if (value !== undefined) {
            if (typeof value === 'object' && value !== null && !Array.isArray(value)) {
                result[key] = deepMerge(result[key] || {} as any, value);
            } else {
                result[key] = value as any;
            }
        }
    }

    return result;
}
