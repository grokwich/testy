/**
 * Layer 5 Tests: Runtime Verification
 *
 * These tests validate the runtime verification system's ability to:
 * 1. Evaluate expressions correctly
 * 2. Handle context building and management
 * 3. Provide detailed error reporting
 * 4. Manage three-tier error handling
 */

import { parse } from '@babel/parser';
import traverse from '@babel/traverse';
import * as t from '@babel/types';
import {
    VerificationError,
    VerifyTarget,
    _testy_verify
} from '@cmdr-dev/testy-core';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { parseVerifyDSL } from '../../babel-plugin/src/dsl-parser.js';
import { buildExpressionNodes } from '../../babel-plugin/src/expr-generator.js';
import { buildVerifyTarget } from '../../babel-plugin/src/target-builder.js';
import { getTestLogger } from '../../test-utils/src/index.js';
import { LogLevel } from '../../shared/src/index.js';

// Create test logger for capturing logs
const testLogger = getTestLogger('runtime-test');

// Add type declaration to make traverseLib callable
type TraverseFn = (ast: any, visitors: any) => void;

// Reuse the helper functions from target-builder.test.ts
function parseSourceCode(code: string): t.CallExpression {
    const ast = parse(code, {
        sourceType: 'module',
        plugins: ['typescript'],
    });

    let callExpr: t.CallExpression | null = null;

    // Use explicit type casting to fix TypeScript error
    (traverse as unknown as TraverseFn)(ast, {
        CallExpression(path: any) {
            if (!callExpr) {
                callExpr = path.node as t.CallExpression;
                path.stop();
            }
        },
    });

    if (!callExpr) {
        throw new Error('No CallExpression found in code');
    }

    return callExpr;
}

function createMockPath(node: t.Node): any {
    // Basic mock of NodePath properties used by the VerifyDLS parser
    const mockPath: any = {
        node,
        isCallExpression: () => node.type === 'CallExpression',
        get: (prop: string) => {
            if (prop === 'callee' && node.type === 'CallExpression') {
                return createMockPath((node as t.CallExpression).callee);
            }
            if (prop === 'arguments' && node.type === 'CallExpression') {
                return (node as t.CallExpression).arguments.map(arg => createMockPath(arg));
            }
            if (prop === 'property' && node.type === 'MemberExpression') {
                return createMockPath((node as t.MemberExpression).property);
            }
            if (prop === 'object' && node.type === 'MemberExpression') {
                return createMockPath((node as t.MemberExpression).object);
            }
            return null;
        },
        toString: () => {
            if (node.type === 'StringLiteral') {
                return JSON.stringify((node as t.StringLiteral).value);
            }
            if (node.type === 'Identifier') {
                return (node as t.Identifier).name;
            }
            if (node.type === 'BinaryExpression') {
                return `${createMockPath((node as t.BinaryExpression).left).toString()} ${(node as t.BinaryExpression).operator} ${createMockPath((node as t.BinaryExpression).right).toString()}`;
            }
            return 'unknown';
        },
        isIdentifier: () => node.type === 'Identifier',
        isMemberExpression: () => node.type === 'MemberExpression',
        isStringLiteral: () => node.type === 'StringLiteral',
        isBinaryExpression: () => node.type === 'BinaryExpression',
        parentPath: null,
        stop: () => {},
    };

    return mockPath;
}

function processCode(code: string): VerifyTarget | null {
    try {
        // Parse code into Babel-AST
        const callExpr = parseSourceCode(code);

        // Create mock NodePath
        const mockPath = createMockPath(callExpr);

        // Parse verify DSL
        const verifyAST = parseVerifyDSL(mockPath);

        if (!verifyAST) {
            throw new Error('Failed to parse verify DSL');
        }

        // Generate expression nodes for the main verification expression
        const { nodes: verifyNodes } = buildExpressionNodes(verifyAST.verify.expression);

        // Generate expression nodes for with expressions
        const withNodes = verifyAST.with.map(w => {
            const { nodes } = buildExpressionNodes(w.expression);
            return nodes;
        });

        // Generate verify expression with all nodes
        return buildVerifyTarget(verifyAST, verifyNodes, withNodes, true);
    } catch (error) {
        testLogger.error('Error processing code:', { error });
        return null;
    }
}

