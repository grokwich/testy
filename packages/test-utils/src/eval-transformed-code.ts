/**
 * Unified utility for executing transformed JavaScript code in a controlled environment.
 *
 * This utility provides a consistent way to execute transformed Testy code across
 * different test scenarios, handling module imports, dependency injection, and
 * execution context management.
 */

import * as vm from 'node:vm';
import { __testy_validate } from '@cmdr-dev/testy-runtime';

export interface EvalTransformedCodeOptions {
    /** Additional context variables to make available during execution */
    context?: Record<string, any>;

    /** Mock dependencies for require() calls */
    dependencies?: Record<string, any>;

    /** Whether to automatically strip import/export statements */
    stripModuleSyntax?: boolean;

    /** Custom require function override */
    customRequire?: (moduleName: string) => any;
}

/**
 * Execute transformed JavaScript code in a controlled VM environment.
 *
 * This function handles:
 * - Module syntax stripping (import/export statements)
 * - Dependency injection via execution context
 * - Mock require() function for testing
 * - Isolated execution environment
 *
 * @param transformedCode The JavaScript code to execute
 * @param options Configuration options for execution
 * @returns The execution context after running the code
 */
export function evalTransformedJSCode(
    transformedCode: string,
    options: EvalTransformedCodeOptions = {}
): any {
    const {
        context = {},
        dependencies = {},
        stripModuleSyntax = true,
        customRequire
    } = options;

    // Prepare the code for execution
    let executableCode = transformedCode;

    if (stripModuleSyntax) {
        // Remove import statements (both named and default imports)
        executableCode = executableCode.replace(/^import\s+.*?from\s+['"][^'"]*['"];?\s*$/gm, '');
        executableCode = executableCode.replace(/^import\s+['"][^'"]*['"];?\s*$/gm, '');

        // Remove export statements
        executableCode = executableCode.replace(/^export\s+.*$/gm, '');
        executableCode = executableCode.replace(/^export\s*\{[^}]*\}\s*;?\s*$/gm, '');
    }

    // Create default require function
    const defaultRequire = (moduleName: string) => {
        // Handle Testy runtime
        if (moduleName === '@cmdr-dev/testy-runtime') {
            return { __testy_validate };
        }

        // Handle Testy main package
        if (moduleName === '@cmdr-dev/testy') {
            return {
                testy: () => ({ msg: () => ({ with: () => ({}) }) }),
                assert: () => ({ msg: () => ({ with: () => ({}) }) }),
                createTesty: () => () => ({ msg: () => ({ with: () => ({}) }) })
            };
        }

        // Handle custom dependencies
        if (dependencies[moduleName]) {
            return dependencies[moduleName];
        }

        // Handle relative imports (common in tests)
        if (moduleName.startsWith('./') || moduleName.startsWith('../')) {
            return dependencies[moduleName] || {};
        }

        // Default empty object for unknown modules
        return {};
    };

    // Create comprehensive execution context
    const executionContext = {
        // Core Testy functionality
        __testy_validate,

        // Standard globals
        console,

        // Module system mocks
        require: customRequire || defaultRequire,
        exports: {},
        module: { exports: {} },

        // Utility functions that might be needed by generated code
        resolve: (ctx: any, name: string) => {
            return ctx?.[name] || (global as any)[name];
        },

        // User-provided context
        ...context
    };

    try {
        // Execute the code in the controlled environment
        const script = new vm.Script(executableCode);
        script.runInNewContext(executionContext);

        return executionContext;
    } catch (error) {
        // Don't wrap ValidationError - let it pass through directly
        if (error && typeof error === 'object' && error.constructor && error.constructor.name === 'ValidationError') {
            throw error;
        }

        // Enhance other errors with context information
        const enhancedError = new Error(
            `Failed to execute transformed code: ${error instanceof Error ? error.message : String(error)}`
        );
        (enhancedError as any).originalError = error;
        (enhancedError as any).transformedCode = executableCode;
        throw enhancedError;
    }
}

/**
 * Execute transformed code and expect it to succeed without throwing.
 *
 * @param transformedCode The JavaScript code to execute
 * @param options Configuration options for execution
 * @returns The execution context after running the code
 */
export function expectTransformedCodeToSucceed(
    transformedCode: string,
    options: EvalTransformedCodeOptions = {}
): any {
    return evalTransformedJSCode(transformedCode, options);
}

/**
 * Execute transformed code and expect it to throw a specific error type.
 *
 * @param transformedCode The JavaScript code to execute
 * @param expectedErrorType The expected error constructor
 * @param options Configuration options for execution
 * @returns The thrown error
 */
export function expectTransformedCodeToThrow<T extends Error>(
    transformedCode: string,
    expectedErrorType: new (...args: any[]) => T,
    options: EvalTransformedCodeOptions = {}
): T {
    try {
        evalTransformedJSCode(transformedCode, options);
        throw new Error(`Expected code to throw ${expectedErrorType.name}, but it succeeded`);
    } catch (error) {
        if (error instanceof expectedErrorType) {
            return error;
        }
        throw error;
    }
}
