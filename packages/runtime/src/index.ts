/**
 * Testy Runtime Package
 *
 * This package provides the runtime validation functionality for Testy.
 * It contains Layer 6 (Runtime Validation) of the Testy architecture.
 */

// Export the runtime validation function
export { __testy_validate } from './layer6/validation.js';

// Export formatters and reporters
export { GraphFormatter } from './layer6/graph-formatter.js';

// Re-export core types for convenience
export type { Formatter, Reporter } from '@cmdr-dev/testy-core';
export { ValidationError } from '@cmdr-dev/testy-core';

/**
 * Default formatter for validation errors
 */
export { GraphFormatter as DefaultFormatter } from './layer6/graph-formatter.js';

/**
 * Fail-fast reporter for development - reports and throws error.
 */
export const FailFastReporter: import('@cmdr-dev/testy-core').Reporter = {
    report(formattedMessage: string, error: import('@cmdr-dev/testy-core').ValidationError): void {
        console.error(formattedMessage);
        throw error;
    }
};

/**
 * Log-only reporter for production - reports but doesn't throw.
 */
export const LogOnlyReporter: import('@cmdr-dev/testy-core').Reporter = {
    report(formattedMessage: string, error: import('@cmdr-dev/testy-core').ValidationError): void {
        console.error(formattedMessage);
        // In production, we might also want to send to monitoring/alerting
        // but we don't throw - execution continues
    }
};

/**
 * Get default reporter based on environment.
 */
export function getDefaultReporter(): import('@cmdr-dev/testy-core').Reporter {
    // Check NODE_ENV or similar production indicators
    const isProduction = process.env.NODE_ENV === 'production' ||
                        process.env.NODE_ENV === 'prod';

    return isProduction ? LogOnlyReporter : FailFastReporter;
}
