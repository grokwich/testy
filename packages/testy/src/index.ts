/**
 * Main entry point for the @cmdr-dev/testy package.
 *
 * This package re-exports the public API from internal packages.
 */

// Re-export core API
export {
    createVerify,
    VerifyFunction,
    VerifyChain,
    VerifyConfig,
    VerifyExpression,
    VerificationError,
    ExprNode,
    ExprNodes,
    SourceChain,
    Formatter,
    Reporter
} from '@cmdr-dev/testy-core';

// Export Babel plugin
import testyBabelPlugin from '@cmdr-dev/testy-babel-plugin';
export { testyBabelPlugin };

// Export shared utilities
export * from '@cmdr-dev/testy-shared';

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

/**
 * Babel plugin for testy verification chains.
 * @param api Babel API
 * @param opts Plugin options
 * @returns Babel plugin visitor
 */
export default function testyBabelTransform(api: any, opts: PluginOptions = {}): any {
    return testyBabelPlugin(api, opts);
}
