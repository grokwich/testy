/**
 * Validation testing utilities for Testy DSL code.
 *
 * These utilities provide convenient functions for testing DSL transformation
 * and validation scenarios, particularly for testing ValidationError cases.
 */

import { ValidationError } from '@grokwich/testy-core';
import { transformSync } from '@babel/core';
import testyPlugin from '@grokwich/testy-babel-plugin';
import { evalTransformedJSCode } from './eval-transformed-code.js';

interface PluginOptions {
    moduleFormat?: 'esm' | 'cjs';
    includeImports?: boolean;
}

/**
 * Transform DSL code with the Testy Babel plugin and return the generated code.
 */
function transformJsCode(dslCode: string, pluginOptions: PluginOptions): string {
    const result = transformSync(dslCode, {
        plugins: [[testyPlugin, pluginOptions]],
        filename: 'transform_dsl_to_testy_code.cjs',
        configFile: false,
        babelrc: false
    });
    if (!result || !result.code) {
        throw new Error(`Babel transformation failed: ${dslCode}`);
    }
    return result.code;
}

/**
 * Transform DSL code and execute it, expecting successful execution.
 *
 * @param dslCode The DSL code to transform and execute
 * @param context Additional context variables for execution
 * @returns The execution context after running the code
 */
export function expectTransformEvalToSucceed(
    dslCode: string,
    context: Record<string, any> = {}
): any {
    // Transform the DSL code to JavaScript
    const pluginOptions: PluginOptions = {
        moduleFormat: 'cjs',
        includeImports: false  // Let evalTransformedJSCode handle dependencies
    };
    const transformedJS = transformJsCode(dslCode, pluginOptions);

    // Execute using the unified utility
    return evalTransformedJSCode(transformedJS, {
        context,
        stripModuleSyntax: true
    });
}

/**
 * Transform DSL code and execute it, expecting a ValidationError to be thrown.
 *
 * @param dslCode The DSL code to transform and execute
 * @param context Additional context variables for execution
 * @returns The ValidationError that was thrown
 * @throws Error if no ValidationError is thrown or a different error occurs
 */
export function expectTransformEvalToThrowValidationError(
    dslCode: string,
    context: Record<string, any> = {}
): ValidationError {
    try {
        expectTransformEvalToSucceed(dslCode, context);
    } catch (error) {
        if (error instanceof ValidationError) {
            return error;
        }
        throw error;
    }
    throw new Error('Expected ValidationError to be thrown, but code succeeded');
}
