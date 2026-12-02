/**
 * Babel plugin to transform testy DSL into optimized runtime calls.
 */

import { declare } from '@babel/helper-plugin-utils';
import * as t from '@babel/types';
import { getLogger } from '@cmdr-dev/testy-shared';

// Import from our layered architecture
import { initConfig, isTestyCall } from '../layer2/ast-finder.js';
import { babelToTestyAST, getChainEndPath } from '../layer2/index.js';
import { compileTestyAST } from '../layer4/index.js';
// Import locally from layer5
import { generateValidateCall } from './testy-script-generator.js';

// Module logger
const logger = getLogger('babel-plugin:transform');

// Type declaration for Babel plugin API
interface BabelAPI {
    assertVersion(version: number): void;
}

/**
 * Plugin configuration options.
 */
export interface PluginOptions {
    /**
     * Whether to enable the plugin.
     */
    enabled?: boolean;

    /**
     * Module format to use for imports.
     * - 'esm': Use ES module imports (import { x } from 'y')
     * - 'cjs': Use CommonJS imports (const { x } = await import('y'))
     * - 'auto': Detect based on context (default)
     */
    moduleFormat?: 'esm' | 'cjs' | 'auto';

    /**
     * Whether to include import statements for runtime functions.
     * When false, assumes runtime functions are available in the execution context.
     * Useful for testing environments like vm.Script where dependencies are injected manually.
     */
    includeImports?: boolean;
}

/**
 * Default plugin options.
 */
const DEFAULT_OPTIONS: PluginOptions = {
    enabled: true,
    moduleFormat: 'auto',
    includeImports: true
};

/**
 * Check if a call expression looks like a testy call based on function name only.
 * This is a more permissive check used when 'includeImports' is false.
 */
