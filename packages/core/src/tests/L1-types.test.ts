/**
 * Layer 1 Tests: Core Types and Utilities
 *
 * These tests validate the basic type definitions and structure
 * of the core validation system.
 */

import { describe, it, expect } from 'vitest';
import {
    TestyAST,
    ExprNode,
    ExprNodes,
    TestyTarget,
    TestyConfig,
    TestyDSL
} from '../layer1/types.js';
import { ValidationError } from '../layer1/errors.js';
import { createTesty } from '../index.js';

describe('L1: Core Types and Structures', () => {
    describe('TestyAST', () => {
        it('should create a valid TestyAST with required properties', () => {
            const testyAST: TestyAST = {
                validation: {
                    expression: 'x > 5',
                    loc: [1, 10]
                },
                with: []
            };

            expect(testyAST).toBeDefined();
            expect(testyAST.validation.expression).toBe('x > 5');
            expect(testyAST.validation.loc).toEqual([1, 10]);
            expect(testyAST.with).toBeInstanceOf(Array);
        });

        it('should support optional message property', () => {
            const testyAST: TestyAST = {
                validation: {
                    expression: 'x > 5',
                    loc: [1, 10]
                },
                msg: {
                    template: 'Value must be greater than 5',
                    loc: [1, 20]
                },
                with: []
            };

            expect(testyAST.msg).toBeDefined();
            expect(testyAST.msg?.template).toBe('Value must be greater than 5');
        });

        it('should support with expressions', () => {
            const testyAST: TestyAST = {
                validation: {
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

            expect(testyAST.with.length).toBe(1);
            expect(testyAST.with[0].name).toBe('x');
            expect(testyAST.with[0].expression).toBe('userData.value');
        });

        it('should support throws property', () => {
            const testyAST: TestyAST = {
                validation: {
                    expression: 'validateEmail(email)',
                    loc: [1, 10]
                },
                throws: {
                    errorType: 'ValidationError',
                    loc: [1, 30]
                },
                with: []
            };

            expect(testyAST.throws).toBeDefined();
            expect(testyAST.throws?.errorType).toBe('ValidationError');
        });
    });

    describe('Expression Nodes', () => {
        it('should create valid expression nodes', () => {
            const node: ExprNode = {
                code: 'x > 5',
                parent: null,
                eval: (ctx, res) => true,
                nodeType: 'BinaryExpression',
                meta: {
                    operator: '>'
                }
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
                    eval: (ctx, res) => true,
                    nodeType: 'BinaryExpression',
                    meta: {
                        operator: '>'
                    }
                },
                2: {
                    code: 'x',
                    parent: 1,
                    eval: (ctx, res) => ctx.x,
                    nodeType: 'Identifier',
                    meta: {}
                },
                3: {
                    code: '5',
                    parent: 1,
                    eval: (ctx, res) => 5,
                    nodeType: 'NumericLiteral',
                    meta: {}
                }
            };

            expect(Object.keys(nodes).length).toBe(3);
            expect(nodes[1].parent).toBeNull();
            expect(nodes[2].parent).toBe(1);
            expect(nodes[3].parent).toBe(1);
        });
    });

    describe('TestyTarget', () => {
        it('should create a valid TestyTarget', () => {
            const nodes: ExprNodes = {
                1: {
                    code: 'x > 5',
                    parent: null,
                    eval: (ctx, res) => true,
                    nodeType: 'BinaryExpression',
                    meta: {
                        operator: '>'
                    }
                }
            };

            const expr: TestyTarget = {
                validation: {
                    code: 'x > 5',
                    loc: [1, 10],
                    nodes: nodes
                },
                with: []
            };

            expect(expr).toBeDefined();
            expect(expr.validation.code).toBe('x > 5');
            expect(expr.validation.nodes).toBe(nodes);
        });

        it('should support complete validation structure', () => {
            const mainNodes: ExprNodes = {
                1: {
                    code: 'x > 5',
                    parent: null,
                    eval: (ctx, res) => true,
                    nodeType: 'BinaryExpression',
                    meta: {
                        operator: '>'
                    }
                }
            };

            const withNodes: ExprNodes = {
                1: {
                    code: 'userData.value',
                    parent: null,
                    eval: (ctx, res) => true,
                    nodeType: 'MemberExpression',
                    meta: {
                        property: 'value',
                        computed: false
                    }
                }
            };

            const expr: TestyTarget = {
                validation: {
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

    describe('createTesty factory', () => {
        it('should create a validation function with proper config', () => {
            const config: TestyConfig = {
                name: 'tester',
                enabled: true
            };

            const tester = createTesty(config);

            expect(tester).toBeInstanceOf(Function);
            expect(tester.config).toBeDefined();
            expect(tester.config.name).toBe('tester');
            expect(tester.config.enabled).toBe(true);
        });

        it('should create a testy DSL', () => {
            const testy = createTesty({
                name: 'tester',
                enabled: true
            });

            const dsl = testy(true);

            expect(dsl).toBeDefined();
            expect(typeof dsl.msg).toBe('function');
            expect(typeof dsl.with).toBe('function');
            expect(typeof dsl.throws).toBe('function');

            // Test call-chaing
            const fullDSL = testy(true)
                .msg('Test message')
                .with('x', 10);

            expect(fullDSL).toBeDefined();
        });
    });

    describe('ValidationError', () => {
        it('should create a proper validation error', () => {
            const testyTarget: TestyTarget = {
                validation: {
                    code: 'x > 5',
                    loc: [1, 10],
                    nodes: {
                        1: {
                            code: 'x > 5',
                            parent: null,
                            eval: (ctx, res) => true,
                            nodeType: 'BinaryExpression',
                            meta: {
                                operator: '>'
                            }
                        }
                    }
                },
                with: []
            };

            const error = new ValidationError(
                'Test validation failed',
                testyTarget,
                { x: 3 }
            );

            expect(error).toBeInstanceOf(Error);
            expect(error.message).toBe('Test validation failed');
            expect(error.failedTarget).toBe(testyTarget);
            expect(error.details?.context).toEqual({ x: 3 });
        });

        it('should preserve original error if provided', () => {
            const testyTarget: TestyTarget = {
                validation: {
                    code: 'x > 5',
                    loc: [1, 10],
                    nodes: {
                        1: {
                            code: 'x > 5',
                            parent: null,
                            eval: (ctx, res) => true,
                            nodeType: 'BinaryExpression',
                            meta: {
                                operator: '>'
                            }
                        }
                    }
                },
                with: []
            };

            const originalError = new Error('Original error');
            const error = new ValidationError(
                'Test failed',
                testyTarget,
                {}, // Empty context
                {
                    cause: originalError
                }
            );

            expect(error.cause).toBe(originalError);
        });
    });
});
