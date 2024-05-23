/**
 * Main entry point for the Testy CLI package.
 * This module exports the public API for programmatic usage.
 */

export { transformFile, transformFiles, printSummary } from './transform.js';
export type { TransformConfig, TransformResult } from './transform.js';
export { createProgram, runCLI } from './cli.js';
