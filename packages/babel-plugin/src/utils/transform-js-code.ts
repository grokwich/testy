/**
 * Utilities for creating TestyScript objects from DSL code.
 *
 * These utilities are primarily for testing purposes, allowing tests to
 * create real TestyScript objects from DSL code without having to manually
 * construct them.
 */

import { transformSync } from '@babel/core';
import testyPlugin from '@cmdr-dev/testy-babel-plugin';
import { PluginOptions } from '../layer5/plugin.js';

/**
 * Create a TestyScript object from DSL code (only intended for building test fixtures).
 *
 * This function uses the babel plugin to transform DSL code into a TestyScript object.
 * It's useful for testing formatters and other components that work with TestyScript objects.
 *
 * @param dslCode The DSL code to transform (e.g., "const x = 5; testy(x > 5).msg('Error');")
 * @param pluginOptions
 * @returns A TestyScript object
 */
export function transformJsCode(
    dslCode: string,
    pluginOptions: PluginOptions
): string {
    // Transform the code using the babel plugin
    const result = transformSync(dslCode, {
        plugins: [[testyPlugin, {
            moduleFormat: pluginOptions.moduleFormat,
            includeImports: pluginOptions.includeImports
        }]],
        filename: 'transform_dsl_to_testy_code.cjs',
        configFile: false,
        babelrc: false
    });

    if (!result || !result.code) {
        throw new Error(`Babel transformation failed: ${dslCode}`);
    }

    // The transformed code should be a TestyScript object literal
    console.log(`Transformed code: \n>>>\n${result.code}\n<<<`);

    return result.code;
}

