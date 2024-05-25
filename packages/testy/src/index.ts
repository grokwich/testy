/**
 * Main entry point for the @cmdr-dev/testy package.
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
} from '@cmdr-dev/testy-core';

// Export shared utilities
export * from '@cmdr-dev/testy-shared';

// Re-export runtime functions (for convenience and compatibility)
export * from '@cmdr-dev/testy-runtime';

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

    /**
     * Import path for the runtime functions.
     */
    importPath?: string;
}
