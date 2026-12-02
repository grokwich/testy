/**
 * Tests for the unified Testy configuration system
 */

import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import {
    getResolvedConfig,
    getRuntimeConfig,
    setTestyEnvironment,
    overrideTestyConfig,
    registerInstance,
    getInstanceConfig,
    getRegisteredInstances,
    resetConfig
} from './config.js';

describe('Unified Testy Configuration System', () => {
    beforeEach(() => {
        // Reset config state before each test
        resetConfig();

        // Mock process.env
        delete process.env.TESTY_ENV;
    });

    afterEach(() => {
        // Clean up environment
        delete process.env.TESTY_ENV;
    });

    describe('Basic Configuration Loading', () => {
        it('should load default configuration', () => {
            const config = getResolvedConfig();

            // Test against actual values from default config
            expect(config.runtime.mode).toBe('fail-fast');
            expect(config.runtime.format?.colors).toBe('auto');
            expect(config.runtime.format?.formatter).toBe('default');
            expect(config.babel.debug.logBindingResolution).toBe(false);
            expect(config.cli.defaultModuleFormat).toBe('auto');
        });
    });

    describe('Environment-Aware Configuration', () => {
        it('should apply production environment overrides', () => {
            setTestyEnvironment('production');

            const testyConfig = getInstanceConfig('testy');
            const assertConfig = getInstanceConfig('assert');

            // Production environment in config disables testy and sets assert to report-fast
            expect(testyConfig.mode).toBe('erased');
            expect(assertConfig.mode).toBe('report-fast');
        });

        it('should apply staging environment overrides', () => {
            setTestyEnvironment('staging');

            const testyConfig = getInstanceConfig('testy');
            const assertConfig = getInstanceConfig('assert');

            // Staging has specific overrides
            expect(assertConfig.mode).toBe('fail-fast');
            expect(testyConfig.mode).toBe('fail-fast');
        });

        it('should use TESTY_ENV environment variable', () => {
            process.env.TESTY_ENV = 'production';

            const testyConfig = getInstanceConfig('testy');
            const assertConfig = getInstanceConfig('assert');

            expect(testyConfig.mode).toBe('erased'); // Production erases testy
            expect(assertConfig.mode).toBe('report-fast'); // Production sets assert to report-fast
        });

        it('should prioritize programmatic environment over env var', () => {
            process.env.TESTY_ENV = 'production';
            setTestyEnvironment('staging');

            const testyConfig = getInstanceConfig('testy');

            // Should use staging (programmatic) not production (env var)
            expect(testyConfig.mode).toBe('fail-fast'); // Staging sets to fail-fast
        });

        it('should throw error for invalid environment', () => {
            expect(() => {
                setTestyEnvironment('nonexistent');
                getResolvedConfig();
            }).toThrow(/Environment 'nonexistent' not found/);
        });
    });

    describe('Dynamic Instance Configuration', () => {
        it('should register and configure custom instances', () => {
            registerInstance('foobar');
            registerInstance('apiValidator');

            const registered = getRegisteredInstances();

            expect(registered).toContain('foobar');
            expect(registered).toContain('apiValidator');
            expect(registered).toContain('assert'); // Default
            expect(registered).toContain('testy'); // Default
        });

        it('should provide fallback config for unregistered instances', () => {
            const config = getInstanceConfig('unknownInstance');

            expect(config.mode).toBe('fail-fast'); // Default fallback
            expect(config.enabled).toBe(true); // Default fallback
        });
    });

    describe('Runtime Configuration Overrides', () => {
        it('should apply runtime overrides', () => {
            overrideTestyConfig({
                mode: 'disabled',
                format: {
                    colors: false
                }
            });

            const config = getRuntimeConfig();
            const testyConfig = getInstanceConfig('testy');

            expect(config.mode).toBe('disabled');
            expect(config.format?.colors).toBe(false);
            expect(testyConfig.mode).toBe('disabled'); // Inherits from runtime
        });

        it('should merge multiple runtime overrides', () => {
            overrideTestyConfig({
                mode: 'disabled'
            });

            overrideTestyConfig({
                format: {
                    colors: false
                }
            });

            const config = getRuntimeConfig();

            expect(config.mode).toBe('disabled'); // First override
            expect(config.format?.colors).toBe(false); // Second override
        });

        it('should apply overrides on top of environment config', () => {
            setTestyEnvironment('production');
            overrideTestyConfig({
                format: {
                    colors: false  // Override environment setting
                }
            });

            const config = getRuntimeConfig();
            const testyConfig = getInstanceConfig('testy');

            expect(testyConfig.mode).toBe('erased'); // From environment
            expect(config.format?.colors).toBe(false); // From runtime override
        });
    });

    describe('Configuration Hierarchy Integration', () => {
        it('should properly layer all configuration sources', () => {
            // Level 1: Environment
            setTestyEnvironment('production');

            // Level 2: Runtime override
            overrideTestyConfig({
                mode: 'disabled'
            });

            const config = getRuntimeConfig();
            const testyConfig = getInstanceConfig('testy');
            const assertConfig = getInstanceConfig('assert');

            // Default: mode = 'fail-fast', colors = true
            // Environment: testy.mode = 'erased', assert.mode = 'report-fast'
            // Runtime: mode = 'disabled'

            expect(testyConfig.mode).toBe('erased'); // Environment override
            expect(assertConfig.mode).toBe('report-fast'); // Environment override
            expect(config.mode).toBe('disabled'); // Runtime override
        });
    });

    describe('Error Handling and Edge Cases', () => {
        it('should reset configuration state properly', () => {
            // Set up some state
            setTestyEnvironment('production');
            overrideTestyConfig({
                format: {
                    colors: false
                }
            });
            registerInstance('custom');

            // Reset
            resetConfig();

            // State should be cleared
            const instances = getRegisteredInstances();
            expect(instances).toEqual(['assert', 'testy']); // Back to defaults

            // Should not throw when getting config
            expect(() => getResolvedConfig()).not.toThrow();
        });
    });

    describe('Regression: override caching and environment merging', () => {
        it('should apply overrides made after config was already resolved', () => {
            expect(getRuntimeConfig().format?.formatter).toBe('default');
            overrideTestyConfig({ format: { formatter: 'graph' } });
            expect(getRuntimeConfig().format?.formatter).toBe('graph');
        });

        it('should apply runtime settings from an environment entry (local -> graph formatter)', () => {
            setTestyEnvironment('local');
            expect(getRuntimeConfig().format?.formatter).toBe('graph');
        });

        it('should not leak instance entries into runtime config', () => {
            setTestyEnvironment('production');
            expect(Object.keys(getRuntimeConfig()).sort()).toEqual(['format', 'mode']);
            expect(getInstanceConfig('testy')).toEqual({ mode: 'erased', enabled: false });
            expect(getInstanceConfig('assert')).toEqual({ mode: 'report-fast', enabled: true });
        });
    });
});