describe('L5: Runtime Verification', () => {
    // Create test logger for capturing logs
    const testLogger = getTestLogger('runtime-test');

    beforeEach(() => {
        testLogger.clear();
    });

    describe('Basic Expression Evaluation', () => {
        it('should evaluate a simple expression successfully', () => {
            const code = 'verify(10 > 5)';
            const expr = processCode(code);

            expect(expr).not.toBeNull();

            // Should not throw for a true condition
            expect(() => _testy_verify(expr!)).not.toThrow();
        });

        it('should throw for a failing expression', () => {
            const code = 'verify(10 < 5)';
            const expr = processCode(code);

            expect(expr).not.toBeNull();

            // Should throw for a false condition
            expect(() => _testy_verify(expr!)).toThrow(VerificationError);
        });

        it('should skip disabled verifications', () => {
            const code = 'verify(false)';
            const expr = processCode(code);

            expect(expr).not.toBeNull();

            // Set enabled to false
            expr!.enabled = false;

            // Should not throw even though condition is false
            expect(() => _testy_verify(expr!)).not.toThrow();
        });
    });

    describe('Context Building', () => {
        it('should evaluate with expressions for context', () => {
            const code = 'verify(value > min).with("value", 10).with("min", 5)';
            const expr = processCode(code);

            expect(expr).not.toBeNull();

            // Should not throw for a true condition
            expect(() => _testy_verify(expr!)).not.toThrow();
        });

        it('should handle nested expressions', () => {
            const code = 'verify(obj.value > obj.min).with("obj", { value: 10, min: 5 })';
            const expr = processCode(code);

            expect(expr).not.toBeNull();

            // Should not throw for a true condition
            expect(() => _testy_verify(expr!)).not.toThrow();
        });
    });

    describe('Message Formatting', () => {
        it('should throw with custom message', () => {
            const code = 'verify(10 < 5).msg("Value must be less than 5")';
            const expr = processCode(code);

            expect(expr).not.toBeNull();

            // Should throw with custom message
            try {
                _testy_verify(expr!);
                // Should not reach this point
                expect(true).toBe(false);
            } catch (err: unknown) {
                const error = err as VerificationError;
                expect(error.message).toBe('Value must be less than 5');
            }
        });

        it('should interpolate values in message template', () => {
            const code = 'verify(value < min).msg("Value #{value} must be less than #{min}").with("value", 10).with("min", 5)';
            const expr = processCode(code);

            expect(expr).not.toBeNull();

            // Should throw with interpolated message
            try {
                _testy_verify(expr!);
                // Should not reach this point
                expect(true).toBe(false);
            } catch (err: unknown) {
                const error = err as VerificationError;
                expect(error.message).toBe('Value 10 must be less than 5');
            }
        });
    });

    describe('Error Handling', () => {
        it('should include evaluation steps in verification errors', () => {
            const code = 'verify(x > 5).with("x", 3)';
            const expr = processCode(code);

            expect(expr).not.toBeNull();

            try {
                _testy_verify(expr!);
                expect(true).toBe(false); // Should not reach this point
            } catch (err: unknown) {
                const error = err as VerificationError;
                expect(error).toBeInstanceOf(VerificationError);
                expect(error.verifyTarget).toBe(expr);
                expect(error.context).toEqual({ x: 3 });
                expect(error.result).toBe(false);
            }
        });

        it('should handle property access on null objects', () => {
            const code = 'verify(user.profile.age > 18).with("user", null)';
            const expr = processCode(code);

            expect(expr).not.toBeNull();

            // Should not throw a direct error but log it
            expect(() => _testy_verify(expr!)).not.toThrow();

            // Instead, it should log an error
            expect(testLogger.containsEntry({
                level: LogLevel.ERROR,
                message: 'Testy Internal Error'
            })).toBe(true);

            // Verify the error code in the captured log
            const entries = testLogger.getEntries();
            const errorEntry = entries.find(e => e.message.includes('Testy Internal Error'));
            expect(errorEntry?.meta?.code).toContain('NODE_EVALUATION_FAILED');
        });

        it('should wrap non-Testy errors during expression evaluation', () => {
            // Create a context that will cause an error
            const context = {
                fn: () => { throw new Error('Custom error'); }
            };

            const code = 'verify(fn())';
            const expr = processCode(code);

            expect(expr).not.toBeNull();

            // Should not throw from _testy_verify
            expect(() => _testy_verify(expr!, context)).not.toThrow();

            // Error should be reported
            expect(testLogger.containsEntry({
                level: LogLevel.ERROR,
                message: 'Testy Internal Error'
            })).toBe(true);

            // Verify the error message in the captured log
            const entries = testLogger.getEntries();
            const errorEntry = entries.find(e => e.message.includes('Testy Internal Error'));
            expect(errorEntry?.meta?.message).toContain('Custom error');
        });
    });

    describe('Three-Tier Error Handling', () => {
        it('should allow VerificationErrors to bubble up', () => {
            const code = 'verify(x > 5).with("x", 3)';
            const expr = processCode(code);

            // Should throw VerificationError
            expect(() => _testy_verify(expr!)).toThrow(VerificationError);
        });

        it('should report but not throw InternalErrors', () => {
            // Create a context that will cause an internal error
            const context = {
                badProperty: {
                    get value() {
                        throw new Error('Property access error');
                    }
                }
            };

            const code = 'verify(badProperty.value > 0)';
            const expr = processCode(code);

            // Should not throw
            expect(() => _testy_verify(expr!, context)).not.toThrow();

            // Should log error
            expect(testLogger.containsEntry({
                level: LogLevel.ERROR,
                message: 'Testy Internal Error'
            })).toBe(true);

            // Verify the error message in the captured log
            const entries = testLogger.getEntries();
            const errorEntry = entries.find(e => e.message.includes('Testy Internal Error'));
            expect(errorEntry?.meta?.message).toContain('Property access error');
        });
    });
});
