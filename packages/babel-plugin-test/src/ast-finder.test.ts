/**
 * Tests for the ast-finder module.
 */

import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { parseCode, createNodePathAdapter } from '../../babel-plugin/src/utils/babel-helpers.js';
import { isTestyCall, resetBindingCache, initConfig } from '../../babel-plugin/src/layer2/ast-finder.js';
import * as t from '@babel/types';
import * as fs from 'node:fs';
import * as path from 'node:path';

// Mock fs and path modules
vi.mock('node:fs');
vi.mock('node:path');

describe('ast-finder', () => {
    // Reset mocks and binding cache before each test
    beforeEach(() => {
        vi.resetAllMocks();
        resetBindingCache();

        // Mock fs.existsSync to return false (no config file)
        vi.mocked(fs.existsSync).mockReturnValue(false);

        // Mock path.parse to return a root
        vi.mocked(path.parse).mockReturnValue({ root: '/root' } as any);

        // Mock process.cwd
        vi.spyOn(process, 'cwd').mockReturnValue('/test');
    });

    afterEach(() => {
        vi.restoreAllMocks();
    });

    describe('isTestyCall', () => {
        it('should identify official package factory calls', () => {
            // Create a test program with an official factory pattern
            const code = `
                import { createTesty } from '@cmdr-dev/testy';

                const assert = createTesty();

                function test() {
                    assert(x > 5);
                }
            `;

            const ast = parseCode(code);

            // Find the assert() call
            let assertCall: t.CallExpression | undefined;
            ast.program.body.forEach((node: t.Node) => {
                if (node.type === 'FunctionDeclaration' && t.isFunctionDeclaration(node)) {
                    node.body.body.forEach((stmt: t.Statement) => {
                        if (t.isExpressionStatement(stmt) &&
                            t.isCallExpression(stmt.expression)) {
                            assertCall = stmt.expression;
                        }
                    });
                }
            });

            // Ensure we found the call
            expect(assertCall).toBeDefined();

            // Create a NodePath adapter for the assert() call
            const path = createNodePathAdapter(assertCall as t.CallExpression);

            // Initialize config
            initConfig();

            // Test if it's identified as a Testy call
            expect(isTestyCall(path)).toBe(true);
        });

        it('should identify client factory calls', () => {
            // Create a test program with a client factory pattern
            const code = `
                import { getTesty } from './utils/testy';

                const verify = getTesty();

                function test() {
                    verify(x > 5);
                }
            `;

            const ast = parseCode(code);

            // Find the verify() call
            let verifyCall: t.CallExpression | undefined;
            ast.program.body.forEach((node: t.Node) => {
                if (node.type === 'FunctionDeclaration' && t.isFunctionDeclaration(node)) {
                    node.body.body.forEach((stmt: t.Statement) => {
                        if (t.isExpressionStatement(stmt) &&
                            t.isCallExpression(stmt.expression)) {
                            verifyCall = stmt.expression;
                        }
                    });
                }
            });

            // Ensure we found the call
            expect(verifyCall).toBeDefined();

            // Create a NodePath adapter for the verify() call
            const path = createNodePathAdapter(verifyCall as t.CallExpression);

            // Initialize config
            initConfig();

            // Test if it's identified as a Testy call
            expect(isTestyCall(path)).toBe(true);
        });

        it('should identify direct imports', () => {
            // Create a test program with a direct import pattern
            const code = `
                import { validate } from './my-testies';

                function test() {
                    validate(x > 5);
                }
            `;

            const ast = parseCode(code);

            // Find the validate() call
            let validateCall: t.CallExpression | undefined;
            ast.program.body.forEach((node: t.Node) => {
                if (node.type === 'FunctionDeclaration' && t.isFunctionDeclaration(node)) {
                    node.body.body.forEach((stmt: t.Statement) => {
                        if (t.isExpressionStatement(stmt) &&
                            t.isCallExpression(stmt.expression)) {
                            validateCall = stmt.expression;
                        }
                    });
                }
            });

            // Ensure we found the call
            expect(validateCall).toBeDefined();

            // Create a NodePath adapter for the validate() call
            const path = createNodePathAdapter(validateCall as t.CallExpression);

            // Initialize config
            initConfig();

            // Test if it's identified as a Testy call
            expect(isTestyCall(path)).toBe(true);
        });

        it('should not identify unrelated function calls', () => {
            // Create a test program with an unrelated function call
            const code = `
                function test() {
                    console.log(x > 5);
                }
            `;

            const ast = parseCode(code);

            // Find the console.log() call
            let logCall: t.CallExpression | undefined;
            ast.program.body.forEach((node: t.Node) => {
                if (node.type === 'FunctionDeclaration' && t.isFunctionDeclaration(node)) {
                    node.body.body.forEach((stmt: t.Statement) => {
                        if (t.isExpressionStatement(stmt) &&
                            t.isCallExpression(stmt.expression)) {
                            logCall = stmt.expression;
                        }
                    });
                }
            });

            // Ensure we found the call
            expect(logCall).toBeDefined();

            // Create a NodePath adapter for the console.log() call
            const path = createNodePathAdapter(logCall as t.CallExpression);

            // Initialize config
            initConfig();

            // Test if it's identified as a Testy call (should not be)
            expect(isTestyCall(path)).toBe(false);
        });

        it('should respect custom configuration', () => {
            // Mock fs.existsSync to return true for config file
            vi.mocked(fs.existsSync).mockImplementation((p) => {
                return p === '/test/.testyrc.json';
            });

            // Mock fs.readFileSync to return custom config
            vi.mocked(fs.readFileSync).mockImplementation((p, encoding) => {
                if (p === '/test/.testyrc.json') {
                    return JSON.stringify({
                        clientFactories: {
                            modulePatterns: ['/custom'],
                            functionNames: ['createValidator']
                        },
                        directImports: {
                            modulePatterns: ['validators']
                        }
                    });
                }
                return '';
            });

            // Create a test program with a custom factory pattern
            const code = `
                import { createValidator } from './utils/custom';

                const check = createValidator();

                function test() {
                    check(x > 5);
                }
            `;

            const ast = parseCode(code);

            // Find the check() call
            let checkCall: t.CallExpression | undefined;
            ast.program.body.forEach((node: t.Node) => {
                if (node.type === 'FunctionDeclaration' && t.isFunctionDeclaration(node)) {
                    node.body.body.forEach((stmt: t.Statement) => {
                        if (t.isExpressionStatement(stmt) &&
                            t.isCallExpression(stmt.expression)) {
                            checkCall = stmt.expression;
                        }
                    });
                }
            });

            // Ensure we found the call
            expect(checkCall).toBeDefined();

            // Create a NodePath adapter for the check() call
            const path = createNodePathAdapter(checkCall as t.CallExpression);

            // Initialize config
            initConfig();

            // Test if it's identified as a Testy call
            expect(isTestyCall(path)).toBe(true);
        });
    });
});
