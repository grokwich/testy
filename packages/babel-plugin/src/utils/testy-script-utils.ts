/**
 * Utilities for creating TestyScript objects from DSL code.
 *
 * These utilities are primarily for testing purposes, allowing tests to
 * create real TestyScript objects from DSL code without having to manually
 * construct them.
 */

import { transformSync } from '@babel/core';
import { TestyScript } from '@cmdr-dev/testy-core';
import testyPlugin from '@cmdr-dev/testy-babel-plugin';

/**
 * Create a TestyScript object from DSL code.
 *
 * This function uses the babel plugin to transform DSL code into a TestyScript object.
 * It's useful for testing formatters and other components that work with TestyScript objects.
 *
 * @param dslCode The DSL code to transform (e.g., "testy(x > 5).msg('Error')")
 * @param context Optional context object to provide values for template variables
 * @returns A TestyScript object
 */
export function createTestyScriptFromDSL(
    dslCode: string,
    context?: Record<string, any>
): TestyScript {
    // Wrap the DSL code in a function to make it valid JavaScript
    // const wrappedCode = `function test() { ${dslCode}; }`;
    const wrappedCode = dslCode;

    // Transform the code using the babel plugin
    const result = transformSync(wrappedCode, {
        plugins: [[testyPlugin, {
            moduleFormat: 'cjs',
            outputFormat: 'object',  // Return just the TestyScript object
            includeImports: false,   // Don't include imports
            forceProcessTestyCalls: true  // Force process testy calls without import validation
        }]],
        parserOpts: {
            plugins: ['jsx'] // No need for typescript plugin since we're using JS
        },
        filename: 'test.cjs',
        configFile: false,
        babelrc: false
    });

    if (!result || !result.code) {
        throw new Error('Babel transformation failed');
    }

    // The transformed code should be a TestyScript object literal
    console.log('Transformed code:', result.code);

    // Evaluate the TestyScript object directly
    try {
        // The result.code should be a valid JavaScript expression that evaluates to a TestyScript object
        const testyScript = eval(result.code);
        return testyScript;
    } catch (error) {
        throw new Error(`Failed to evaluate TestyScript object: ${error}`);
    }
}

/**
 * Create a ValidationError from DSL code.
 *
 * This is a convenience function that creates a TestyScript object from DSL code
 * and then creates a ValidationError from it.
 *
 * @param dslCode The DSL code to transform
 * @param errorMessage The error message
 * @param context Optional context object
 * @param results Optional results object
 * @returns A ValidationError object
 */
export function createValidationErrorFromDSL(
    dslCode: string,
    errorMessage: string,
    context: Record<string, any> = {},
    results: Record<number, any> = { 1: false }
): any {
    const testyScript = createTestyScriptFromDSL(dslCode, context);

    // Import ValidationError dynamically to avoid circular dependencies
    const { ValidationError } = require('@cmdr-dev/testy-core');

    return new ValidationError(
        errorMessage,
        testyScript,
        context,
        results
    );
}
