/**
 * Shared utilities for the Testy validation system.
 */

/**
 * Re-export all logger-related functionality
 */
export * from './logger.js';

/**
 * Re-export unified configuration system
 */
export * from './config.js';

/**
 * Re-export the default configuration (used e.g. by the CLI config generator)
 */
export { defaultTestyConfig } from './default-config.js';

/**
 * Re-export color utilities
 */
export * from './color-utils.js';
