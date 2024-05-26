/**
 * GraphFormatter Tests
 *
 * Comprehensive tests for the graph-style error formatting functionality,
 * validating tree visualization and context reporting.
 */

import { describe, it, expect, beforeAll, beforeEach } from 'vitest';
import { ValidationError } from '@cmdr-dev/testy-core';
import type { TestyScript } from '@cmdr-dev/testy-core';
import { overrideTestyConfig, resetConfig } from '@cmdr-dev/testy-shared';
import { stripAnsi, hasAnsiColors, extractAnsiCodes } from '@cmdr-dev/testy-test-utils';
import { utils } from '@cmdr-dev/testy-babel-plugin';
const { createValidationErrorFromDSL } = utils;
import { GraphFormatter } from '../layer6/graph-formatter.js';

describe('GraphFormatter', () => {
    // Helper function to create mock TestyScript
    const createMockTarget = (code: string): TestyScript => ({
        testy: {
            code,
            loc: [1, 10] as [number, number],
            nodes: {
                1: [null, null, () => false]
            }
        },
        with: [],
        msg: {
            template: "Validation failed",
            loc: [2, 1] as [number, number]
        }
    });

    describe('Basic error formatting (no colors)', () => {
        beforeAll(() => {
            overrideTestyConfig({ format: { colors: false } });
        });

        it('should format simple validation error with message', () => {
            const error = createValidationErrorFromDSL(
                'testy(x > 5).msg("Value must be greater than 5")',
                'Test validation failed',
                {},
                { 1: false }
            );

            const result = GraphFormatter.format(error);

            expect(result).toContain('FAILED: Test validation failed');
            expect(result).toContain('testy(x > 5)');
            expect(result).toContain('❌');
        });

        it('should handle error without validation target', () => {
            const target = createMockTarget('');
            const error = new ValidationError(
                'Generic error',
                target,
                {},
                {}
            );

            const result = GraphFormatter.format(error);

            expect(result).toContain('FAILED: Generic error');
        });

        it('should format minimal error with no context or results', () => {
            const target = createMockTarget('true');
            const error = new ValidationError(
                'Simple error',
                target,
                {},
                {}
            );

            const result = GraphFormatter.format(error);

            expect(result).toContain('FAILED: Simple error');
            expect(result).toContain('testy(true)');
        });
    });

    describe('Expression tree formatting (no colors)', () => {
        beforeAll(() => {
            overrideTestyConfig({ format: { colors: false } });
        });

        it('should format single node result', () => {
            const target = createMockTarget('x > 5');
            const results = { 1: false };
            const error = new ValidationError(
                'Validation failed',
                target,
                {},
                results
            );

            const result = GraphFormatter.format(error);

            expect(result).toContain('testy(x > 5)');
            expect(result).toContain('❌');
        });

        it('should format complex expression with nested nodes', () => {
            const target: TestyScript = {
                testy: {
                    code: "user.age >= 18",
                    loc: [1, 1],
                    nodes: {
                        1: [null, null, () => false],
                        2: [1, [0, 8], () => 16],
                        3: [1, [12, 2], () => 18],
                        4: [2, [0, 4], () => ({ age: 16 })]
                    }
                },
                with: [],
                msg: {
                    template: "User must be at least 18 years old",
                    loc: [2, 1]
                }
            };

            const results = {
                1: false,
                2: 16,
                3: 18,
                4: { age: 16 }
            };

            const error = new ValidationError(
                'Age validation failed',
                target,
                {},
                results
            );

            const result = GraphFormatter.format(error);

            expect(result).toContain('testy(user.age >= 18)');
            expect(result).toContain('❌');
            expect(result).toContain('└─');
        });

        it('should handle different data types correctly', () => {
            const target = createMockTarget('complex expression');
            const results = {
                1: 'hello world',
                2: 42,
                3: true,
                4: null,
                5: undefined,
                6: { name: 'test' },
                7: [1, 2, 3]
            };
            const error = new ValidationError(
                'Complex data types',
                target,
                {},
                results
            );

            const result = GraphFormatter.format(error);

            expect(result).toContain('FAILED: Complex data types');
            expect(result).toContain('testy(complex expression)');
        });
    });

    describe('Context values formatting (no colors)', () => {
        beforeAll(() => {
            overrideTestyConfig({ format: { colors: false } });
        });

        it('should format simple context variables', () => {
            const target = createMockTarget('age >= minAge');
            const context = {
                age: 16,
                minAge: 18
            };
            const error = new ValidationError(
                'Age check failed',
                target,
                context,
                { 1: false }
            );

            const result = GraphFormatter.format(error);

            expect(result).toContain('with("age", expression):');
            expect(result).toContain('age = 16');
            expect(result).toContain('with("minAge", expression):');
            expect(result).toContain('minAge = 18');
        });

        it('should format complex context values', () => {
            const target = createMockTarget('validation');
            const context = {
                user: { name: 'Alice', age: 25 },
                scores: [85, 92, 78],
                config: { enabled: true },
                message: 'Welcome to the system'
            };
            const error = new ValidationError(
                'Complex context test',
                target,
                context,
                { 1: false }
            );

            const result = GraphFormatter.format(error);

            expect(result).toContain('with("user", expression):');
            expect(result).toContain('with("scores", Array()):');
            expect(result).toContain('with("config", expression):');
            expect(result).toContain('with("message", expression):');
        });

        it('should handle empty context', () => {
            const target = createMockTarget('true');
            const error = new ValidationError(
                'No context',
                target,
                {},
                { 1: true }
            );

            const result = GraphFormatter.format(error);

            expect(result).toContain('testy(true)');
            expect(result).not.toContain('with(');
        });

        it('should trigger DUMP section for large objects', () => {
            const target = createMockTarget('user.permissions.includes("admin")');
            const largeUser = {
                id: "123",
                name: "Alice",
                age: 16,
                permissions: ["read", "write", "delete_own", "create_draft"],
                metadata: {
                    lastLogin: "2024-01-15T10:30:00Z",
                    department: "Engineering",
                    settings: { theme: "dark", notifications: true }
                }
            };
            const context = { user: largeUser };
            const error = new ValidationError(
                'Permission check failed',
                target,
                context,
                { 1: false }
            );

            const result = GraphFormatter.format(error);

            expect(result).toContain('DUMP:');
            expect(result).toContain('user = {');
        });
    });

    describe('Template variable highlighting (no colors)', () => {
        beforeAll(() => {
            overrideTestyConfig({ format: { colors: false } });
        });

        it('should format resolved variables correctly', () => {
            const target: TestyScript = {
                testy: {
                    code: "age >= minAge",
                    loc: [1, 1],
                    nodes: {
                        1: [null, null, () => false]
                    }
                },
                with: [],
                msg: {
                    template: "User must be #{role} and at least #{minAge} years old (currently #{age})",
                    loc: [2, 1]
                }
            };

            const context = { age: 16, minAge: 18, role: "user" };
            const error = new ValidationError(
                'User must be user and at least 18 years old (currently 16)',
                target,
                context,
                { 1: false }
            );

            const result = GraphFormatter.format(error);

            // Verify the resolved variables are shown in the error message
            expect(result).toContain('FAILED: User must be user and at least 18 years old (currently 16)');
            expect(result).toContain('testy(age >= minAge)');
            expect(result).toContain('❌');
        });
    });

    describe('Color functionality tests', () => {
        beforeEach(() => {
            // Reset config state between tests for proper isolation
            resetConfig();
        });

        it('should apply colors when colors are enabled', () => {
            overrideTestyConfig({ format: { colors: true } });

            const target = createMockTarget('x > 5');
            const error = new ValidationError(
                'Test validation failed',
                target,
                {},
                { 1: false }
            );

            const result = GraphFormatter.format(error);

            expect(hasAnsiColors(result)).toBe(true);

            // Strip colors for content verification
            const plainResult = stripAnsi(result);
            expect(plainResult).toContain('FAILED: Test validation failed');
            expect(plainResult).toContain('testy(x > 5)');
        });

        it('should not apply colors when colors are disabled', () => {
            overrideTestyConfig({ format: { colors: false } });

            const target = createMockTarget('x > 5');
            const error = new ValidationError(
                'Test validation failed',
                target,
                {},
                { 1: false }
            );

            const result = GraphFormatter.format(error);

            expect(hasAnsiColors(result)).toBe(false);
            expect(result).toContain('FAILED: Test validation failed');
        });

        it('should highlight message text with correct specific colors', () => {
            overrideTestyConfig({ format: { colors: true } });

            // Create a comprehensive test case with various message elements
            const target: TestyScript = {
                testy: {
                    code: "user.age >= minAge",
                    loc: [1, 1],
                    nodes: {
                        1: [null, null, () => false],
                        2: [1, [0, 8], () => 16],
                        3: [1, [12, 6], () => 18],
                        4: [2, [0, 4], () => ({ age: 16 })]
                    }
                },
                with: [
                    {
                        name: "age",
                        code: "user.age",
                        loc: [2, 1],
                        nodes: {
                            5: [null, null, () => 16]
                        }
                    },
                    {
                        name: "minAge",
                        code: "18",
                        loc: [3, 1],
                        nodes: {
                            6: [null, null, () => 18]
                        }
                    }
                ],
                msg: {
                    template: "User must be #{role} and at least #{minAge} years old (currently #{age})",
                    loc: [4, 1]
                }
            };

            const context = { user: { age: 16 }, role: "admin", age: 16, minAge: 18 };

            // Pass the template message instead of resolved message so GraphFormatter can highlight variables
            const error = new ValidationError(
                'User must be #{role} and at least #{minAge} years old (currently #{age})',
                target,
                context,
                { 1: false, 2: 16, 3: 18, 4: { age: 16 }, 5: 16, 6: 18 }
            );

            const result = GraphFormatter.format(error);

            // Log the formatted result for inspection
            console.log('\n🔍 GraphFormatter Output with Template Variables:');
            console.log('─'.repeat(60));
            console.log(result);
            console.log('─'.repeat(60));

            // Verify colors are present
            expect(hasAnsiColors(result)).toBe(true);

            // Extract ANSI codes to verify specific colors are used
            const ansiCodes = extractAnsiCodes(result);
            expect(ansiCodes.length).toBeGreaterThan(0);

            // Test specific color patterns by checking the output contains expected ANSI sequences
            // Red color for "FAILED:" prefix (should be \u001b[31m)
            expect(result).toMatch(/\u001b\[31mFAILED:/);

            // Blue color for function name "testy" (should be \u001b[34m)
            expect(result).toMatch(/\u001b\[34mtesty/);

            // Yellow color for values (should be \u001b[33m)
            expect(result).toMatch(/\u001b\[33m.*16/);
            expect(result).toMatch(/\u001b\[33m.*18/);
            expect(result).toMatch(/\u001b\[33m.*admin/);

            // Gray color for tree connectors (should be \u001b[90m)
            expect(result).toMatch(/\u001b\[90m.*└─/);

            // Red color for failure indicators (should be \u001b[31m)
            expect(result).toMatch(/\u001b\[31m.*❌/);

            // Verify content is still correct when colors are stripped
            const plainResult = stripAnsi(result);
            expect(plainResult).toContain('FAILED: User must be admin and at least 18 years old (currently 16)');
            expect(plainResult).toContain('testy(user.age >= minAge)');
            expect(plainResult).toContain('└─ user.age = 16');
            expect(plainResult).toContain('└─ minAge = 18');
            expect(plainResult).toContain('with("age", expression):');
            expect(plainResult).toContain('with("minAge", expression):');
            expect(plainResult).toContain('❌');

            // Verify template variable highlighting
            // Variables should be highlighted in yellow within the error message
            expect(result).toMatch(/\u001b\[33madmin\u001b\[39m/); // admin highlighted in yellow
            expect(result).toMatch(/\u001b\[33m18\u001b\[39m/); // 18 highlighted in yellow
            expect(result).toMatch(/\u001b\[33m16\u001b\[39m/); // 16 highlighted in yellow
        });

        it('should maintain color consistency across different message types', () => {
            overrideTestyConfig({ format: { colors: true } });

            // Test that different error scenarios use consistent coloring
            const scenarios = [
                {
                    name: 'simple expression',
                    target: createMockTarget('x > 10'),
                    context: { x: 5 },
                    results: { 1: false }
                },
                {
                    name: 'complex expression with context',
                    target: createMockTarget('user.permissions.includes("admin")'),
                    context: { user: { permissions: ["read", "write"] } },
                    results: { 1: false }
                }
            ];

            scenarios.forEach(scenario => {
                const error = new ValidationError(
                    `${scenario.name} validation failed`,
                    scenario.target,
                    scenario.context,
                    scenario.results
                );

                const result = GraphFormatter.format(error);

                // Each scenario should have consistent color patterns
                expect(result).toMatch(/\u001b\[31mFAILED:/); // Red FAILED prefix
                expect(result).toMatch(/\u001b\[34mtesty/); // Blue function name
                expect(hasAnsiColors(result)).toBe(true);

                // Should contain color reset codes to prevent bleeding
                expect(result).toMatch(/\u001b\[39m/); // Reset foreground color
            });
        });
    });

    describe('Edge cases (no colors)', () => {
        beforeEach(() => {
            // Reset config state and disable colors for proper isolation
            resetConfig();
            overrideTestyConfig({ format: { colors: false } });
        });

        it('should handle ValidationError with minimal data', () => {
            const target = createMockTarget('minimal');
            const error = new ValidationError(
                'Minimal error',
                target,
                {},
                {}
            );

            const result = GraphFormatter.format(error);
            const plainResult = stripAnsi(result);

            expect(plainResult).toContain('FAILED: Minimal error');
        });

        it('should handle missing source locations gracefully', () => {
            const target: TestyScript = {
                testy: {
                    code: "test expression",
                    loc: [1, 1],
                    nodes: {
                        1: [null, null, () => false],
                        2: [1, null, () => 'no location'] // null location
                    }
                },
                with: [],
                msg: {
                    template: "Test failed",
                    loc: [2, 1]
                }
            };

            const results = { 1: false, 2: 'no location' };
            const error = new ValidationError(
                'Location test',
                target,
                {},
                results
            );

            const result = GraphFormatter.format(error);
            const plainResult = stripAnsi(result);

            expect(plainResult).toContain('FAILED: Location test');
            expect(plainResult).toContain('node_2'); // Fallback for missing location
        });

        it('should maintain consistent structure', () => {
            const target = createMockTarget('consistency test');
            const results = { 1: false };
            const context = { var: 'value' };

            const error = new ValidationError(
                'Format consistency test',
                target,
                context,
                results
            );

            const result = GraphFormatter.format(error);
            const plainResult = stripAnsi(result);
            const lines = plainResult.split('\n');

            // Check for FAILED prefix
            expect(lines[0]).toMatch(/^FAILED:/);

            // Check for stack trace
            expect(lines[1]).toMatch(/^at /);

            // Check for empty line after stack
            expect(lines[2]).toBe('');

            // Check for testy() call
            expect(lines[3]).toMatch(/^testy\(/);
        });
    });
});
