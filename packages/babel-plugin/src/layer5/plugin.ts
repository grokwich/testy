/**
 * Babel plugin to transform testy DSL into optimized runtime calls.
 */

import { declare } from '@babel/helper-plugin-utils';
import * as t from '@babel/types';
import { getLogger } from '@cmdr-dev/testy-shared';

// Import from our layered architecture
import { babelToTestyAST } from '../layer2/index.js';
import { compileTestyAST } from '../layer4/index.js';
import { initConfig, isTestyCall } from '../layer2/ast-finder.js';
// Import locally from layer5
import { generateTestyScript, targetToScriptAST } from './testy-script-generator.js';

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

    /**
     * Module format to use for imports.
     * - 'esm': Use ES module imports (import { x } from 'y')
     * - 'cjs': Use CommonJS imports (const { x } = require('y'))
     * - 'auto': Detect based on context (default)
     */
    moduleFormat?: 'esm' | 'cjs' | 'auto';

    /**
     * Whether to include import statements for runtime functions.
     * When false, assumes runtime functions are available in the execution context.
     * Useful for testing environments like vm.Script where dependencies are injected manually.
     */
    includeImports?: boolean;

    /**
     * Output format for the transformed code.
     * - 'wrapper': Generate __testy_validate() call with TestyScript object (default)
     * - 'object': Generate only the TestyScript object without the wrapper call
     * Useful for testing and analysis where you need direct access to the TestyScript object.
     */
    outputFormat?: 'wrapper' | 'object';

    /**
     * When true, processes any call that looks like testy() regardless of import context.
     * Useful for testing utilities that transform raw DSL code without proper imports.
     * Should only be used in controlled testing environments.
     */
    forceProcessTestyCalls?: boolean;
}

/**
 * Default plugin options.
 */
const DEFAULT_OPTIONS: PluginOptions = {
    enabled: true,
    importPath: '@cmdr-dev/testy-runtime',
    moduleFormat: 'auto',
    includeImports: true,
    outputFormat: 'wrapper'
};

/**
 * Check if a call expression looks like a testy call based on function name only.
 * This is a more permissive check used when forceProcessTestyCalls is enabled.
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
 * Debug utility to log AST path information
 */
