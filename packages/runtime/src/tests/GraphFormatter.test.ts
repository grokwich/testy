/**
 * GraphFormatter Tests
 *
 * Comprehensive tests for the graph-style error formatting functionality,
 * validating tree visualization and context reporting.
 */

import { describe, it, expect } from 'vitest';
import { ValidationError } from '@cmdr-dev/testy-core';
import type { TestyScript } from '@cmdr-dev/testy-core';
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

    describe('Basic error formatting', () => {
        it('should format simple validation error with message', () => {
            const target = createMockTarget('x > 5');
            const error = new ValidationError(
                'Test validation failed',
                target,
                {},
                { 1: false }
            );

            const result = GraphFormatter.format(error);

            expect(result).toContain('FAILED: Test validation failed');
            expect(result).toContain('testy(x > 5)');
            expect(result).toContain('❌');
        });

        it('should handle error without validation target', () => {
            // Create an error with minimal target to test graceful handling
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

    describe('Expression tree formatting', () => {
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

    describe('Context values formatting', () => {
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
            expect(result).toContain('with("scores", expression):');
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

    describe('Template variable highlighting', () => {
        it('should highlight #{} variables in yellow', () => {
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
                'User must be #{role} and at least #{minAge} years old (currently #{age})',
                target,
                context,
                { 1: false }
            );

            const result = GraphFormatter.format(error);

            // The actual highlighting is done with chalk, but we can test the structure
            expect(result).toContain('#{role}');
            expect(result).toContain('#{minAge}');
            expect(result).toContain('#{age}');
        });
    });

    describe('Edge cases', () => {
        it('should handle ValidationError with minimal data', () => {
            const target = createMockTarget('minimal');
            const error = new ValidationError(
                'Minimal error',
                target,
                {},
                {}
            );

            const result = GraphFormatter.format(error);

            expect(result).toContain('FAILED: Minimal error');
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

            expect(result).toContain('FAILED: Location test');
            expect(result).toContain('node_2'); // Fallback for missing location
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
            const lines = result.split('\n');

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
