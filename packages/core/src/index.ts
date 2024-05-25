/**
 * Testy validation system public API.
 *
 * This is the main entry point for the core package.
 * Implementation details are contained in layer1/testy-dsl.ts.
 */

// Export all types from layer1
export * from './layer1/types.js';
export * from './layer1/errors.js';
export * from './layer1/constants.js';
export * from './layer1/utils.js';

// Export DSL implementation and factory functions
export { createTesty, testy } from './layer1/testy-dsl.js';
export type { TestyFunction } from './layer1/testy-dsl.js';

// Note: We don't create default instances to avoid polluting global space
// Applications should create their own instances using createTesty()