function debugASTPath(path: any) {
    // We need to require this dynamically to avoid import issues
    const generate = require('@babel/generator').default;

    // Log the current path info
    console.log('\n==== DEBUG: AST PATH ANALYSIS ====');
    console.log('CURRENT PATH INFO:');
    console.log('- Type:', path.type);
    console.log('- Node type:', path.node.type);
    console.log('- Code:', generate(path.node).code);
    console.log('- Location:', path.node.loc ? `${path.node.loc.start.line}:${path.node.loc.start.column}` : 'unknown');

    // Check if parent exists
    if (!path.parentPath) {
        console.log('\nWARNING: No parent path found!');
        return;
    }

    // Log parent node info
    console.log('\nDIRECT PARENT INFO:');
    console.log('- Parent type:', path.parentPath.type);
    console.log('- Parent node type:', path.parentPath.node.type);

    // Safely log parent code
    try {
        const parentCode = generate(path.parentPath.node).code;
        console.log('- Parent code:', parentCode);
    } catch (e: any) {
        console.log('- Error generating parent code:', e.message);
    }

    // Check if this is part of a method chain
    if (path.parentPath.isMemberExpression()) {
        console.log('\n*** IMPORTANT: This call is part of a method chain! ***');
        console.log('- Member property:', path.parentPath.node.property.name);
    }

    // Log parent chain (traversing up)
    console.log('\nPARENT CHAIN:');
    let currentPath = path.parentPath;
    let level = 1;
    while (currentPath) {
      console.log(`LEVEL ${level}:`);
      console.log('- Type:', currentPath.type);
      console.log('- Node type:', currentPath.node.type);

      try {
          console.log('- Code:', generate(currentPath.node).code);
      } catch (e: any) {
          console.log('- Error generating code:', e.message);
      }

      // If this is an expression statement, it's likely the top level
      if (currentPath.isExpressionStatement()) {
        console.log('*** FOUND EXPRESSION STATEMENT (likely top level) ***');
      }

      // Move up
      currentPath = currentPath.parentPath;
      level++;
    }

    // Log AST structure specifically for method chains
    console.log('\nMETHOD CHAIN ANALYSIS:');
    if (path.parentPath && path.parentPath.isMemberExpression()) {
      console.log('DETECTED: This call is part of a method chain (it\'s the object of a member expression)');

      // Log the member expression details
      const memberExpr = path.parentPath;
      console.log('- Member property:', memberExpr.node.property.name);

      // Check if this member expression is part of a call
      if (memberExpr.parentPath && memberExpr.parentPath.isCallExpression()) {
        console.log('- This member is called as a method');
        console.log('- Method call code:', generate(memberExpr.parentPath.node).code);

        // Log the arguments to the method call
        const args = memberExpr.parentPath.node.arguments;
        if (args && args.length > 0) {
          console.log('- Method arguments:');
          args.forEach((arg: any, i: number) => {
            console.log(`  Arg ${i}:`, generate(arg).code);
          });
        }
      }
    }

    // Find the expression statement containing this path
    console.log('\nFINDING CONTAINING EXPRESSION:');
    let exprPath = path;
    while (exprPath && !exprPath.isExpressionStatement()) {
      exprPath = exprPath.parentPath;
    }

    if (exprPath && exprPath.isExpressionStatement()) {
      console.log('FOUND EXPRESSION STATEMENT:');
      console.log('- Full expression:', generate(exprPath.node).code);
      console.log('- This is what should be replaced to remove chain methods');
    } else {
      console.log('NO CONTAINING EXPRESSION STATEMENT FOUND');
    }

    console.log('==== END DEBUG ====\n');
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
                    const importPath = options.importPath || DEFAULT_OPTIONS.importPath;

                    if (!importPath) {
                        throw new Error('Import path is required for testy-babel-plugin');
                    }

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
                            t.stringLiteral(importPath)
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
                                    [t.stringLiteral(importPath)]
                                )
                            )
                        ]);
                    }

                    // Add import to the top of the file
                    path.unshiftContainer('body', importNode);

                    logger.debug(`Added ${moduleFormat} import for __testy_validate from ${importPath}`);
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

                    if (options.forceProcessTestyCalls) {
                        // In force mode, use the more permissive check
                        shouldProcess = looksLikeTestyCall(path);
                        if (shouldProcess) {
                            logger.debug(`Force processing testy-like call at ${path.node.loc?.start.line}:${path.node.loc?.start.column}`);
                        }
                    } else {
                        // Normal mode: use strict validation
                        shouldProcess = isTestyCall(path);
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

                    // Transform to __testy_validate call or just the TestyScript object
                    const outputFormat = options.outputFormat || DEFAULT_OPTIONS.outputFormat;
                    const testyCall = generateTestyScript(
                        testyTarget,
                        testyEvaluatorIdentifier,
                        { outputFormat }
                    );

                    // Mark as processed to avoid re-processing
                    (testyCall as any).skipProcessing = true;

                    // Debug the AST path to understand the structure
                    // debugASTPath(path);

                    // Find the top-level expression statement containing the entire chain
                    let exprPath = path;
                    while (exprPath && !exprPath.isExpressionStatement()) {
                        exprPath = exprPath.parentPath;
                    }

                    if (exprPath && exprPath.isExpressionStatement()) {
                        // We found the expression statement, replace it with a new one containing just the __testy_validate call
                        console.log('Replacing entire expression statement');
                        exprPath.replaceWith(t.expressionStatement(testyCall));
                    } else {
                        // Fallback to replacing just the original call
                        console.log('No expression statement found, replacing only the original call');
                        path.replaceWith(testyCall);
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
