/**
 * AST Finder for Testy DSL.
 *
 * This module is responsible for finding testy() DSL call sites in a Babel AST.
 */

import * as t from '@babel/types';
import { NodePath } from '@babel/traverse';
import traverse from '@babel/traverse';
import { getLogger, getBabelConfig } from '@cmdr-dev/testy-shared';


// Module logger
const logger = getLogger('babel-plugin:ast-finder');

// Fixed, non-configurable official package rules
// @cmdr-dev/testy (conventional instances + createTesty) and @cmdr-dev/testy-core (createTesty)
const OFFICIAL_PACKAGES = ['@cmdr-dev/testy', '@cmdr-dev/testy-core'];
const OFFICIAL_FACTORY_NAME = 'createTesty';
const CONVENTIONAL_INSTANCES = ['assert', 'testy'];

// File-scoped cache of Testy bindings
interface TestyBindings {
    officialFactories: Set<string>;      // Variables created via createTesty()
    conventionalInstances: Set<string>;  // Pre-created instances (assert, testy)
    clientFactories: Set<string>;        // Variables created via custom factories
    directImports: Set<string>;          // Names directly imported from testies
}

// Cache for the current file
let testyBindings: TestyBindings | null = null;

/**
 * Reset the binding cache between files.
 * Called at the start of each new file transformation.
 */
export function resetBindingCache(): void {
    testyBindings = null;
}

/**
 * Initialize configuration from unified config system.
 */
export function initConfig(): void {
    // Reset binding cache when initializing config
    resetBindingCache();

    const config = getBabelConfig();
    if (config.debug?.logBindingResolution) {
        logger.debug('Testy configuration loaded', { config });
    }
}

/**
 * Find all testy() DSL call sites in a Babel AST.
 *
 * @param ast The Babel AST to search
 * @returns Array of NodePaths for each testy() call found
 */
export function findTestyCalls(ast: t.File): NodePath<t.CallExpression>[] {
    // Reset binding cache for new file
    resetBindingCache();

    const testyCalls: NodePath<t.CallExpression>[] = [];

    // Use traverse to find all testy() calls
    (traverse as unknown as (ast: any, visitors: any) => void)(ast, {
        CallExpression(path: NodePath<t.CallExpression>) {
            if (isTestyCall(path)) {
                testyCalls.push(path);
            }
        }
    });

    // Reset binding cache for new file
    resetBindingCache();

    logger.debug(`Found ${testyCalls.length} testy() calls`);
    return testyCalls;
}

/**
 * Determines if a NodePath represents a Testy validation call that should be transformed.
 *
 * The transform will be applied to calls that match one of these patterns:
 *
 * 1. Official Package Factory:
 *    - Import createTesty from @cmdr-dev/testy
 *    - Call it to create a validation function
 *    - Example: `import {createTesty} from '@cmdr-dev/testy'; const assert = createTesty(); assert(x > 5);`
 *
 * 2. Official Package Conventional Instances:
 *    - Import conventional instances (assert, testy) directly from @cmdr-dev/testy
 *    - These are pre-created instances using createTesty with sensible defaults
 *    - Example: `import {assert, testy} from '@cmdr-dev/testy'; assert(x > 5); testy(x > 5);`
 *
 * 3. Custom Factory Function:
 *    - Import a factory from a module matching configurable patterns exactly (default: `testy`, `testies`)
 *    - Imported factory name is one of clientFactories.functionNames (default: `getTesty`)
 *    - Example: `import {getTesty} from './utils/testy'; const verify = getTesty(); verify(x > 5);`
 *
 * 4. Direct Import from Testies:
 *    - Import directly from a module matching configurable patterns exactly (default: `testy`, `testies`),
 *      with an imported name from directImports.functionNames (default: `assert`, `testy`)
 *    - Example: `import { assert } from './lib/testies'; assert(x > 5);`
 *
 * This function performs a local analysis of import statements and variable declarations
 * within the current file to identify these patterns. It does not perform cross-file analysis.
 *
 * @param path Babel NodePath representing a CallExpression
 * @returns true if this call should be transformed, false otherwise
 */
