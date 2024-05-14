/**
 * Testy verification system public API.
 *
 * This is the main entry point for the core package.
 */

// Import types we need to reference in this file
import { VerifyChain, VerifyConfig } from './types.js';
import { getLogger } from '@cmdr-dev/testy-shared';

// Export all types from types.js
export * from './types.js';

// Export runtime verification
export { _testy_verify } from './verify.js';

// Module logger
const logger = getLogger('core');

/**
 * Type definition for a verification function.
 */
export interface VerifyFunction {
    (expression: any): VerifyChain;
    config: VerifyConfig;
}

/**
 * Default configuration for verification instances.
 */
const DEFAULT_CONFIG: VerifyConfig = {
    name: "default",
    enabled: true
};

/**
 * Map of registered verification instances.
 */
const verifyInstances: Record<string, VerifyFunction> = {};

/**
 * Create a verification instance with custom configuration.
 *
 * @param config Configuration options
 * @returns Verification function with chain methods
 */
export function createVerify(config: VerifyConfig): VerifyFunction {
    const verifyConfig: VerifyConfig = {
        ...DEFAULT_CONFIG,
        ...config
    };

    /**
     * Verification function that initiates a verification chain.
     *
     * @param expression Expression to verify
     * @returns Verification chain
     */
    const verify = function(expression: any): VerifyChain {
        // Start a new chain
        const chain = new VerifyChainImpl(verifyConfig, expression);
        return chain;
    } as VerifyFunction;

    // Store instance by name
    verifyInstances[verifyConfig.name] = verify;

    // Add config to verify function
    verify.config = verifyConfig;

    return verify;
}

/**
 * Implementation of the verification chain.
 */
class VerifyChainImpl implements VerifyChain {
    private config: VerifyConfig;
    private expression: any;
    private message?: string;
    private withValues: Array<{ name: string; value: any }> = [];
    private expectedError?: any;

    /**
     * Create a new verification chain.
     *
     * @param config Verification configuration
     * @param expression Expression to verify
     */
    constructor(config: VerifyConfig, expression: any) {
        this.config = config;
        this.expression = expression;
    }

    /**
     * Set a custom error message template.
     *
     * @param template Message template with #{var} placeholders
     * @returns Chain for further method calls
     */
    msg(template: string): VerifyChain {
        this.message = template;
        return this;
    }

    /**
     * Define context variable.
     *
     * @param name Variable name
     * @param value Expression to evaluate
     * @returns Chain for further method calls
     */
    with(name: string, value: any): VerifyChain {
        this.withValues.push({ name, value });
        return this;
    }

    /**
     * Specify expected error type.
     *
     * @param errorType Expected error constructor
     * @returns Chain for further method calls
     */
    throws(errorType: any): VerifyChain {
        this.expectedError = errorType;
        return this;
    }

    /**
     * This method is replaced at runtime by the Babel plugin.
     * This implementation is a fallback for non-transformed code.
     *
     * @returns True if verification succeeds
     * @throws Error if verification fails
     */
    [Symbol.toPrimitive](): boolean {
        // Check if the verification is enabled
        if (!this.config.enabled) {
            return true;
        }

        // This actual chain processing is done by the Babel plugin
        // If this code runs, it means the code wasn't transformed by the plugin

        logger.warn(
            `Verification was not transformed by the Babel plugin. ` +
            `Using fallback runtime verification with reduced capabilities.`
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
                const errorMessage = this.message || "Verification failed";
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
// Applications should create their own instances using createVerify()
