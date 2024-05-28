/**
 * Babel plugin to transform testy DSL into optimized runtime calls.
 *
 * This is the main entry point for the babel plugin.
 * It re-exports the plugin implementation from layer5.
 */

export { default, PluginOptions } from './layer5/plugin.js';

// Export utils for testing purposes
export * as utils from './utils/index.js';
