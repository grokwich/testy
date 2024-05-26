/**
 * DefaultFormatter Tests
 *
 * Comprehensive tests for the default step-by-step error formatting functionality,
 * validating sequential representation and context reporting.
 */

import { describe, it, expect, beforeAll, beforeEach } from 'vitest';
import { ValidationError } from '@cmdr-dev/testy-core';
import type { TestyScript } from '@cmdr-dev/testy-core';
import { overrideTestyConfig, resetConfig } from '@cmdr-dev/testy-shared';
import { stripAnsi, hasAnsiColors, extractAnsiCodes } from '@cmdr-dev/testy-test-utils';
import { utils } from '@cmdr-dev/testy-babel-plugin';
const { createTestyScriptFromDSL, createValidationErrorFromDSL } = utils;
import { DefaultFormatter } from '../layer6/default-formatter.js';

describe('DefaultFormatter', () => {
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

            const result = DefaultFormatter.format(error);

            expect(result).toContain('FAILED: Test validation failed');
            expect(result).toContain('testy(x > 5):');
            expect(result).toContain('✗');
        });

        it('should handle error without validation target', () => {
            const target = createMockTarget('');
            const error = new ValidationError(
                'Generic error',
                target,
                {},
                {}
            );

            const result = DefaultFormatter.format(error);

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

            const result = DefaultFormatter.format(error);

            expect(result).toContain('FAILED: Simple error');
            expect(result).toContain('testy(true):');
        });
    });

    describe('Expression step formatting (no colors)', () => {
        beforeAll(() => {
            overrideTestyConfig({ format: { colors: false } });
        });

        it('should format single node result', () => {
            const error = createValidationErrorFromDSL(
                'testy(x > 5)',
                'Validation failed',
                {},
                { 1: false }
            );

            const result = DefaultFormatter.format(error);

            expect(result).toContain('testy(x > 5):');
            expect(result).toContain('✗');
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

            const result = DefaultFormatter.format(error);

            expect(result).toContain('testy(user.age >= 18):');
            expect(result).toContain('1. user.age →');
            expect(result).toContain('2. 18 →');
            expect(result).toContain('3. user →');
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

            const result = DefaultFormatter.format(error);

            expect(result).toContain('FAILED: Complex data types');
            expect(result).toContain('testy(complex expression):');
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

            const result = DefaultFormatter.format(error);

            expect(result).toContain('with("age", age):');
            expect(result).toContain('with("minAge", minAge):');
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

            const result = DefaultFormatter.format(error);

            expect(result).toContain('with("user", user):');
            expect(result).toContain('with("scores", scores):');
            expect(result).toContain('with("config", config):');
            expect(result).toContain('with("message", message):');
        });

        it('should handle empty context', () => {
            const target = createMockTarget('true');
            const error = new ValidationError(
                'No context',
                target,
                {},
                { 1: true }
            );

            const result = DefaultFormatter.format(error);

            expect(result).toContain('testy(true):');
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

            const result = DefaultFormatter.format(error);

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

            const result = DefaultFormatter.format(error);

            // Verify the resolved variables are shown in the error message
            expect(result).toContain('FAILED: User must be user and at least 18 years old (currently 16)');
            expect(result).toContain('testy(age >= minAge):');
            expect(result).toContain('✗');
        });
    });

    describe('No color functionality tests', () => {
        beforeEach(() => {
            // Reset config state between tests for proper isolation
            resetConfig();
        });

        it('should never apply colors regardless of configuration', () => {
            // Test with colors enabled
            overrideTestyConfig({ format: { colors: true } });

            const target = createMockTarget('x > 5');
            const error = new ValidationError(
                'Test validation failed',
                target,
                {},
                { 1: false }
            );

            const result = DefaultFormatter.format(error);

            // Verify no colors are present even when enabled in config
            expect(hasAnsiColors(result)).toBe(false);
            expect(result).toContain('FAILED: Test validation failed');
            expect(result).toContain('testy(x > 5):');
        });

        it('should format template variables without colors', () => {
            // Even with colors enabled in config
            overrideTestyConfig({ format: { colors: true } });

            // Create a comprehensive test case with template variables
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

            // Pass the template message
            const error = new ValidationError(
                'User must be #{role} and at least #{minAge} years old (currently #{age})',
                target,
                context,
                { 1: false, 2: 16, 3: 18, 4: { age: 16 }, 5: 16, 6: 18 }
            );

            const result = DefaultFormatter.format(error);

            // Log the formatted result for inspection
            console.log('\n🔍 DefaultFormatter Output with Template Variables (No Colors):');
            console.log('─'.repeat(60));
            console.log(result);
            console.log('─'.repeat(60));

            // Verify no colors are present
            expect(hasAnsiColors(result)).toBe(false);

            // Verify content is correct
            expect(result).toContain('FAILED: User must be admin and at least 18 years old (currently 16)');
            expect(result).toContain('testy(user.age >= minAge):');
            expect(result).toContain('1. user.age → 16');
            expect(result).toContain('2. minAge → 18');
            expect(result).toContain('with("age", user.age):');
            expect(result).toContain('with("minAge", 18):');
            expect(result).toContain('✗');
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

            const result = DefaultFormatter.format(error);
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

            const result = DefaultFormatter.format(error);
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

            const result = DefaultFormatter.format(error);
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

    describe('Real DSL transformation tests', () => {
        beforeEach(() => {
            resetConfig();
            overrideTestyConfig({ format: { colors: false } });
        });

        it('should format validation error from real DSL transformation', () => {
            // Create a TestyScript from DSL code
            const dslCode = `
                testy(user.age >= minAge)
                    .msg("User #{userName} (age #{userAge}) must be at least #{minAge}")
                    .with("minAge", CONFIG.MIN_USER_AGE)
                    .with("userAge", user.age)
                    .with("userName", user.name)
            `;

            // Context values
            const context = {
                user: {
                    name: "Alice",
                    age: 16,
                    id: "123",
                    status: "pending"
                },
                CONFIG: {
                    MIN_USER_AGE: 18,
                    MAX_USER_AGE: 65
                },
                minAge: 18,
                userAge: 16,
                userName: "Alice"
            };

            // Create TestyScript from DSL
            const testyScript = createTestyScriptFromDSL(dslCode);

            // Create a ValidationError with the TestyScript and context
            const error = new ValidationError(
                'User Alice (age 16) must be at least 18',
                testyScript,
                context,
                {
                    1: false,                                // Root expression result (user.age >= minAge)
                    2: 16,                                   // user.age
                    3: 18,                                   // minAge
                    4: { name: "Alice", age: 16, id: "123", status: "pending" }, // user
                    5: 18,                                   // CONFIG.MIN_USER_AGE
                    6: { MIN_USER_AGE: 18, MAX_USER_AGE: 65 } // CONFIG
                }
            );

            const result = DefaultFormatter.format(error);

            // Log the formatted result for inspection
            console.log('\n🔍 DefaultFormatter Output with Real DSL Transformation:');
            console.log('─'.repeat(60));
            console.log(result);
            console.log('─'.repeat(60));

            // Verify the DefaultFormatter's step-by-step structure
            expect(result).toContain('FAILED: User Alice (age 16) must be at least 18');
            expect(result).toContain('testy(user.age >= minAge):');
            expect(result).toContain('user.age → 16');
            expect(result).toContain('minAge → 18');
            expect(result).toContain('with("minAge", CONFIG.MIN_USER_AGE):');
            expect(result).toContain('with("userAge", user.age):');
            expect(result).toContain('with("userName", user.name):');
        });

        it('should format complex boolean logic with real DSL transformation', () => {
            // Create a TestyScript from DSL code with complex boolean logic
            const dslCode = `
                testy(user.age >= minAge && user.status === "active")
                    .msg("User #{userName} must be at least #{minAge} and have active status (current: #{status})")
                    .with("minAge", CONFIG.MIN_USER_AGE)
                    .with("userName", user.name)
                    .with("status", user.status)
            `;

            // Context values
            const context = {
                user: {
                    name: "Bob",
                    age: 20,
                    status: "pending"
                },
                CONFIG: {
                    MIN_USER_AGE: 18
                },
                minAge: 18,
                userName: "Bob",
                status: "pending"
            };

            // Create TestyScript from DSL
            const testyScript = createTestyScriptFromDSL(dslCode);

            // Create a ValidationError with the TestyScript and context
            const error = new ValidationError(
                'User Bob must be at least 18 and have active status (current: pending)',
                testyScript,
                context,
                {
                    1: false,                // Root expression result (user.age >= minAge && user.status === "active")
                    2: true,                 // user.age >= minAge
                    3: 20,                   // user.age
                    4: 18,                   // minAge
                    5: false,                // user.status === "active"
                    6: "pending",            // user.status
                    7: "active",             // "active" literal
                    8: { name: "Bob", age: 20, status: "pending" }, // user
                    9: 18,                   // CONFIG.MIN_USER_AGE
                    10: { MIN_USER_AGE: 18 } // CONFIG
                }
            );

            const result = DefaultFormatter.format(error);

            // Verify the DefaultFormatter's step-by-step structure
            expect(result).toContain('FAILED: User Bob must be at least 18 and have active status (current: pending)');
            expect(result).toContain('testy(user.age >= minAge && user.status === "active"):');
            expect(result).toContain('user.age → 20');
            expect(result).toContain('minAge → 18');
            expect(result).toContain('user.status → "pending"');
            expect(result).toContain('with("minAge", CONFIG.MIN_USER_AGE):');
            expect(result).toContain('with("userName", user.name):');
            expect(result).toContain('with("status", user.status):');
        });
    });

    describe('Comparison with GraphFormatter', () => {
        beforeEach(() => {
            resetConfig();
            overrideTestyConfig({ format: { colors: true } });
        });

        it('should format the same error in a step-by-step manner', () => {
            // Create a test case that would be formatted differently by the two formatters
            const target: TestyScript = {
                testy: {
                    code: "user.age >= minAge",
                    loc: [1, 1],
                    nodes: {
                        1: [null, null, () => false],
                        2: [1, [0, 8], () => 16],
                        3: [1, [12, 6], () => 18],
                        4: [2, [0, 4], () => ({ age: 16, name: "Alice" })]
                    }
                },
                with: [
                    {
                        name: "minAge",
                        code: "CONFIG.MIN_USER_AGE",
                        loc: [2, 1],
                        nodes: {
                            5: [null, null, () => 18],
                            6: [5, [0, 6], () => ({ MIN_USER_AGE: 18 })]
                        }
                    }
                ],
                msg: {
                    template: "User #{userName} (age #{userAge}) must be at least #{minAge}",
                    loc: [3, 1]
                }
            };

            const context = {
                user: { age: 16, name: "Alice" },
                CONFIG: { MIN_USER_AGE: 18 },
                userName: "Alice",
                userAge: 16,
                minAge: 18
            };

            const error = new ValidationError(
                'User Alice (age 16) must be at least 18',
                target,
                context,
                { 1: false, 2: 16, 3: 18, 4: { age: 16, name: "Alice" }, 5: 18, 6: { MIN_USER_AGE: 18 } }
            );

            const result = DefaultFormatter.format(error);

            // Log the formatted result for comparison
            console.log('\n🔍 DefaultFormatter Output (Step-by-Step Format):');
            console.log('─'.repeat(60));
            console.log(result);
            console.log('─'.repeat(60));

            // Verify the DefaultFormatter's step-by-step structure
            const plainResult = stripAnsi(result);
            expect(plainResult).toContain('testy(user.age >= minAge):');
            expect(plainResult).toContain('1. user.age → 16');
            expect(plainResult).toContain('2. minAge → 18');
            expect(plainResult).toContain('3. user → {age: 16, name: "Alice"}');

            // Verify with() clauses are formatted correctly
            expect(plainResult).toContain('with("minAge", CONFIG.MIN_USER_AGE):');

            // Verify no colors are present
            expect(hasAnsiColors(result)).toBe(false);
        });
    });
});
