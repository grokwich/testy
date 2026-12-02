/**
 * Main entry point for the @grokwich/testy package.
 *
 * This package re-exports the public API from internal packages
 * and provides conventional default instances for quick start.
 */

// Re-export core API
export {
    createTesty,
    TestyFunction,
    TestyDSL,
    TestyConfig,
    TestyTarget,
    ValidationError,
    ExprNode,
    ExprNodes,
    TestyAST,
    Formatter,
    Reporter
} from '@grokwich/testy-core';

// Export shared utilities
export * from '@grokwich/testy-shared';

// Re-export runtime functions (for convenience and compatibility)
export * from '@grokwich/testy-runtime';

// Export conventional default instances
export { assert, testy } from './defaults.js';

/**
 * Babel plugin configuration options.
 */
export interface PluginOptions {
    /**
     * Whether to enable the plugin.
     */
    enabled?: boolean;
}
