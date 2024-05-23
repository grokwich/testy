/**
 * End-to-end tests for the Testy validation system.
 *
 * These tests verify that the Babel plugin correctly transforms
 * context arrow functions in the Testy DSL and that the transformed
 * code can be executed to perform validations.
 */

import { describe, it, expect, vi } from 'vitest';
import { transformSync } from '@babel/core';
import testyPlugin from '../../babel-plugin/src/layer5/index.js';
import { __testy_validate } from '../../runtime/src/index.js';
import * as fs from 'node:fs';
import * as path from 'node:path';
import * as vm from 'node:vm';

describe('Testy End-to-End Tests', () => {
    /**
     * Test transformation and execution using Node.js vm.Script for isolated testing.
     *
     * Why we use vm.Script instead of direct module execution:
     * 1. **Isolation**: We can provide exact mock dependencies without affecting global state
     * 2. **Control**: Complete control over the execution environment and context
     * 3. **Testing Focus**: We test the transformation output without module resolution complexity
     *
     * Script limitations and workarounds:
     * - **No native module support**: vm.Script doesn't understand import/export statements
     *   → Solution: Strip module syntax and provide dependencies via execution context
     * - **No require() resolution**: Can't resolve actual node_modules
     *   → Solution: Mock require() function that returns test doubles
     * - **Manual dependency injection**: All dependencies must be explicitly provided
     *   → Solution: Comprehensive execution context with all needed functions/objects
     *
     * Why CommonJS over ESM for testing:
     * - Simpler string manipulation (no complex import syntax variations)
     * - More straightforward to execute in vm.Script context
     * - Still validates the same core transformation logic
     */
    it('should transform and execute context arrow functions with CommonJS', () => {
        // Load the CommonJS fixture file
        const fixturePath = path.resolve(__dirname, './fixtures/validation-tests-cjs.cjs');
        const code = fs.readFileSync(fixturePath, 'utf8');

        // Transform with Babel (using CommonJS requires, but excluding imports for vm.Script execution)
        const result = transformSync(code, {
            plugins: [[testyPlugin, {
                moduleFormat: 'cjs',
                includeImports: false  // Don't generate require() statements - we'll provide __testy_validate via execution context
            }]],
            parserOpts: {
                plugins: ['jsx'] // No need for typescript plugin since we're using JS
            },
            filename: 'validation-tests-cjs.cjs',
            configFile: false,
            babelrc: false
        });

        // Validate transformation
        expect(result).not.toBeNull();
        const transformedCode = result?.code || '';

        // Log the transformed code for debugging
        console.log('TRANSFORMED CJS CODE:');
        console.log(transformedCode);

        // Create a spy on __testy_validate to track calls
        const validateSpy = vi.fn(__testy_validate);

        /**
         * The transformed code is now ready for vm.Script execution
         *
         * With includeImports: false, the plugin doesn't generate require() statements,
         * so we don't need to strip them manually. We just provide __testy_validate
         * via the execution context.
         */
        const executableCode = transformedCode;

        console.log('EXECUTABLE CJS CODE:');
        console.log(executableCode);

        // Create an execution context with all the necessary functions and objects
        const executionContext: {
            __testy_validate: typeof validateSpy;
            console: typeof console;
            exports: Record<string, any>;
            resolve: (ctx: any, name: string) => any;
            eval: (code: string) => any;
            testData: {
                validUser: { name: string; age: number };
                invalidUser: { name: string; age: number };
            };
            ctx: {
                user: { age: number };
                minAge: number;
            };
            validationResults: {
                simpleValidation: boolean;
                validUserAge: boolean;
                invalidUserAge: boolean;
                contextArrowFunction: boolean;
                mixedContextFunction: boolean;
            };
            // Functions that will be added by the script
            testSimpleValidation?: () => void;
            testValidUserAge?: () => void;
            testInvalidUserAge?: () => void;
            testContextArrowFunction?: () => void;
            testMixedContextFunction?: () => void;
            module: { exports: Record<string, any> };
            require: (module: string) => any;
        } = {
            __testy_validate: validateSpy,
            console: console,
            exports: {},
            module: { exports: {} },
            require: (module: string) => {
                if (module === './testies.js') {
                    return {
                        assert: (condition: any) => ({
                            msg: (message: string) => ({
                                with: (name: string, value: any) => ({})
                            })
                        }),
                        testy: (condition: any) => ({
                            msg: (message: string) => ({
                                with: (name: string, value: any) => ({})
                            })
                        })
                    };
                }
                return {};
            },
            resolve: (ctx: any, name: string) => {
                return ctx[name] || (global as any)[name];
            },
            eval: (code: string) => {
                // This is used by context arrow functions
                if (code === "ctx.user") {
                    return executionContext.ctx.user;
                } else if (code === "ctx.minAge") {
                    return executionContext.ctx.minAge;
                } else if (code === "[TSNonNullExpression]") {
                    // Handle TypeScript non-null assertion
                    return null;
                }
                return eval(code);
            },
            // Test data
            testData: {
                validUser: { name: 'Test User', age: 25 },
                invalidUser: { name: 'Young User', age: 17 }
            },
            // Context for arrow functions
            ctx: {
                user: { age: 25 },
                minAge: 18
            },
            // Track validation results
            validationResults: {
                simpleValidation: false,
                validUserAge: false,
                invalidUserAge: false,
                contextArrowFunction: false,
                mixedContextFunction: false
            }
        };

        // Mock the __testy_validate function to track calls
        validateSpy.mockImplementation((script) => {
            // Track which validation was called based on the script
            if (script?.msg?.template === "This assertion should pass") {
                executionContext.validationResults.simpleValidation = true;
                return true;
            } else if (script?.testy?.code === "testData.validUser.age >= 18") {
                executionContext.validationResults.validUserAge = true;
                return true;
            } else if (script?.testy?.code === "testData.invalidUser.age >= 18") {
                executionContext.validationResults.invalidUserAge = true;
                // This should fail in a real scenario
                return false;
            } else if (script?.testy?.code === "ctx.user.age >= 18") {
                executionContext.validationResults.contextArrowFunction = true;
                return true;
            } else if (script?.testy?.code === "ctx.user.age >= ctx.minAge") {
                executionContext.validationResults.mixedContextFunction = true;
                return true;
            }
            return true;
        });

        // Execute the transformed code and verify validations
        const script = new vm.Script(executableCode);
        script.runInNewContext(executionContext);

        // Call each validation function
        executionContext.testSimpleValidation?.();
        executionContext.testValidUserAge?.();
        executionContext.testInvalidUserAge?.();
        executionContext.testContextArrowFunction?.();
        executionContext.testMixedContextFunction?.();

        // Verify all validations were called with the expected results
        expect(executionContext.validationResults.simpleValidation).toBe(true);
        expect(executionContext.validationResults.validUserAge).toBe(true);
        expect(executionContext.validationResults.invalidUserAge).toBe(true);
        expect(executionContext.validationResults.contextArrowFunction).toBe(true);
        expect(executionContext.validationResults.mixedContextFunction).toBe(true);

        // Verify that __testy_validate is used but no require statements are generated (includeImports: false)
        expect(transformedCode).toContain('__testy_validate');
        expect(transformedCode).not.toContain('require("@cmdr-dev/testy-runtime")');

        // Verify that context arrow functions are correctly transformed in the output code
        expect(transformedCode).toContain('ctx.user.age >= 18');
        expect(transformedCode).toContain('eval("ctx.user")');

        // Verify that context arrow functions in with expressions are correctly transformed
        expect(transformedCode).toContain('code: "ctx.user.age"');

        // Verify that mixed context (arrow and regular) is correctly transformed
        expect(transformedCode).toContain('ctx.user.age >= ctx.minAge');
        expect(transformedCode).toContain('eval("ctx.minAge")');

        // Verify that regular expressions are handled differently
        // Regular expressions use resolve() instead of eval()
        expect(transformedCode).toContain('resolve(ctx, "testData")');
    });
});
