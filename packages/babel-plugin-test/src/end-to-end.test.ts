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
    it('should transform and execute context arrow functions with ES modules', () => {
        // Load the fixture file
        const fixturePath = path.resolve(__dirname, './fixtures/validation-tests.js');
        const code = fs.readFileSync(fixturePath, 'utf8');

        // Transform with Babel (using default ESM imports)
        const result = transformSync(code, {
            plugins: [[testyPlugin, { moduleFormat: 'esm' }]],
            parserOpts: {
                plugins: ['jsx'] // No need for typescript plugin since we're using JS
            },
            filename: 'validation-tests.js',
            configFile: false,
            babelrc: false
        });

        // Validate transformation
        expect(result).not.toBeNull();
        const transformedCode = result?.code || '';

        // Log the transformed code for debugging
        console.log('TRANSFORMED CODE:');
        console.log(transformedCode);

        // Create a spy on __testy_validate to track calls
        const validateSpy = vi.fn(__testy_validate);


        // Prepare the transformed code for execution
        // First, prepare the code by removing imports and exports
        const executableCode = transformedCode
            .replace(/import\s+.*?from\s+['"].*?['"]\s*;?/g, '')
            .replace(/import\s+{.*?}\s+from\s+['"].*?['"]\s*;?/g, '')
            .replace(/export\s+function/g, 'function');

        console.log('EXECUTABLE CODE:');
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
        } = {
            __testy_validate: validateSpy,
            console: console,
            exports: {},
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

        // Verify that ES module import was used
        expect(transformedCode).toContain('import { __testy_validate } from');

        // Verify that context arrow functions are correctly transformed in the output code
        expect(transformedCode).toContain('ctx.user.age >= 18');
        expect(transformedCode).toContain('eval("ctx.user")');

        // 3. Verify that context arrow functions in with expressions are correctly transformed
        expect(transformedCode).toContain('code: "ctx.user.age"');

        // 4. Verify that mixed context (arrow and regular) is correctly transformed
        expect(transformedCode).toContain('ctx.user.age >= ctx.minAge');
        expect(transformedCode).toContain('eval("ctx.minAge")');

        // 5. Verify that regular expressions are handled differently
        // Regular expressions use resolve() instead of eval()
        expect(transformedCode).toContain('resolve(ctx, "testData")');
    });

    it('should transform and execute context arrow functions with CommonJS', () => {
        // Load the CommonJS fixture file
        const fixturePath = path.resolve(__dirname, './fixtures/validation-tests-cjs.js');
        const code = fs.readFileSync(fixturePath, 'utf8');

        // Transform with Babel (using CommonJS requires)
        const result = transformSync(code, {
            plugins: [[testyPlugin, { moduleFormat: 'cjs' }]],
            parserOpts: {
                plugins: ['jsx'] // No need for typescript plugin since we're using JS
            },
            filename: 'validation-tests-cjs.js',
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

        // Prepare the transformed code for execution
        // First, prepare the code by removing imports and exports
        const executableCode = transformedCode
            .replace(/const\s*{\s*__testy_validate\s*}\s*=\s*require\([^)]+\);/g, '')
            .replace(/module\.exports\s*=\s*{[^}]+};/g, '');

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

        // Verify that CommonJS require was used
        expect(transformedCode).toContain('__testy_validate');
        expect(transformedCode).toContain('require("@cmdr-dev/testy-runtime")');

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
