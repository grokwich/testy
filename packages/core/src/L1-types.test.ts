/**
 * Layer 1 Tests: Core Types and Utilities
 *
 * These tests validate the basic type definitions and structure
 * of the core verification system.
 */

import { describe, it, expect } from 'vitest';
import {
    VerifyAST,
    ExprNode,
    ExprNodes,
    VerifyTarget,
    VerifyConfig,
    VerifyDSL,
    VerificationError
} from './types.js';
import { createVerify } from './index.js';

describe('L1: Core Types and Structures', () => {
    describe('VerifyAST', () => {
        it('should create a valid VerifyAST with required properties', () => {
            const verifyAST: VerifyAST = {
                verify: {
                    expression: 'x > 5',
                    loc: [1, 10]
                },
                with: []
            };

            expect(verifyAST).toBeDefined();
            expect(verifyAST.verify.expression).toBe('x > 5');
            expect(verifyAST.verify.loc).toEqual([1, 10]);
            expect(verifyAST.with).toBeInstanceOf(Array);
        });

        it('should support optional message property', () => {
            const verifyAST: VerifyAST = {
                verify: {
                    expression: 'x > 5',
                    loc: [1, 10]
                },
                msg: {
                    template: 'Value must be greater than 5',
                    loc: [1, 20]
                },
                with: []
            };

            expect(verifyAST.msg).toBeDefined();
            expect(verifyAST.msg?.template).toBe('Value must be greater than 5');
        });

        it('should support with expressions', () => {
            const verifyAST: VerifyAST = {
                verify: {
                    expression: 'x > 5',
                    loc: [1, 10]
                },
                with: [
                    {
                        name: 'x',
                        expression: 'userData.value',
                        loc: [1, 30]
                    }
                ]
            };

            expect(verifyAST.with.length).toBe(1);
            expect(verifyAST.with[0].name).toBe('x');
            expect(verifyAST.with[0].expression).toBe('userData.value');
        });

        it('should support throws property', () => {
            const verifyAST: VerifyAST = {
                verify: {
                    expression: 'validateEmail(email)',
                    loc: [1, 10]
                },
                throws: {
                    errorType: 'ValidationError',
                    loc: [1, 30]
                },
                with: []
            };

            expect(verifyAST.throws).toBeDefined();
            expect(verifyAST.throws?.errorType).toBe('ValidationError');
        });
    });

    describe('Expression Nodes', () => {
        it('should create valid expression nodes', () => {
            const node: ExprNode = {
                code: 'x > 5',
                parent: null,
                eval: (ctx, res) => true
            };

            expect(node).toBeDefined();
            expect(node.code).toBe('x > 5');
            expect(node.parent).toBeNull();
            expect(typeof node.eval).toBe('function');

            // Test evaluation
            const result = node.eval({}, {});
            expect(result).toBe(true);
        });

        it('should create expression nodes with parent references', () => {
            const nodes: ExprNodes = {
                1: {
                    code: 'x > 5',
                    parent: null,
                    eval: (ctx, res) => true
                },
                2: {
                    code: 'x',
                    parent: 1,
                    eval: (ctx, res) => ctx.x
                },
                3: {
                    code: '5',
                    parent: 1,
                    eval: (ctx, res) => 5
                }
            };

            expect(Object.keys(nodes).length).toBe(3);
            expect(nodes[1].parent).toBeNull();
            expect(nodes[2].parent).toBe(1);
            expect(nodes[3].parent).toBe(1);
        });
    });

    describe('VerifyTarget', () => {
        it('should create a valid VerifyTarget', () => {
            const nodes: ExprNodes = {
                1: {
                    code: 'x > 5',
                    parent: null,
                    eval: (ctx, res) => true
                }
            };

            const expr: VerifyTarget = {
                verify: {
                    code: 'x > 5',
                    loc: [1, 10],
                    nodes: nodes
                },
                with: []
            };

            expect(expr).toBeDefined();
            expect(expr.verify.code).toBe('x > 5');
            expect(expr.verify.nodes).toBe(nodes);
        });

        it('should support complete verification structure', () => {
            const mainNodes: ExprNodes = {
                1: {
                    code: 'x > 5',
                    parent: null,
                    eval: (ctx, res) => true
                }
            };

            const withNodes: ExprNodes = {
                1: {
                    code: 'userData.value',
                    parent: null,
                    eval: (ctx, res) => true
                }
            };

            const expr: VerifyTarget = {
                verify: {
                    code: 'x > 5',
                    loc: [1, 10],
                    nodes: mainNodes
                },
                msg: {
                    template: 'Value #{x} must be greater than 5',
                    loc: [1, 20]
                },
                with: [
                    {
                        name: 'x',
                        code: 'userData.value',
                        loc: [1, 30],
                        nodes: withNodes
                    }
                ],
                enabled: true
            };

            expect(expr.msg?.template).toBe('Value #{x} must be greater than 5');
            expect(expr.with.length).toBe(1);
            expect(expr.with[0].name).toBe('x');
            expect(expr.with[0].nodes).toBe(withNodes);
            expect(expr.enabled).toBe(true);
        });
    });

    describe('createVerify factory', () => {
        it('should create a verification function with proper config', () => {
            const config: VerifyConfig = {
                name: 'testVerify',
                enabled: true
            };

            const verify = createVerify(config);

            expect(verify).toBeInstanceOf(Function);
            expect(verify.config).toBeDefined();
            expect(verify.config.name).toBe('testVerify');
            expect(verify.config.enabled).toBe(true);
        });

        it('should create a verification DSL', () => {
            const verify = createVerify({
                name: 'testVerify',
                enabled: true
            });

            const dsl = verify(true);

            expect(dsl).toBeDefined();
            expect(typeof dsl.msg).toBe('function');
            expect(typeof dsl.with).toBe('function');
            expect(typeof dsl.throws).toBe('function');

            // Test call-chaing
            const fullDSL = verify(true)
                .msg('Test message')
                .with('x', 10);

            expect(fullDSL).toBeDefined();
        });
    });

    describe('VerificationError', () => {
        it('should create a proper verification error', () => {
            const error = new VerificationError({
                message: 'Test verification failed',
                nodeCode: 'x > 5',
                failedNode: 1,
                context: { x: 3 }
            });

            expect(error).toBeInstanceOf(Error);
            expect(error.message).toBe('Test verification failed');
            expect(error.nodeCode).toBe('x > 5');
            expect(error.failedNode).toBe(1);
            expect(error.context).toEqual({ x: 3 });
        });

        it('should preserve original error if provided', () => {
            const originalError = new Error('Original error');
            const error = new VerificationError({
                message: 'Test failed',
                error: originalError
            });

            expect(error.originalError).toBe(originalError);
        });
    });
});
