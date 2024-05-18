/**
 * Babel plugin to transform testy DSL into optimized runtime calls.
 */

import { declare } from '@babel/helper-plugin-utils';
import * as t from '@babel/types';
import { TestyTarget } from '@cmdr-dev/testy-core';
import { getLogger } from '@cmdr-dev/testy-shared';

// Import from our layered architecture
import { babelToTestyAST } from './layer2/index.js';
import { compileTestyAST, generateTestyScript } from './layer4/index.js';

// Module logger
const logger = getLogger('babel-plugin:transform');

// Type declaration for Babel plugin API
interface BabelAPI {
    assertVersion(version: number): void;
}

/**
 * Plugin configuration options.
 */
interface PluginOptions {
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
 * Default plugin options.
 */
const DEFAULT_OPTIONS: PluginOptions = {
    enabled: true,
    importPath: '@cmdr-dev/testy-core'
};

/**
 * Babel plugin for testy DSL.
 */
export default declare((api: BabelAPI, opts: PluginOptions) => {
    api.assertVersion(7);

    // Merge options with defaults
    const options = {
        ...DEFAULT_OPTIONS,
        ...opts
    };

    // Skip if disabled
    if (options.enabled === false) {
        return {
            name: 'babel-plugin-testy',
            visitor: {}
        };
    }

    // Imported runtime identifier reference
    let testyEvaluatorIdentifier: t.Identifier | null = null;

    return {
        name: 'babel-plugin-testy',
        visitor: {
            // Add import for the runtime function
            Program: {
                enter(path: any) {
                    // Create import for __testy_validate if it doesn't exist
                    const importPath = options.importPath || DEFAULT_OPTIONS.importPath;

                    if (!importPath) {
                        throw new Error('Import path is required for testy-babel-plugin');
                    }

                    const importDeclaration = t.importDeclaration(
                        [t.importSpecifier(
                            t.identifier('__testy_validate'),
                            t.identifier('__testy_validate')
                        )],
                        t.stringLiteral(importPath)
                    );

                    // Add import to the top of the file
                    path.unshiftContainer('body', importDeclaration);

                    // Save the imported identifier for later use
                    testyEvaluatorIdentifier = t.identifier('__testy_validate');
                }
            },

            // Process call expressions (potential testy DSLs)
            CallExpression(path: any) {
                try {
                    // Skip if already processed
                    if ((path.node as any).skipProcessing) {
                        return;
                    }

                    // Parse the testy DSL using Layer 2
                    const testyAST = babelToTestyAST(path);

                    // Skip if not a testy DSL
                    if (!testyAST) {
                        return;
                    }

                    // Generate the testy target using Layer 4
                    const testyTarget = compileTestyAST(
                        testyAST,
                        true // suppress errors in production
                    );

                    // Transform to __testy_validate call
                    const testyCall = generateTestyScript(testyTarget, testyEvaluatorIdentifier);

                    // Mark as processed to avoid re-processing
                    (testyCall as any).skipProcessing = true;

                    // Replace the chain with the testy call
                    path.replaceWith(testyCall);
                } catch (err: unknown) {
                    const error = err instanceof Error ? err : new Error(String(err));
                    logger.error(`Error transforming testy DSL: ${error.message}`);
                    // Continue with the next chain to avoid breaking the build
                }
            }
        }
    };
});
