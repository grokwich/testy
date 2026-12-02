/**
 * Built-in reporters for validation failures.
 */

import type { Reporter, ValidationError } from '@grokwich/testy-core';

/**
 * Fail-fast reporter - prints the formatted failure to stderr and throws the error.
 */
export const FailFastReporter: Reporter = {
    report(formattedMessage: string, error: ValidationError): void {
        console.error(formattedMessage);
        throw error;
    }
};

/**
 * Log-only reporter - prints the formatted failure to stderr and lets execution continue.
 * Used for the 'report-fast' mode.
 */
export const LogOnlyReporter: Reporter = {
    report(formattedMessage: string, _error: ValidationError): void {
        console.error(formattedMessage);
    }
};

/**
 * Get default reporter based on NODE_ENV (production: log only, otherwise fail fast).
 */
export function getDefaultReporter(): Reporter {
    const nodeEnv = typeof process !== 'undefined' ? process.env?.NODE_ENV : undefined;
    const isProduction = nodeEnv === 'production' || nodeEnv === 'prod';
    return isProduction ? LogOnlyReporter : FailFastReporter;
}
