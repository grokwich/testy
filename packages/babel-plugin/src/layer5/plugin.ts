/**
 * Babel plugin to transform testy DSL into optimized runtime calls.
 */

import { declare } from '@babel/helper-plugin-utils';
import * as t from '@babel/types';
import { getLogger, getInstanceConfig } from '@cmdr-dev/testy-shared';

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
 * Name used at the call site: `assert` for assert(...), `testy` for obj.testy(...).
 */
function getCalleeName(callee: t.Node): string | null {
    if (t.isIdentifier(callee)) {
        return callee.name;
    }
    if (t.isMemberExpression(callee) && !callee.computed && t.isIdentifier(callee.property)) {
        return callee.property.name;
    }
    return null;
}

/**
 * The configured name of the instance being called, for build-time config lookups:
 * - `import { testy as check } from '@cmdr-dev/testy'` -> 'testy' (the imported name)
 * - `const check = createTesty({ name: 'testy' })`     -> 'testy' (the createTesty name)
 * - otherwise the name used at the call site.
 */
function getInstanceName(path: any): string | null {
    const callee = path.node.callee;
    const callSiteName = getCalleeName(callee);
    if (!t.isIdentifier(callee)) {
        return callSiteName;
    }
    const binding = path.scope.getBinding(callee.name);
    const decl = binding?.path?.node;
    if (t.isImportSpecifier(decl)) {
        return t.isIdentifier(decl.imported) ? decl.imported.name : decl.imported.value;
    }
    if (t.isVariableDeclarator(decl) && t.isCallExpression(decl.init)) {
        const [config] = decl.init.arguments;
        if (t.isObjectExpression(config)) {
            for (const prop of config.properties) {
                if (t.isObjectProperty(prop) && !prop.computed &&
                    ((t.isIdentifier(prop.key) && prop.key.name === 'name') ||
                     (t.isStringLiteral(prop.key) && prop.key.value === 'name')) &&
                    t.isStringLiteral(prop.value)) {
                    return prop.value.value;
                }
            }
        }
        // createTesty() without a name registers as 'default'
        if (t.isIdentifier(decl.init.callee) && decl.init.callee.name === 'createTesty') {
            return 'default';
        }
    }
    return callSiteName;
}

/**
 * An expression referring to the Testy instance being called, if it is bound in scope
 * (an import, require or createTesty() variable). Unbound callees (e.g. in tests that
 * evaluate transformed code without imports) get no reference.
 */
function getInstanceReference(path: any): t.Expression | null {
    const callee = path.node.callee;
    if (t.isIdentifier(callee)) {
        return path.scope.hasBinding(callee.name) ? t.identifier(callee.name) : null;
    }
    if (t.isMemberExpression(callee) && t.isIdentifier(callee.object) && path.scope.hasBinding(callee.object.name)) {
        return t.cloneNode(callee);
    }
    return null;
}

/**
 * Check if a call expression looks like a testy call based on function name only.
 * This is a more permissive check used when 'includeImports' is false.
 */
function looksLikeTestyCall(path: any): boolean {
    // Name-based guess only: require the single-argument Testy shape so that e.g.
    // Node's assert(value, message) is never mistaken for a Testy call
    if (!path.node.callee || path.node.arguments.length !== 1) {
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

    // Runtime import for the current file, inserted on exit only if something was transformed
    let pendingImport: t.Statement | null = null;
    let transformedCount = 0;
    let erasedCount = 0;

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
                    pendingImport = null;
                    transformedCount = 0;
                    erasedCount = 0;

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

                    // Defer adding the import until we know the file contains Testy calls
                    pendingImport = importNode;
                },

                exit(path: any, state: any) {
                    // Tools such as testy-cli read what was done from the file metadata
                    if (state?.file?.metadata) {
                        state.file.metadata.testy = { transformed: transformedCount, erased: erasedCount };
                    }
                    if (pendingImport && transformedCount > 0) {
                        path.unshiftContainer('body', pendingImport);
                        logger.debug(`Added import for __testy_validate (${transformedCount} call(s) transformed)`);
                    }
                    pendingImport = null;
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
                        // Explain calls that look like Testy calls but were not transformed
                        const callee = path.node.callee;
                        const location = path.node.loc ? `${path.node.loc.start.line}:${path.node.loc.start.column}` : 'unknown';
                        if (t.isIdentifier(callee) && (callee.name === 'testy' || callee.name === 'assert')) {
                            logger.info(`Found function call '${callee.name}()' at ${location} but it was not recognized as a Testy call. This may be a regular function with the same name.`);
                        } else if (options?.includeImports && t.isMemberExpression(callee) &&
                                   t.isIdentifier(callee.property) && callee.property.name === 'testy') {
                            logger.info(`Found member call '.testy()' at ${location}: only calls through a plain identifier (e.g. testy(...)) are transformed; assign the instance to a variable first.`);
                        }
                        return;
                    }

                    // Parse the testy DSL using Layer 2
                    // babelToTestyAST will do basic sanity checks but relies on us to identify Testy calls
                    const testyAST = babelToTestyAST(path);

                    // Generate the testy target using Layer 4
                    // Usage errors fail the build rather than silently disabling the check
                    const testyTarget = compileTestyAST(testyAST, false);

                    // Transform to __testy_validate call
                    const testyCall = generateValidateCall(
                        testyTarget,
                        testyEvaluatorIdentifier
                    );

                    // Mark as processed to avoid re-processing
                    (testyCall as any).skipProcessing = true;

                    // Build-time erasure: instances configured as 'erased' for the build environment
                    // (e.g. TESTY_ENV=production) are removed from the output entirely
                    const calleeName = getInstanceName(path);
                    if (calleeName && getInstanceConfig(calleeName).mode === 'erased') {
                        const chainEnd = getChainEndPath(path);
                        const parent = chainEnd.parentPath;
                        if (parent && parent.isExpressionStatement()) {
                            parent.remove();
                        } else {
                            chainEnd.replaceWith(t.booleanLiteral(true));
                        }
                        erasedCount++;
                        logger.debug(`Erased ${calleeName}() call (mode 'erased')`);
                        return;
                    }

                    // Pass the calling instance so the runtime can apply its live configuration
                    const instanceRef = getInstanceReference(path);
                    const scriptArg = testyCall.arguments[0];
                    if (instanceRef && t.isObjectExpression(scriptArg)) {
                        scriptArg.properties.push(t.objectProperty(t.identifier('instance'), instanceRef));
                    }

                    // Replace the whole DSL chain (testy(...).msg(...).with(...)), and only the chain:
                    // when the chain is a statement of its own, replace that statement
                    transformedCount++;
                    const chainEnd = getChainEndPath(path);
                    const parent = chainEnd.parentPath;
                    // Keep the source position so generated code (retainLines, source maps)
                    // and stack traces point at the original testy() line
                    testyCall.loc = path.node.loc;
                    if (parent && parent.isExpressionStatement()) {
                        logger.debug('Replacing entire expression statement');
                        const statement = t.expressionStatement(testyCall);
                        statement.loc = parent.node.loc;
                        parent.replaceWith(statement);
                    } else {
                        logger.debug('Chain is part of a larger expression, replacing only the chain');
                        chainEnd.replaceWith(testyCall);
                    }
                } catch (err: unknown) {
                    const error = err instanceof Error ? err : new Error(String(err));
                    // Fail the build with a code frame pointing at the offending Testy call
                    throw path.buildCodeFrameError(`[testy] ${error.message}`);
                }
            }
        }
    };
});