function looksLikeTestyCall(path: any): boolean {
    if (!path.node.callee) {
        return false;
    }

    // Check for direct identifier calls like testy() or assert()
    if (path.node.callee.type === 'Identifier') {
        const name = path.node.callee.name;
        return name === 'testy' || name === 'assert';
    }

    // Check for member expression calls like obj.testy()
    if (path.node.callee.type === 'MemberExpression' &&
        path.node.callee.property &&
        path.node.callee.property.type === 'Identifier') {
        return path.node.callee.property.name === 'testy';
    }

    return false;
}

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
            // Add import for the runtime function and initialize configuration
            Program: {
                enter(path: any) {
                    // Initialize configuration for Testy binding detection
                    initConfig();

                    // Always create the identifier for __testy_validate
                    testyEvaluatorIdentifier = t.identifier('__testy_validate');

                    // Only add imports if includeImports is true (default)
                    if (options.includeImports === false) {
                        logger.debug('Skipping import generation (includeImports: false)');
                        return;
                    }

                    // Create import for __testy_validate if it doesn't exist
                    const runtimeImport = '@cmdr-dev/testy-runtime'

                    // Determine module format to use
                    let moduleFormat = options.moduleFormat || DEFAULT_OPTIONS.moduleFormat;

                    // If auto, try to detect the format
                    if (moduleFormat === 'auto') {
                        // Check if there are any existing ESM imports in the file
                        const hasEsmImports = path.node.body.some(
                            (node: any) => t.isImportDeclaration(node)
                        );

                        // Check if there are any CommonJS requires in the file
                        const hasCjsRequires = path.node.body.some(
                            (node: any) =>
                                t.isVariableDeclaration(node) &&
                                node.declarations.some((decl: any) =>
                                    t.isCallExpression(decl.init) &&
                                    t.isIdentifier(decl.init.callee) &&
                                    decl.init.callee.name === 'require'
                                )
                        );

                        // Prefer the format that's already in use
                        if (hasEsmImports && !hasCjsRequires) {
                            moduleFormat = 'esm';
                        } else if (hasCjsRequires && !hasEsmImports) {
                            moduleFormat = 'cjs';
                        } else {
                            // Default to ESM if we can't determine
                            moduleFormat = 'esm';
                        }

                        logger.debug(`Auto-detected module format: ${moduleFormat}`);
                    }

                    // Create the appropriate import statement
                    let importNode;
                    if (moduleFormat === 'esm') {
                        // ES Module import
                        importNode = t.importDeclaration(
                            [t.importSpecifier(
                                t.identifier('__testy_validate'),
                                t.identifier('__testy_validate')
                            )],
                            t.stringLiteral(runtimeImport)
                        );
                    } else {
                        // CommonJS require
                        importNode = t.variableDeclaration('const', [
                            t.variableDeclarator(
                                t.objectPattern([
                                    t.objectProperty(
                                        t.identifier('__testy_validate'),
                                        t.identifier('__testy_validate'),
                                        false, true
                                    )
                                ]),
                                t.callExpression(
                                    t.identifier('require'),
                                    [t.stringLiteral(runtimeImport)]
                                )
                            )
                        ]);
                    }

                    // Add import to the top of the file
                    path.unshiftContainer('body', importNode);

                    logger.debug(`Added ${moduleFormat} import for __testy_validate from ${runtimeImport}`);
                }
            },

            // Process call expressions (potential testy DSLs)
            CallExpression(path: any) {
                try {
                    // Skip if already processed
                    if ((path.node as any).skipProcessing) {
                        return;
                    }

                    // Check if this is a Testy call using our identification rules
                    // or if we should force process calls that look like testy calls
                    let shouldProcess = false;

                    if (options?.includeImports) {
                        // Normal mode: use strict validation
                        shouldProcess = isTestyCall(path);
                    } else {
                        // In force mode, use the more permissive check
                        shouldProcess = looksLikeTestyCall(path);
                        if (shouldProcess) {
                            logger.debug(`Force processing testy-like call at ${path.node.loc?.start.line}:${path.node.loc?.start.column}`);
                        }
                    }

                    if (!shouldProcess) {
                        // Check if this looks like a testy or assert call but wasn't recognized
                        if (path.node.callee &&
                            ((path.node.callee.type === 'Identifier' &&
                              (path.node.callee.name === 'testy' || path.node.callee.name === 'assert')) ||
                             (path.node.callee.type === 'MemberExpression' &&
                              path.node.callee.property &&
                              path.node.callee.property.name === 'testy'))) {
                            const location = path.node.loc ? `${path.node.loc.start.line}:${path.node.loc.start.column}` : 'unknown';
                            logger.info(`Found function call '${path.node.callee.name || 'testy'}()' at ${location} but it was not recognized as a Testy call. This may be a regular function with the same name.`);
                        }
                        return;
                    }

                    // Parse the testy DSL using Layer 2
                    // babelToTestyAST will do basic sanity checks but relies on us to identify Testy calls
                    const testyAST = babelToTestyAST(path);

                    // Skip if parsing failed
                    if (!testyAST) {
                        logger.debug(`Failed to parse Testy DSL at ${path.node.loc?.start.line}:${path.node.loc?.start.column}`);
                        return;
                    }

                    // Generate the testy target using Layer 4
                    const testyTarget = compileTestyAST(
                        testyAST,
                        true // suppress errors in production
                    );

                    // Transform to __testy_validate call
                    const testyCall = generateValidateCall(
                        testyTarget,
                        testyEvaluatorIdentifier
                    );

                    // Mark as processed to avoid re-processing
                    (testyCall as any).skipProcessing = true;

                    // Replace the whole DSL chain (testy(...).msg(...).with(...)), and only the chain:
                    // when the chain is a statement of its own, replace that statement
                    const chainEnd = getChainEndPath(path);
                    const parent = chainEnd.parentPath;
                    if (parent && parent.isExpressionStatement()) {
                        logger.debug('Replacing entire expression statement');
                        parent.replaceWith(t.expressionStatement(testyCall));
                    } else {
                        logger.debug('Chain is part of a larger expression, replacing only the chain');
                        chainEnd.replaceWith(testyCall);
                    }
                } catch (err: unknown) {
                    const error = err instanceof Error ? err : new Error(String(err));
                    logger.error(`Error transforming testy DSL: ${error.message}`);
                    // Continue with the next chain to avoid breaking the build
                }
            }
        }
    };
});