export function isTestyCall(path: NodePath): boolean {
    // Basic structure checks
    if (!path.isCallExpression()) return false;

    // Note: the argument count is not checked here. A call to a recognized Testy binding
    // with the wrong number of arguments is still a Testy call, and is reported as a
    // usage error by babelToTestyAST instead of being silently left untransformed.

    // Only handle direct identifiers as callees for now
    const callee = path.get('callee');
    if (!callee.isIdentifier()) return false;

    const name = callee.node.name;

    // Lazily analyze bindings the first time we need them
    if (!testyBindings) {
        // Binding analysis needs a real Babel NodePath with scope information;
        // without it nothing can be resolved, so nothing is a Testy call
        if (!path.scope || !path.scope.getProgramParent) {
            return false;
        }

        const program = path.scope.getProgramParent().path as NodePath<t.Program>;
        testyBindings = analyzeTestyBindings(program);
    }

    // Check if the name is in any of our identified sets
    const isOfficialFactory = testyBindings.officialFactories.has(name);
    const isConventionalInstance = testyBindings.conventionalInstances.has(name);
    const isClientFactory = testyBindings.clientFactories.has(name);
    const isDirectImport = testyBindings.directImports.has(name);

    // Always log for debugging
    logger.debug(`Checking if ${name}() is a Testy call:`, {
        name,
        isOfficialFactory,
        isConventionalInstance,
        isClientFactory,
        isDirectImport,
        directImports: Array.from(testyBindings.directImports),
        location: path.node.loc ? `${path.node.loc.start.line}:${path.node.loc.start.column}` : 'unknown'
    });

    // Log the result if debugging is enabled
    const config = getBabelConfig();
    if (isOfficialFactory || isConventionalInstance || isClientFactory || isDirectImport) {
        if (config.debug?.logBindingResolution) {
            logger.debug(`Identified Testy call: ${name}()`, {
                location: path.node.loc,
                source: {
                    isOfficialFactory,
                    isConventionalInstance,
                    isClientFactory,
                    isDirectImport
                }
            });
        }
    }
    return isOfficialFactory || isConventionalInstance || isClientFactory || isDirectImport;
}

const MODULE_EXTENSIONS = /\.(?:[cm]?[jt]sx?)$/;

/**
 * Whether an import/require source matches one of the configured module patterns.
 * Matching is exact, never by substring: a pattern matches the whole specifier
 * (`testy`), or the imported file's name without extension (`./lib/testy.js`),
 * or the folder name of an index module (`./testy/index`).
 * So `@cmdr-dev/testy-runtime` or `./testy-helpers` do NOT match `testy`.
 */
export function matchesModulePattern(source: string, patterns: string[]): boolean {
    const segments = source.split('/').filter(Boolean);
    let base = (segments[segments.length - 1] ?? '').replace(MODULE_EXTENSIONS, '');
    if (base === 'index' && segments.length > 1) {
        base = segments[segments.length - 2];
    }
    return patterns.some(pattern => source === pattern || base === pattern);
}

/**
 * Analyze a program to identify all possible Testy function bindings.
 */
