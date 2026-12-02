/**
 * Testy DSL implementation and factory functions.
 *
 * This module contains the core implementation of the Testy DSL,
 * including the runtime fallback function and DSL implementation class.
 */

import { TestyDSL, TestyConfig } from './types.js';
import { getLogger, registerInstance, getInstanceConfig } from '@grokwich/testy-shared';

// Module logger
const logger = getLogger('core:testy-dsl');

// Set to track which modules have already shown the error message
const shownErrorModules = new Set<string>();

/**
 * Runtime testy function that should be replaced during transformation.
 * This function is called when the Babel plugin fails to transform a testy call.
 *
 * @param predicateExpr The predicate expression to validate
 * @returns A TestyDSL instance (but will throw an error first)
 */
export function testy(_predicateExpr: any): TestyDSL {
    // Get current module info from stack trace
    const stack = new Error().stack || '';
    const moduleMatch = stack.match(/at\s+(.+)\s+\((.+\.js):(\d+):(\d+)\)/);
    const modulePath = moduleMatch?.[2] || 'unknown';
    const lineNumber = moduleMatch?.[3] || '?';
    const columnNumber = moduleMatch?.[4] || '?';

    // Only show detailed error once per module
    if (!shownErrorModules.has(modulePath)) {
        shownErrorModules.add(modulePath);

        // Detailed error with full explanation
        throw new Error(
            'Testy call not transformed! This runtime error means the Babel plugin ' +
            'did not transform this testy() call during build.\n\n' +
            'Source location: ' + modulePath + ':' + lineNumber + ':' + columnNumber + '\n\n' +
            'Possible causes:\n' +
            '1. Babel plugin not configured in your build process\n' +
            '2. Testy call not recognized due to naming/import pattern\n\n' +
            'Make sure your calls follow one of these patterns:\n\n' +
            '1. Created from the official package: import { createTesty } from "@grokwich/testy"\n' +
            '   const assert = createTesty()\n' +
            '   assert(condition)\n\n' +
            '2. Created from your custom factory: import { getTesty } from "./validation/testy"\n' +
            '   const verify = getTesty()\n' +
            '   verify(condition)\n\n' +
            '3. Directly imported from your module: import { assert } from "./lib/testies"\n' +
            '   assert(condition)\n\n' +
            'The recognized module patterns and function names come from the Testy configuration\n' +
            '(babel.clientFactories and babel.directImports in the default config).\n\n' +
            'For detailed binding resolution logging, run the build with TESTY_LOG_LEVEL=debug.'
        );
    } else {
        // Simpler subsequent error for the same module
        throw new Error(
            `Testy call not transformed at ${modulePath}:${lineNumber}`
        );
    }
}

/**
 * Type definition for a validation function.
 */
export interface TestyFunction {
    (expression: any): TestyDSL;
    config: TestyConfig;
}

/**
 * Map of registered testy instances.
 */
const verifyInstances: Record<string, TestyFunction> = {};

/**
 * Create a testy instance with custom configuration.
 *
 * @param config Configuration options
 * @returns Testy function instance with the given config.
 */
export function createTesty(config: Partial<TestyConfig> = {}): TestyFunction {
    const name = config.name || "default";

    // Read `enabled` live (never copy it): the caller's value may be a getter, and the
    // environment can change after import (setTestyEnvironment / initTesty / TESTY_ENV).
    // Without an explicit value, the unified config decides per instance name.
    const testyConfig: TestyConfig = {
        name,
        get enabled() {
            return config.enabled ?? getInstanceConfig(name).enabled ?? true;
        },
        formatter: config.formatter,
        reporter: config.reporter
    };

    // Register this instance in the unified config system
    registerInstance(testyConfig.name);

    /**
     * Validation function that initiates a testy DSL.
     *
     * @param expression Expression to verify
     * @returns TestyDSL
     */
    const testy = function(expression: any): TestyDSL {
        const testyDSL = new TestyDSLImpl(testyConfig, expression);
        return testyDSL;
    } as TestyFunction;

    // Store instance by name
    verifyInstances[testyConfig.name] = testy;

    // Add config to testy function
    testy.config = testyConfig;

    return testy;
}

/**
 * Implementation of the testy DSL.
 */
class TestyDSLImpl implements TestyDSL {
    private config: TestyConfig;
    private expression: any;
    private message?: string;
    private withValues: Array<{ name: string; value: any }> = [];
    private expectedError?: any;

    /**
     * Create a new testy DSL.
     *
     * @param config Validation configuration
     * @param expression Expression to verify
     */
    constructor(config: TestyConfig, expression: any) {
        this.config = config;
        this.expression = expression;
    }

    /**
     * Set a custom error message template.
     *
     * @param template Message template with #{var} placeholders
     * @returns TestyDSL for further method calls
     */
    msg(template: string): TestyDSL {
        this.message = template;
        return this;
    }

    /**
     * Define context variable.
     *
     * @param name Variable name
     * @param value Expression to evaluate
     * @returns TestyDSL for further method calls
     */
    with(name: string, value: any): TestyDSL {
        this.withValues.push({ name, value });
        return this;
    }

    /**
     * Specify expected error type.
     *
     * @param errorType Expected error constructor
     * @returns TestyDSL for further method calls
     */
    throws(errorType: any): TestyDSL {
        this.expectedError = errorType;
        return this;
    }

    /**
     * This method is replaced at runtime by the Babel plugin.
     * This implementation is a fallback for non-transformed code.
     *
     * @returns True if validation succeeds
     * @throws Error if validation fails
     */
    [Symbol.toPrimitive](): boolean {
        // Get enabled status from unified config system
        const instanceConfig = getInstanceConfig(this.config.name);
        const enabled = this.config.enabled !== undefined ? this.config.enabled : instanceConfig.enabled;

        // Check if the validation is enabled
        if (!enabled) {
            return true;
        }

        // This actual chain processing is done by the Babel plugin
        // If this code runs, it means the code wasn't transformed by the plugin

        logger.warn(
            `Validation was not transformed by the Babel plugin. ` +
            `Using fallback runtime validation with reduced capabilities.`
        );

        try {
            // Create context from with values
            const context: Record<string, any> = {};
            for (const { name, value } of this.withValues) {
                context[name] = value;
            }

            // Simple expression evaluation for fallback mode
            const result = Boolean(this.expression);

            if (!result) {
                const errorMessage = this.message || "Validation failed";
                throw new Error(errorMessage);
            }

            return true;
        } catch (err) {
            const error = err instanceof Error ? err : new Error(String(err));

            // Process expected errors
            if (this.expectedError) {
                if (error instanceof this.expectedError) {
                    return true;
                }
                throw new Error(
                    `Expected error of type ${this.expectedError.name}, ` +
                    `but got ${error.constructor.name}: ${error.message}`,
                    { cause: err }
                );
            }

            throw error;
        }
    }
}
