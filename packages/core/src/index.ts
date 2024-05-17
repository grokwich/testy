/**
 * Testy validation system public API.
 *
 * This is the main entry point for the core package.
 */

// Import types we need to reference in this file
import { TestyDSL, TestyConfig } from './types.js';
import { getLogger } from '@cmdr-dev/testy-shared';

// Export all types from types.js
export * from './types.js';

// Export all error types and utilities
export * from './errors.js';

// Export runtime validation
export { __testy_validate } from './validation.js';

// Module logger
const logger = getLogger('core');

/**
 * Type definition for a validation function.
 */
export interface TestyFunction {
    (expression: any): TestyDSL;
    config: TestyConfig;
}

/**
 * Default configuration for testy instances.
 */
const DEFAULT_CONFIG: TestyConfig = {
    name: "default",
    enabled: true
};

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
export function createTesty(config: TestyConfig): TestyFunction {
    const testyConfig: TestyConfig = {
        ...DEFAULT_CONFIG,
        ...config
    };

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
        // Check if the validation is enabled
        if (!this.config.enabled) {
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
                    `but got ${error.constructor.name}: ${error.message}`
                );
            }

            throw error;
        }
    }
}

// Export utility functions
export * from './utils.js';

// Note: We don't create default instances to avoid polluting global space
// Applications should create their own instances using createTesty()