function analyzeTestyBindings(program: NodePath<t.Program>): TestyBindings {
    const officialFactories = new Set<string>();
    const conventionalInstances = new Set<string>();
    const clientFactories = new Set<string>();
    const directImports = new Set<string>();

    // Get configuration from unified system
    const config = getBabelConfig();

    logger.debug("babel config: ", config)

    program.traverse({
        // Handle ES Module imports
        ImportDeclaration(path) {
            const source = path.node.source.value;

            // OFFICIAL PACKAGE HANDLING (non-configurable)
            if (OFFICIAL_PACKAGES.some(pkg => source === pkg || source.startsWith(pkg + '/'))) {
                path.node.specifiers.forEach(specifier => {
                    const importedName = t.isImportSpecifier(specifier) && t.isIdentifier(specifier.imported)
                        ? specifier.imported.name
                        : 'default';
                    const localName = specifier.local.name;

                    // Handle createTesty factory imports
                    if (importedName === OFFICIAL_FACTORY_NAME || importedName === 'default') {
                        // Track factory usage
                        trackFactoryCalls(path, localName, officialFactories);
                    }
                    // Handle conventional instance imports (assert, testy)
                    else if (CONVENTIONAL_INSTANCES.includes(importedName)) {
                        // Add directly to conventionalInstances since these are pre-created instances
                        conventionalInstances.add(localName);
                        logger.debug(`Added conventional Testy instance: ${localName} (imported as ${importedName})`);
                    }
                });
            }

            // CLIENT FACTORY HANDLING (configurable)
            if (matchesModulePattern(source, config.clientFactories.modulePatterns)) {
                path.node.specifiers.forEach(specifier => {
                    const localName = specifier.local.name;
                    // Match on the exported name (as for require() and directImports);
                    // an alias (`import { getTesty as mk }`) is tracked under its local name
                    const importedName = t.isImportSpecifier(specifier)
                        ? (t.isIdentifier(specifier.imported) ? specifier.imported.name : specifier.imported.value)
                        : localName;

                    // Check if this import matches any of our factory function names
                    if (config.clientFactories.functionNames.includes(importedName)) {

                        // Track usage of this client factory
                        trackFactoryCalls(path, localName, clientFactories);
                    }
                });
            }

            // DIRECT IMPORT HANDLING (configurable)
            if (matchesModulePattern(source, config.directImports.modulePatterns)) {
                logger.debug(`Found import from module matching directImports pattern: ${source}`);
                path.node.specifiers.forEach(specifier => {
                    if (specifier.local) {
                        const localName = specifier.local.name;

                        // If functionNames is defined and not empty, filter by function name
                        if (config.directImports.functionNames &&
                            config.directImports.functionNames.length > 0) {

                            // Get the imported name (could be different from local name)
                            let importedName = localName;
                            if (t.isImportSpecifier(specifier) && specifier.imported && t.isIdentifier(specifier.imported)) {
                                importedName = specifier.imported.name;
                            }

                            // Check if this import matches any of our function names
                            if (config.directImports.functionNames.includes(importedName)) {
                                directImports.add(localName);
                                logger.debug(`Added direct import: ${localName} (matched function name)`);
                            }
                        } else {
                            // If no functionNames defined, add all imports from matching modules
                            directImports.add(localName);
                            logger.debug(`Added direct import: ${localName} (no function name filter)`);
                        }
                    }
                });
            }
        },

        // Handle CommonJS require statements
        VariableDeclarator(path) {
            // Look for patterns like: const { x } = require('y')
            if (t.isObjectPattern(path.node.init) || !t.isCallExpression(path.node.init)) {
                return;
            }

            const init = path.node.init;
            if (!t.isIdentifier(init.callee) || init.callee.name !== 'require' || init.arguments.length !== 1) {
                return;
            }

            // Get the module name
            const moduleArg = init.arguments[0];
            if (!t.isStringLiteral(moduleArg)) {
                return;
            }

            const source = moduleArg.value;

            // OFFICIAL PACKAGE HANDLING (non-configurable)
            if (OFFICIAL_PACKAGES.some(pkg => source === pkg || source.startsWith(pkg + '/'))) {
                // For object destructuring: const { createTesty, assert, testy } = require('@cmdr-dev/testy')
                if (t.isObjectPattern(path.node.id)) {
                    path.node.id.properties.forEach(prop => {
                        if (t.isObjectProperty(prop) && t.isIdentifier(prop.key)) {
                            const importedName = prop.key.name;
                            const localName = t.isIdentifier(prop.value) ? prop.value.name :
                                             (t.isIdentifier(prop.key) ? prop.key.name : '');

                            if (localName) {
                                // Handle createTesty factory imports
                                if (importedName === OFFICIAL_FACTORY_NAME) {
                                    // Track factory usage
                                    trackFactoryCalls(path, localName, officialFactories);
                                }
                                // Handle conventional instance imports (assert, testy)
                                else if (CONVENTIONAL_INSTANCES.includes(importedName)) {
                                    // Add directly to conventionalInstances since these are pre-created instances
                                    conventionalInstances.add(localName);
                                    logger.debug(`Added conventional Testy instance: ${localName} (imported as ${importedName})`);
                                }
                            }
                        }
                    });
                }
                // For direct assignment: const testy = require('@cmdr-dev/testy')
                else if (t.isIdentifier(path.node.id)) {
                    const localName = path.node.id.name;
                    trackFactoryCalls(path, localName, officialFactories);
                }
            }

            // CLIENT FACTORY HANDLING (configurable)
            if (matchesModulePattern(source, config.clientFactories.modulePatterns)) {
                // For object destructuring
                if (t.isObjectPattern(path.node.id)) {
                    path.node.id.properties.forEach(prop => {
                        if (t.isObjectProperty(prop) && t.isIdentifier(prop.key)) {
                            const importedName = prop.key.name;
                            const localName = t.isIdentifier(prop.value) ? prop.value.name : importedName;

                            // Check if this import matches any of our factory function names
                            if (config.clientFactories.functionNames.includes(importedName)) {

                                // Track usage of this client factory
                                trackFactoryCalls(path, localName, clientFactories);
                            }
                        }
                    });
                }
                // For direct assignment
                else if (t.isIdentifier(path.node.id)) {
                    const localName = path.node.id.name;
                    // For direct module imports, we'll check the variable usage
                    trackFactoryCalls(path, localName, clientFactories);
                }
            }

            // DIRECT IMPORT HANDLING (configurable)
            if (matchesModulePattern(source, config.directImports.modulePatterns)) {
                logger.debug(`Found import from module matching directImports pattern: ${source}`);

                // For object destructuring: const { assert, testy } = require('./testies')
                if (t.isObjectPattern(path.node.id)) {
                    path.node.id.properties.forEach(prop => {
                        if (t.isObjectProperty(prop) && t.isIdentifier(prop.key)) {
                            const importedName = prop.key.name;
                            const localName = t.isIdentifier(prop.value) ? prop.value.name : importedName;

                            // If functionNames is defined and not empty, filter by function name
                            if (config.directImports.functionNames &&
                                config.directImports.functionNames.length > 0) {

                                // Check if this import matches any of our function names
                                if (config.directImports.functionNames.includes(importedName)) {
                                    directImports.add(localName);
                                    logger.debug(`Added direct import: ${localName} (matched function name)`);
                                }
                            } else {
                                // If no functionNames defined, add all imports from matching modules
                                directImports.add(localName);
                                logger.debug(`Added direct import: ${localName} (no function name filter)`);
                            }
                        }
                    });
                }
                // For direct assignment: const testies = require('./testies')
                // We'd need to track usage of properties like testies.assert
                else if (t.isIdentifier(path.node.id)) {
                    const moduleName = path.node.id.name;

                    // Track member expressions like testies.assert
                    path.scope.path.traverse({
                        MemberExpression(memberPath) {
                            if (t.isIdentifier(memberPath.node.object) &&
                                memberPath.node.object.name === moduleName &&
                                t.isIdentifier(memberPath.node.property)) {

                                const propName = memberPath.node.property.name;

                                // If functionNames is defined and not empty, filter by function name
                                if (config.directImports.functionNames &&
                                    config.directImports.functionNames.length > 0) {

                                    // Check if this property matches any of our function names
                                    if (config.directImports.functionNames.includes(propName)) {

                                        // For member expressions used in variable assignments
                                        if (memberPath.parent && t.isVariableDeclarator(memberPath.parent) &&
                                            t.isIdentifier(memberPath.parent.id)) {
                                            directImports.add(memberPath.parent.id.name);
                                            logger.debug(`Added direct import via assignment: ${memberPath.parent.id.name}`);
                                        }
                                        // For direct usage in call expressions
                                        else if (memberPath.parent && t.isCallExpression(memberPath.parent) &&
                                                memberPath.parent.callee === memberPath.node) {
                                            // We can't add this directly to directImports since it's not a variable
                                            // But we can mark the call site as a Testy call
                                            logger.debug(`Identified direct member call: ${moduleName}.${propName}()`);
                                            // This is handled separately in isTestyCall
                                        }
                                    }
                                }
                            }
                        }
                    });
                }
            }
        }
    });

    // Log findings if debug is enabled
    if (config.debug?.logBindingResolution) {
        logger.debug('Testy binding analysis results:', {
            officialFactories: Array.from(officialFactories),
            conventionalInstances: Array.from(conventionalInstances),
            clientFactories: Array.from(clientFactories),
            directImports: Array.from(directImports)
        });
    }

    return { officialFactories, conventionalInstances, clientFactories, directImports };
}

/**
 * Track function calls to a factory and record the resulting variables.
 */
function trackFactoryCalls(
    path: NodePath,
    factoryName: string,
    resultSet: Set<string>
) {
    // Search the scope for variable declarations using the factory
    path.scope.path.traverse({
        VariableDeclarator(varPath) {
            if (
                t.isIdentifier(varPath.node.id) &&
                t.isCallExpression(varPath.node.init) &&
                t.isIdentifier(varPath.node.init.callee) &&
                varPath.node.init.callee.name === factoryName
            ) {
                // Record the variable name as a TestyCall creator
                resultSet.add(varPath.node.id.name);

                const config = getBabelConfig();
                if (config.debug?.logBindingResolution) {
                    logger.debug(`Found testy factory usage: ${varPath.node.id.name} = ${factoryName}(...)`);
                }
            }
        }
    });
}
