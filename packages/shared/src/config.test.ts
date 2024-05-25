/**
 * Tests for the unified Testy configuration system
 */

import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import * as fs from 'node:fs';
import * as path from 'node:path';
import {
    getResolvedConfig,
    getRuntimeConfig,
    getBabelConfig,
    getCliConfig,
    setTestyEnvironment,
    overrideTestyConfig,
    registerInstance,
    getInstanceConfig,
    getRegisteredInstances,
    initTesty,
    resetConfig
} from './config.js';

// Mock fs module
vi.mock('node:fs');

describe('Unified Testy Configuration System', () => {
    beforeEach(() => {
        // Reset config state before each test
        resetConfig();

        // Clear all mocks
        vi.clearAllMocks();

        // Mock process.env
        delete process.env.TESTY_ENV;

        // Mock process.cwd to return a test directory
        vi.spyOn(process, 'cwd').mockReturnValue('/test/project');
    });

    afterEach(() => {
        // Clean up environment
        delete process.env.TESTY_ENV;
        vi.restoreAllMocks();
    });

    describe('Basic Configuration Loading', () => {
        it('should load built-in defaults when no config files exist', () => {
            // Mock fs.existsSync to return false (no config files)
            vi.mocked(fs.existsSync).mockReturnValue(false);

            const config = getResolvedConfig();

            expect(config.runtime.instances.assert.enabled).toBe(true);
            expect(config.runtime.instances.testy.enabled).toBe(true);
            expect(config.runtime.format.colors).toBe(true);
            expect(config.babel.debug.logBindingResolution).toBe(false);
            expect(config.cli.defaultModuleFormat).toBe('auto');
        });

        it('should load template from testy package when available', () => {
            const templateConfig = {
                runtime: {
                    instances: {
                        assert: { enabled: true },
                        testy: { enabled: false } // Different from built-in default
                    },
                    format: {
                        colors: false
                    }
                },
                babel: {
                    clientFactories: {
                        modulePatterns: ['custom'],
                        functionNames: ['getCustom']
                    },
                    directImports: {
                        modulePatterns: ['custom'],
                        functionNames: ['custom']
                    },
                    debug: {
                        logBindingResolution: true
                    }
                },
                cli: {
                    defaultExtensions: ['.js'],
                    defaultModuleFormat: 'esm'
                },
                environments: {
                    test: {
                        instances: {
                            testy: { enabled: true }
                        }
                    }
                }
            };

            // Mock testy package template exists
            vi.mocked(fs.existsSync).mockImplementation((path: any) => {
                return path.includes('testy/.testy.json');
            });

            vi.mocked(fs.readFileSync).mockImplementation((path: any) => {
                if (path.includes('testy/.testy.json')) {
                    return JSON.stringify(templateConfig);
                }
                return '';
            });

            const config = getResolvedConfig();

            expect(config.runtime.instances.testy.enabled).toBe(false);
            expect(config.runtime.format.colors).toBe(false);
            expect(config.babel.debug.logBindingResolution).toBe(true);
            expect(config.cli.defaultModuleFormat).toBe('esm');
        });

        it('should load and merge project configuration', () => {
            const templateConfig = {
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
                        modulePatterns: [],
                        functionNames: []
                    },
                    directImports: {
                        modulePatterns: [],
                        functionNames: []
                    },
                    debug: {
                        logBindingResolution: false
                    }
                },
                cli: {
                    defaultExtensions: ['.js'],
                    defaultModuleFormat: 'auto'
                },
                environments: {}
            };

            const projectConfig = {
                runtime: {
                    format: {
                        colors: false  // Override colors
                    }
                },
                babel: {
                    debug: {
                        logBindingResolution: true  // Override debug
                    }
                },
                environments: {
                    production: {
                        instances: {
                            testy: { enabled: false }
                        }
                    },
                    staging: {
                        instances: {
                            assert: { enabled: false }
                        }
                    }
                }
            };

            vi.mocked(fs.existsSync).mockImplementation((path: any) => {
                return path.includes('testy/.testy.json') || path.includes('.testy.json');
            });

            vi.mocked(fs.readFileSync).mockImplementation((path: any) => {
                if (path.includes('testy/.testy.json')) {
                    return JSON.stringify(templateConfig);
                }
                if (path.includes('.testy.json')) {
                    return JSON.stringify(projectConfig);
                }
                return '';
            });

            const config = getResolvedConfig();

            // Should merge project overrides
            expect(config.runtime.format.colors).toBe(false); // From project
            expect(config.babel.debug.logBindingResolution).toBe(true); // From project
            expect(config.runtime.instances.assert.enabled).toBe(true); // From template
            expect(config.environments?.production).toBeDefined();
            expect(config.environments?.staging).toBeDefined();
        });
    });

    describe('Environment-Aware Configuration', () => {
        beforeEach(() => {
            const baseConfig = {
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
                        modulePatterns: [],
                        functionNames: []
                    },
                    directImports: {
                        modulePatterns: [],
                        functionNames: []
                    },
                    debug: {
                        logBindingResolution: false
                    }
                },
                cli: {
                    defaultExtensions: ['.js'],
                    defaultModuleFormat: 'auto'
                },
                environments: {
                    production: {
                        instances: {
                            testy: { enabled: false }
                        },
                        format: {
                            colors: false
                        }
                    },
                    staging: {
                        instances: {
                            assert: { enabled: false }
                        }
                    },
                    development: {
                        format: {
                            colors: true
                        }
                    }
                }
            };

            vi.mocked(fs.existsSync).mockReturnValue(true);
            vi.mocked(fs.readFileSync).mockReturnValue(JSON.stringify(baseConfig));
        });

        it('should apply production environment overrides', () => {
            setTestyEnvironment('production');

            const config = getRuntimeConfig();

            expect(config.instances.testy.enabled).toBe(false);
            expect(config.format.colors).toBe(false);
            expect(config.instances.assert.enabled).toBe(true); // Not overridden
        });

        it('should apply staging environment overrides', () => {
            setTestyEnvironment('staging');

            const config = getRuntimeConfig();

            expect(config.instances.assert.enabled).toBe(false);
            expect(config.instances.testy.enabled).toBe(true); // Not overridden
            expect(config.format.colors).toBe(true); // Default value
        });

        it('should use TESTY_ENV environment variable', () => {
            process.env.TESTY_ENV = 'production';

            const config = getRuntimeConfig();

            expect(config.instances.testy.enabled).toBe(false);
            expect(config.format.colors).toBe(false);
        });

        it('should prioritize programmatic environment over env var', () => {
            process.env.TESTY_ENV = 'production';
            setTestyEnvironment('staging');

            const config = getRuntimeConfig();

            // Should use staging (programmatic) not production (env var)
            expect(config.instances.assert.enabled).toBe(false); // staging override
            expect(config.instances.testy.enabled).toBe(true); // staging doesn't override
        });

        it('should throw error for invalid environment', () => {
            expect(() => {
                setTestyEnvironment('nonexistent');
                getResolvedConfig();
            }).toThrow(/Environment 'nonexistent' not found/);
        });

        it('should throw error when no environments defined but env requested', () => {
            const configWithoutEnvs = {
                runtime: {
                    instances: {},
                    format: {
                        colors: true
                    }
                },
                babel: {
                    clientFactories: {
                        modulePatterns: [],
                        functionNames: []
                    },
                    directImports: {
                        modulePatterns: [],
                        functionNames: []
                    },
                    debug: {
                        logBindingResolution: false
                    }
                },
                cli: {
                    defaultExtensions: ['.js'],
                    defaultModuleFormat: 'auto'
                }
                // No environments section
            };

            vi.mocked(fs.readFileSync).mockReturnValue(JSON.stringify(configWithoutEnvs));

            expect(() => {
                setTestyEnvironment('production');
                getResolvedConfig();
            }).toThrow(/no environments defined in \.testy\.json/);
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

            expect(config.enabled).toBe(true); // Default fallback
        });

        it('should return specific config for registered instances', () => {
            const baseConfig = {
                runtime: {
                    instances: {
                        assert: { enabled: true },
                        testy: { enabled: false },
                        foobar: { enabled: true }
                    },
                    format: {
                        colors: true
                    }
                },
                babel: {
                    clientFactories: {
                        modulePatterns: [],
                        functionNames: []
                    },
                    directImports: {
                        modulePatterns: [],
                        functionNames: []
                    },
                    debug: {
                        logBindingResolution: false
                    }
                },
                cli: {
                    defaultExtensions: ['.js'],
                    defaultModuleFormat: 'auto'
                },
                environments: {}
            };

            vi.mocked(fs.existsSync).mockReturnValue(true);
            vi.mocked(fs.readFileSync).mockReturnValue(JSON.stringify(baseConfig));

            registerInstance('foobar');

            expect(getInstanceConfig('assert').enabled).toBe(true);
            expect(getInstanceConfig('testy').enabled).toBe(false);
            expect(getInstanceConfig('foobar').enabled).toBe(true);
        });

        it('should handle environment overrides for custom instances', () => {
            const baseConfig = {
                runtime: {
                    instances: {
                        foobar: { enabled: true },
                        apiValidator: { enabled: true }
                    },
                    format: {
                        colors: true
                    }
                },
                babel: {
                    clientFactories: {
                        modulePatterns: [],
                        functionNames: []
                    },
                    directImports: {
                        modulePatterns: [],
                        functionNames: []
                    },
                    debug: {
                        logBindingResolution: false
                    }
                },
                cli: {
                    defaultExtensions: ['.js'],
                    defaultModuleFormat: 'auto'
                },
                environments: {
                    production: {
                        instances: {
                            foobar: { enabled: false },
                            apiValidator: { enabled: false }
                        }
                    }
                }
            };

            vi.mocked(fs.existsSync).mockReturnValue(true);
            vi.mocked(fs.readFileSync).mockReturnValue(JSON.stringify(baseConfig));

            registerInstance('foobar');
            registerInstance('apiValidator');
            setTestyEnvironment('production');

            expect(getInstanceConfig('foobar').enabled).toBe(false);
            expect(getInstanceConfig('apiValidator').enabled).toBe(false);
        });
    });

    describe('Runtime Configuration Overrides', () => {
        beforeEach(() => {
            const baseConfig = {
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
                        modulePatterns: [],
                        functionNames: []
                    },
                    directImports: {
                        modulePatterns: [],
                        functionNames: []
                    },
                    debug: {
                        logBindingResolution: false
                    }
                },
                cli: {
                    defaultExtensions: ['.js'],
                    defaultModuleFormat: 'auto'
                },
                environments: {}
            };

            vi.mocked(fs.existsSync).mockReturnValue(true);
            vi.mocked(fs.readFileSync).mockReturnValue(JSON.stringify(baseConfig));
        });

        it('should apply runtime overrides', () => {
            overrideTestyConfig({
                instances: {
                    testy: { enabled: false }
                },
                format: {
                    colors: false
                }
            });

            const config = getRuntimeConfig();

            expect(config.instances.testy.enabled).toBe(false);
            expect(config.format.colors).toBe(false);
            expect(config.instances.assert.enabled).toBe(true); // Not overridden
        });

        it('should merge multiple runtime overrides', () => {
            overrideTestyConfig({
                instances: {
                    testy: { enabled: false }
                }
            });

            overrideTestyConfig({
                format: {
                    colors: false
                }
            });

            const config = getRuntimeConfig();

            expect(config.instances.testy.enabled).toBe(false); // First override
            expect(config.format.colors).toBe(false); // Second override
        });

        it('should apply overrides on top of environment config', () => {
            const configWithEnv = {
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
                        modulePatterns: [],
                        functionNames: []
                    },
                    directImports: {
                        modulePatterns: [],
                        functionNames: []
                    },
                    debug: {
                        logBindingResolution: false
                    }
                },
                cli: {
                    defaultExtensions: ['.js'],
                    defaultModuleFormat: 'auto'
                },
                environments: {
                    production: {
                        instances: {
                            testy: { enabled: false }
                        },
                        format: {
                            colors: false
                        }
                    }
                }
            };

            vi.mocked(fs.readFileSync).mockReturnValue(JSON.stringify(configWithEnv));

            setTestyEnvironment('production');
            overrideTestyConfig({
                format: {
                    colors: true  // Override environment setting
                }
            });

            const config = getRuntimeConfig();

            expect(config.instances.testy.enabled).toBe(false); // From environment
            expect(config.format.colors).toBe(true); // From runtime override
        });
    });

    describe('Configuration Hierarchy Integration', () => {
        it('should properly layer all configuration sources', () => {
            const templateConfig = {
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
                        modulePatterns: [],
                        functionNames: []
                    },
                    directImports: {
                        modulePatterns: [],
                        functionNames: []
                    },
                    debug: {
                        logBindingResolution: false
                    }
                },
                cli: {
                    defaultExtensions: ['.js'],
                    defaultModuleFormat: 'auto'
                },
                environments: {
                    production: {
                        instances: {
                            testy: { enabled: false }
                        }
                    }
                }
            };

            const projectConfig = {
                runtime: {
                    format: {
                        colors: false  // Level 2: Project override
                    }
                },
                environments: {
                    production: {
                        format: {
                            colors: true  // Level 3: Environment override
                        }
                    }
                }
            };

            vi.mocked(fs.existsSync).mockReturnValue(true);
            vi.mocked(fs.readFileSync).mockImplementation((path: any) => {
                if (path.includes('testy/.testy.json')) {
                    return JSON.stringify(templateConfig);
                }
                return JSON.stringify(projectConfig);
            });

            // Level 3: Environment
            setTestyEnvironment('production');

            // Level 4: Runtime override
            overrideTestyConfig({
                instances: {
                    assert: { enabled: false }
                }
            });

            const config = getRuntimeConfig();

            // Template: testy.enabled = true, colors = true, assert.enabled = true
            // Project: colors = false
            // Environment: testy.enabled = false, colors = true
            // Runtime: assert.enabled = false

            expect(config.instances.testy.enabled).toBe(false); // Environment override
            expect(config.format.colors).toBe(true); // Environment override
            expect(config.instances.assert.enabled).toBe(false); // Runtime override
        });
    });

    describe('Specialized Configuration Getters', () => {
        beforeEach(() => {
            const config = {
                runtime: {
                    instances: {
                        assert: { enabled: true }
                    },
                    format: {
                        colors: true
                    }
                },
                babel: {
                    clientFactories: {
                        modulePatterns: ['babel-test'],
                        functionNames: ['getBabel']
                    },
                    directImports: {
                        modulePatterns: ['babel-direct'],
                        functionNames: ['babel']
                    },
                    debug: {
                        logBindingResolution: true
                    }
                },
                cli: {
                    defaultExtensions: ['.test.js'],
                    defaultModuleFormat: 'esm'
                },
                environments: {}
            };

            vi.mocked(fs.existsSync).mockReturnValue(true);
            vi.mocked(fs.readFileSync).mockReturnValue(JSON.stringify(config));
        });

        it('should return babel configuration', () => {
            const babelConfig = getBabelConfig();

            expect(babelConfig.clientFactories.modulePatterns).toContain('babel-test');
            expect(babelConfig.directImports.functionNames).toContain('babel');
            expect(babelConfig.debug.logBindingResolution).toBe(true);
        });

        it('should return CLI configuration', () => {
            const cliConfig = getCliConfig();

            expect(cliConfig.defaultExtensions).toContain('.test.js');
            expect(cliConfig.defaultModuleFormat).toBe('esm');
        });
    });

    describe('Early Initialization', () => {
        it('should initialize with environment and overrides', () => {
            const baseConfig = {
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
                        modulePatterns: [],
                        functionNames: []
                    },
                    directImports: {
                        modulePatterns: [],
                        functionNames: []
                    },
                    debug: {
                        logBindingResolution: false
                    }
                },
                cli: {
                    defaultExtensions: ['.js'],
                    defaultModuleFormat: 'auto'
                },
                environments: {
                    staging: {
                        instances: {
                            testy: { enabled: false }
                        }
                    }
                }
            };

            vi.mocked(fs.existsSync).mockReturnValue(true);
            vi.mocked(fs.readFileSync).mockReturnValue(JSON.stringify(baseConfig));

            initTesty({
                environment: 'staging',
                overrides: {
                    format: {
                        colors: false
                    }
                }
            });

            const config = getRuntimeConfig();

            expect(config.instances.testy.enabled).toBe(false); // Environment
            expect(config.format.colors).toBe(false); // Override
        });
    });

    describe('Error Handling and Edge Cases', () => {
        it('should handle JSON parsing errors gracefully', () => {
            vi.mocked(fs.existsSync).mockReturnValue(true);
            vi.mocked(fs.readFileSync).mockReturnValue('invalid json');

            // Should fall back to built-in defaults
            const config = getResolvedConfig();

            expect(config.runtime.instances.assert.enabled).toBe(true);
            expect(config.runtime.instances.testy.enabled).toBe(true);
        });

        it('should handle missing config files gracefully', () => {
            vi.mocked(fs.existsSync).mockReturnValue(false);

            const config = getResolvedConfig();

            expect(config.runtime.instances.assert.enabled).toBe(true);
            expect(config.runtime.instances.testy.enabled).toBe(true);
        });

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
});
