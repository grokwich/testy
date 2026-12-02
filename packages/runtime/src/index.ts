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
export { DefaultFormatter } from './layer6/default-formatter.js';

// Re-export core types for convenience
export type { Formatter, Reporter } from '@grokwich/testy-core';
export { ValidationError } from '@grokwich/testy-core';

// Built-in reporters
export { FailFastReporter, LogOnlyReporter, getDefaultReporter } from './layer6/reporters.js';
