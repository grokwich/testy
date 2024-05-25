/**
 * Unified Testy Configuration System
 *
 * This module provides a centralized configuration system that consolidates
 * all previously scattered configuration mechanisms across Testy packages.
 *
 * Configuration Priority (highest to lowest):
 * 4. createTesty(config) - Instance-level overrides
 * 3. overrideTestyConfig() - Runtime programmatic overrides
 * 2. .testy.json - Project-level file config
 * 1. packages/testy/.testy.json - Testy default template
 */

import * as fs from 'node:fs';
import * as path from 'node:path';
import { getLogger } from './logger.js';

const logger = getLogger('shared:config');

// Runtime-configurable settings (can be overridden at any level)
export interface TestyRuntimeConfig {
    instances: Record<string, { enabled: boolean }>;
    format: {
        colors: boolean;
        formatter?: string;
    };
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

// Complete configuration file structure
export interface UnifiedTestyConfig extends TestyBuildConfig {
    runtime: TestyRuntimeConfig;
    environments?: Record<string, Partial<TestyRuntimeConfig>>;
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
export function getInstanceConfig(instanceName: string): { enabled: boolean } {
    const config = getRuntimeConfig();

    // Return specific config if it exists
    if (config.instances[instanceName]) {
        return config.instances[instanceName];
    }

    // Fallback to default behavior for unregistered instances
    logger.debug(`No configuration found for instance '${instanceName}', using default enabled: true`);
    return { enabled: true };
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
    logger.debug('Applied runtime config overrides', { overrides });
}

/**
 * Load Testy default configuration template
 */
function loadTestyDefaults(): UnifiedTestyConfig {
    try {
        // Look for the template in the testy package
        const testyPackagePath = path.resolve(__dirname, '../../testy/.testy.json');

        if (fs.existsSync(testyPackagePath)) {
            const content = fs.readFileSync(testyPackagePath, 'utf8');
            return JSON.parse(content);
        }

        // Fallback to built-in defaults if template not found
        logger.warn('Testy template .testy.json not found, using built-in defaults');
        return getBuiltInDefaults();
    } catch (error) {
        logger.warn('Failed to load Testy defaults, using built-in fallback', { error });
        return getBuiltInDefaults();
    }
}

/**
 * Load project-level configuration
 */
function loadProjectConfig(): Partial<UnifiedTestyConfig> | null {
    try {
        const projectConfigPath = path.resolve(process.cwd(), '.testy.json');

        if (fs.existsSync(projectConfigPath)) {
            const content = fs.readFileSync(projectConfigPath, 'utf8');
            const config = JSON.parse(content);
            logger.debug('Loaded project configuration', { path: projectConfigPath });
            return config;
        }

        return null;
    } catch (error) {
        logger.warn('Failed to load project configuration', { error });
        return null;
    }
}

/**
 * Validate that requested environment exists in config
 */
function validateEnvironment(environment: string, config: UnifiedTestyConfig): void {
    if (!config.environments) {
        throw new Error(
            `Environment '${environment}' requested but no environments defined in .testy.json. ` +
            `Add an "environments" section or remove TESTY_ENV.`
        );
    }

    const availableEnvs = Object.keys(config.environments);
    if (!availableEnvs.includes(environment)) {
        throw new Error(
            `Environment '${environment}' not found in .testy.json. ` +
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

    // Level 1: Load Testy defaults
    const testyDefaults = loadTestyDefaults();

    // Level 2: Merge project config
    const projectConfig = loadProjectConfig();
    let fileConfig = testyDefaults;

    if (projectConfig) {
        fileConfig = deepMerge(testyDefaults, projectConfig);
    }

    // Apply environment-specific overrides
    const environment = getCurrentEnvironment();
    if (environment) {
        validateEnvironment(environment, fileConfig);

        const envOverrides = fileConfig.environments![environment];
        fileConfig.runtime = deepMerge(fileConfig.runtime, envOverrides);

        logger.debug(`Applied environment overrides for '${environment}'`, { envOverrides });
    }

    // Level 3: Apply runtime overrides
    if (Object.keys(runtimeOverrides).length > 0) {
        fileConfig.runtime = deepMerge(fileConfig.runtime, runtimeOverrides);
    }

    resolvedConfig = fileConfig;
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

/**
 * Built-in default configuration fallback
 */
function getBuiltInDefaults(): UnifiedTestyConfig {
    return {
        runtime: {
            instances: {
                assert: { enabled: true },
                testy: { enabled: true }
            },
            format: {
                colors: true
            }
        },
        babel: {
            clientFactories: {
                modulePatterns: ['testy', 'testies'],
                functionNames: ['getTesty']
            },
            directImports: {
                modulePatterns: ['testy', 'testies'],
                functionNames: ['assert', 'testy']
            },
            debug: {
                logBindingResolution: false
            }
        },
        cli: {
            defaultExtensions: ['.js', '.jsx', '.ts', '.tsx', '.mjs', '.cjs'],
            defaultModuleFormat: 'auto'
        },
        environments: {
            production: {
                instances: {
                    testy: { enabled: false }
                }
            },
            staging: {},
            development: {},
            local: {}
        }
    };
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
