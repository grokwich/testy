/**
 * Layer 4 Tests: Testy Target Builder
 *
 * These tests validate the TestyTarget builder's ability to:
 * 1. Assemble TestyAST and expression nodes into TestyTarget
 * 2. Validate inputs and final structure
 * 3. Handle error cases properly
 */

import {
    BadValidationExpressionError,
    ContextError,
    DslSyntaxError,
    ErrorCodes,
    InternalError,
    TestyAST,
    TransformationError,
    UserError
} from '@grokwich/testy-core';
import { createExprNode } from '../utils/test-helpers.js';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ExprNodes } from '../layer3/expr-generator.js'
import { buildTestyTarget, compileTestyAST } from './target-builder.js';
import { findRootNode, extractTemplateVariables } from './target-validator.js';

describe('L4: Testy Target Builder', () => {
    // Mocks for console methods
    beforeEach(() => {
        vi.spyOn(console, 'error').mockImplementation(() => {});
        vi.spyOn(console, 'warn').mockImplementation(() => {});
    });

    afterEach(() => {
        vi.restoreAllMocks();
    });

    describe('Basic Structure Assembly', () => {
        it('should assemble a basic validation expression', () => {
            // Create source TestyAST
            const testyAST: TestyAST = {
                validation: {
                    expression: 'x > 5',
                    loc: [1, 1]
                },
                with: []
            };

            // Create verify nodes
            const testyNodes: ExprNodes = {
                1: createExprNode('x', 3),
                2: createExprNode('5', 3),
                3: createExprNode('x > 5', null)
            };

            // Generate the testy expression
            const testyTarget = buildTestyTarget(testyAST, testyNodes, []);

            // Check structure
            expect(testyTarget).toBeDefined();
            expect(testyTarget.validation.code).toBe('x > 5');
            expect(testyTarget.validation.loc).toEqual([1, 1]);
            expect(testyTarget.validation.nodes).toBe(testyNodes);
            expect(testyTarget.with).toHaveLength(0);
        });

        it('should assemble a validation with message template', () => {
            // Create source TestyAST
            const testyAST: TestyAST = {
                validation: {
                    expression: 'x > 5',
                    loc: [1, 1]
                },
                msg: {
                    template: 'Value must be greater than 5',
                    loc: [2, 1]
                },
                with: []
            };

            // Create verify nodes
            const testyNodes: ExprNodes = {
                1: createExprNode('x', 3),
                2: createExprNode('5', 3),
                3: createExprNode('x > 5', null)
            };

            // Generate the testy expression
            const testyTarget = buildTestyTarget(testyAST, testyNodes, []);

            // Check structure
            expect(testyTarget).toBeDefined();
            expect(testyTarget.msg).toBeDefined();
            expect(testyTarget.msg?.template).toBe('Value must be greater than 5');
            expect(testyTarget.msg?.loc).toEqual([2, 1]);
        });

        it('should assemble a validation with with expressions', () => {
            // Create source TestyAST
            const testyAST: TestyAST = {
                validation: {
                    expression: 'x > min',
                    loc: [1, 1]
                },
                with: [
                    {
                        name: 'value',
                        expression: 'x',
                        loc: [2, 1]
                    },
                    {
                        name: 'min',
                        expression: '5',
                        loc: [3, 1]
                    }
                ]
            };

            // Create verify nodes
            const testyNodes: ExprNodes = {
                1: createExprNode('x', 3),
                2: createExprNode('min', 3),
                3: createExprNode('x > min', null)
            };

            // Create with nodes
            const withNodes: ExprNodes[] = [
                { 1: createExprNode('x', null) },
                { 1: createExprNode('5', null) }
            ];

            // Generate the testy expression
            const testyTarget = buildTestyTarget(testyAST, testyNodes, withNodes);

            // Check structure
            expect(testyTarget).toBeDefined();
            expect(testyTarget.with).toHaveLength(2);
            expect(testyTarget.with[0].name).toBe('value');
            expect(testyTarget.with[0].code).toBe('x');
            expect(testyTarget.with[0].loc).toEqual([2, 1]);
            expect(testyTarget.with[0].nodes).toBe(withNodes[0]);
            expect(testyTarget.with[1].name).toBe('min');
            expect(testyTarget.with[1].code).toBe('5');
            expect(testyTarget.with[1].nodes).toBe(withNodes[1]);
        });

        it('should assemble a validation with throws clause', () => {
            // Create source TestyAST
            const testyAST: TestyAST = {
                validation: {
                    expression: 'validateEmail(email)',
                    loc: [1, 1]
                },
                throws: {
                    errorType: 'ValidationError',
                    loc: [2, 1]
                },
                with: []
            };

            // Create verify nodes
            const testyNodes: ExprNodes = {
                1: createExprNode('validateEmail', 2),
                2: createExprNode('validateEmail(email)', null)
            };

            // Generate the testy expression
            const testyTarget = buildTestyTarget(testyAST, testyNodes, []);

            // Check structure
            expect(testyTarget).toBeDefined();
            expect(testyTarget.throws).toBeDefined();
            expect(testyTarget.throws?.errorType).toBe('ValidationError');
            expect(testyTarget.throws?.loc).toEqual([2, 1]);
        });

        it('should assemble a complete testy DSL', () => {
            // Create source TestyAST
            const testyAST: TestyAST = {
                validation: {
                    expression: 'user.age >= minAge',
                    loc: [1, 1]
                },
                msg: {
                    template: 'User age #{age} must be at least #{required}',
                    loc: [2, 1]
                },
                with: [
                    {
                        name: 'age',
                        expression: 'user.age',
                        loc: [3, 1]
                    },
                    {
                        name: 'required',
                        expression: 'minAge',
                        loc: [4, 1]
                    }
                ],
                enabled: true
            };

            // Create verify nodes
            const testyNodes: ExprNodes = {
                1: createExprNode('user.age', 3),
                2: createExprNode('minAge', 3),
                3: createExprNode('user.age >= minAge', null)
            };

            // Create with nodes
            const withNodes: ExprNodes[] = [
                { 1: createExprNode('user.age', null) },
                { 1: createExprNode('minAge', null) }
            ];

            // Generate the testy expression
            const testyTarget = buildTestyTarget(testyAST, testyNodes, withNodes);

            // Check structure
            expect(testyTarget).toBeDefined();
            expect(testyTarget.validation.code).toBe('user.age >= minAge');
            expect(testyTarget.validation.nodes).toBe(testyNodes);
            expect(testyTarget.msg?.template).toBe('User age #{age} must be at least #{required}');
            expect(testyTarget.with).toHaveLength(2);
            expect(testyTarget.with[0].name).toBe('age');
            expect(testyTarget.with[1].name).toBe('required');
            expect(testyTarget.enabled).toBe(true);
        });
    });

    describe('Input Validation', () => {
        it('should throw when validation expression is missing', () => {
            // Create incomplete TestyAST
            const testyAST = {
                validation: {
                    // Missing expression
                    expression: '',  // Empty string, will still fail validation
                    loc: [1, 1]
                },
                with: []
            } as TestyAST;

            const testyNodes: ExprNodes = {
                1: createExprNode('x > 5', null)
            };

            // Should throw an error
            expect(() => buildTestyTarget(testyAST, testyNodes, [])).toThrow(DslSyntaxError);

            try {
                buildTestyTarget(testyAST, testyNodes, []);
            } catch (error) {
                expect((error as UserError).code).toBe(ErrorCodes.DSL_SYNTAX_USER_ERROR);
            }
        });

        it('should throw when testy expression nodes are missing', () => {
            // Create source TestyAST
            const testyAST: TestyAST = {
                validation: {
                    expression: 'x > 5',
                    loc: [1, 1]
                },
                with: []
            };

            // Empty nodes
            const testyNodes = {} as ExprNodes;

            // Should throw an error
            expect(() => buildTestyTarget(testyAST, testyNodes, [])).toThrow(TransformationError);

            try {
                buildTestyTarget(testyAST, testyNodes, []);
            } catch (error) {
                expect((error as InternalError).code).toBe(ErrorCodes.TRANSFORMATION_INTERNAL_ERROR);
            }
        });

        it('should throw when with expressions and nodes count mismatch', () => {
            // Create source TestyAST with 2 with expressions
            const testyAST: TestyAST = {
                validation: {
                    expression: 'x > min',
                    loc: [1, 1]
                },
                with: [
                    {
                        name: 'value',
                        expression: 'x',
                        loc: [2, 1]
                    },
                    {
                        name: 'min',
                        expression: '5',
                        loc: [3, 1]
                    }
                ]
            };

            // Create verify nodes
            const testyNodes: ExprNodes = {
                1: createExprNode('x > min', null)
            };

            // Only 1 with node (should be 2)
            const withNodes: ExprNodes[] = [
                { 1: createExprNode('x', null) }
            ];

            // Should throw an error
            expect(() => buildTestyTarget(testyAST, testyNodes, withNodes)).toThrow(TransformationError);

            try {
                buildTestyTarget(testyAST, testyNodes, withNodes);
            } catch (error) {
                expect((error as InternalError).code).toBe(ErrorCodes.TRANSFORMATION_INTERNAL_ERROR);
            }
        });
    });

    describe('Final Structure Validation', () => {
        it('should throw when testy expression has no root node', () => {
            // Create source TestyAST
            const testyAST: TestyAST = {
                validation: {
                    expression: 'x > 5',
                    loc: [1, 1]
                },
                with: []
            };

            // Create verify nodes with no root (all have parents)
            const testyNodes: ExprNodes = {
                1: createExprNode('x', 3),
                2: createExprNode('5', 3),
                3: createExprNode('x > 5', 999) // No root node
            };

            // Should throw an error
            expect(() => buildTestyTarget(testyAST, testyNodes, [])).toThrow(BadValidationExpressionError);

            try {
                buildTestyTarget(testyAST, testyNodes, []);
            } catch (error) {
                expect((error as InternalError).code).toBe(ErrorCodes.BAD_VALIDATION_EXPRESSION_INTERNAL_ERROR);
            }
        });

        it('should throw when with expression has no root node', () => {
            // Create source TestyAST
            const testyAST: TestyAST = {
                validation: {
                    expression: 'x > min',
                    loc: [1, 1]
                },
                with: [
                    {
                        name: 'value',
                        expression: 'x',
                        loc: [2, 1]
                    }
                ]
            };

            // Create verify nodes
            const testyNodes: ExprNodes = {
                1: createExprNode('x > min', null)
            };

            // With nodes with no root
            const withNodes: ExprNodes[] = [
                { 1: createExprNode('x', 2) } // No root node
            ];

            // Should throw an error
            expect(() => buildTestyTarget(testyAST, testyNodes, withNodes)).toThrow(BadValidationExpressionError);

            try {
                buildTestyTarget(testyAST, testyNodes, withNodes);
            } catch (error) {
                expect((error as InternalError).code).toBe(ErrorCodes.BAD_VALIDATION_EXPRESSION_INTERNAL_ERROR);
            }
        });

        it('should throw when message template variable is missing', () => {
            // Create source TestyAST with template referencing non-existent with variable
            const testyAST: TestyAST = {
                validation: {
                    expression: 'x > 5',
                    loc: [1, 1]
                },
                msg: {
                    template: 'Value #{value} must be greater than #{min}',
                    loc: [2, 1]
                },
                with: [
                    {
                        name: 'value',
                        expression: 'x',
                        loc: [3, 1]
                    }
                    // Missing 'min' with expression
                ]
            };

            // Create verify nodes
            const testyNodes: ExprNodes = {
                1: createExprNode('x > 5', null)
            };

            // Single with node
            const withNodes: ExprNodes[] = [
                { 1: createExprNode('x', null) }
            ];

            // Should throw an error
            expect(() => buildTestyTarget(testyAST, testyNodes, withNodes)).toThrow(ContextError);

            try {
                buildTestyTarget(testyAST, testyNodes, withNodes);
            } catch (error) {
                expect((error as UserError).code).toBe(ErrorCodes.CONTEXT_USER_ERROR);
                expect((error as UserError).message).toContain('min');
            }
        });

        it('should accept nodes without eval property', () => {
            // Create source TestyAST
            const testyAST: TestyAST = {
                validation: {
                    expression: 'x > 5',
                    loc: [1, 1]
                },
                with: []
            };

            // Create verify nodes without eval property
            const testyNodes: ExprNodes = {
                1: {
                    code: 'x > 5',
                    parent: null,
                    nodeType: 'BinaryExpression',
                    meta: { operator: '>' }
                } as unknown as ExprNodes[number]
            };

            // Should not throw an error
            const result = buildTestyTarget(testyAST, testyNodes, []);

            // Verify the result
            expect(result).toBeDefined();
            expect(result.validation.code).toBe('x > 5');
            expect(result.validation.nodes).toBe(testyNodes);
        });

        it('should throw when with() references later with() expressions', () => {
            // Create source TestyAST with two with expressions
            const testyAST: TestyAST = {
                validation: {
                    expression: 'x > 5',
                    loc: [1, 1]
                },
                with: [
                    {
                        name: 'value',
                        expression: 'x',
                        loc: [2, 1]
                    },
                    {
                        name: 'max',
                        // The second with references the first one via ctx (which is fine)
                        expression: 'ctx.value + 10',
                        loc: [3, 1],
                        isContextArrow: true
                    },
                    {
                        name: 'min',
                        // This with references a later with expression via ctx - should error
                        expression: 'ctx.threshold',
                        loc: [4, 1],
                        isContextArrow: true
                    },
                    {
                        name: 'threshold',
                        expression: '42',
                        loc: [5, 1]
                    }
                ]
            };

            // Create verify nodes
            const testyNodes: ExprNodes = {
                1: createExprNode('x > 5', null)
            };

            // Create with nodes
            const withNodes: ExprNodes[] = [
                { 1: createExprNode('x', null) },
                { 1: createExprNode('ctx.value + 10', null) },
                { 1: createExprNode('ctx.threshold', null) },
                { 1: createExprNode('42', null) }
            ];

            // Should throw an error
            expect(() => buildTestyTarget(testyAST, testyNodes, withNodes)).toThrow(ContextError);

            try {
                buildTestyTarget(testyAST, testyNodes, withNodes);
            } catch (error) {
                expect((error as UserError).code).toBe(ErrorCodes.CONTEXT_USER_ERROR);
                expect((error as UserError).message).toContain('which is defined later in the chain');
            }
        });

        it('should not treat substrings of plain with() expressions as references', () => {
            // `user.age` contains the letter "a" but cannot reference with("a"): only ctx.<name> can
            const testyAST: TestyAST = {
                validation: { expression: 'ctx.age > 1', loc: [1, 1], isContextArrow: true },
                with: [
                    { name: 'age', expression: 'user.age', loc: [2, 1] },
                    { name: 'a', expression: '1', loc: [3, 1] }
                ]
            };
            const testyNodes: ExprNodes = { 1: createExprNode('ctx.age > 1', null) };
            const withNodes: ExprNodes[] = [
                { 2: createExprNode('user.age', null) },
                { 3: createExprNode('1', null) }
            ];

            expect(() => buildTestyTarget(testyAST, testyNodes, withNodes)).not.toThrow();
        });
    });

    describe('Error Handling', () => {
        it('should provide placeholder expression on user error', () => {
            // Create incomplete AST
            const testyAST = {
                validation: {
                    // Missing expression
                    expression: '',  // Empty string, will still fail validation
                    loc: [1, 1]
                },
                with: []
            } as TestyAST;

            // Silence and observe the error report (restored in afterEach)
            vi.spyOn(console, 'error').mockImplementation(() => {});

            // Should not throw but return placeholder
            const result = buildTestyTarget(testyAST, {} as ExprNodes, [], true);

            // Error should be reported
            expect(console.error).toHaveBeenCalled();

            // Should return a placeholder
            expect(result).toBeDefined();
            expect(result.validation.code).toBe('true');
        });

        it('should provide placeholder expression on internal error', () => {
            // Create source TestyAST
            const testyAST: TestyAST = {
                validation: {
                    expression: 'x > 5',
                    loc: [1, 1]
                },
                with: []
            };

            // Silence and observe the error report (restored in afterEach)
            vi.spyOn(console, 'error').mockImplementation(() => {});

            // Create verify nodes with a cycle to trigger internal error
            const testyNodes: ExprNodes = {
                1: createExprNode('x', 2),
                2: createExprNode('5', 1) // Cycle
            };

            // Should not throw but return placeholder when suppressErrors is true
            const result = buildTestyTarget(testyAST, testyNodes, [], true);

            // Error should be reported
            expect(console.error).toHaveBeenCalled();

            // Should return a placeholder
            expect(result).toBeDefined();
            expect(result.validation.code).toBe('true');
        });

        it('should extract template variables correctly', () => {
            // Create source TestyAST with template
            const testyAST: TestyAST = {
                validation: {
                    expression: 'x > min',
                    loc: [1, 1]
                },
                msg: {
                    template: 'Value #{value} must be greater than #{min}',
                    loc: [2, 1]
                },
                with: [
                    {
                        name: 'value',
                        expression: 'x',
                        loc: [3, 1]
                    },
                    {
                        name: 'min',
                        expression: '5',
                        loc: [4, 1]
                    }
                ]
            };

            // Create verify nodes
            const testyNodes: ExprNodes = {
                1: createExprNode('x > min', null)
            };

            // With nodes
            const withNodes: ExprNodes[] = [
                { 1: createExprNode('x', null) },
                { 1: createExprNode('5', null) }
            ];

            // Should successfully build the expression
            const result = buildTestyTarget(testyAST, testyNodes, withNodes);

            // Check that both with expressions are included
            expect(result.with).toHaveLength(2);
            expect(result.with[0].name).toBe('value');
            expect(result.with[1].name).toBe('min');
        });
    });

    describe('Utility Functions', () => {
        it('should find the root node correctly', () => {
            // Create nodes with a clear root
            const nodes: ExprNodes = {
                1: createExprNode('x', 3),
                2: createExprNode('5', 3),
                3: createExprNode('x > 5', null)
            };

            // Use the imported function directly
            const rootNode = findRootNode(nodes);
            expect(rootNode).toBe(nodes[3]);
        });

        it('should extract template variables correctly', () => {
            // Use the imported function directly
            const template = 'Value #{value} must be greater than #{min} and less than #{max}';
            const variables = extractTemplateVariables(template);

            expect(variables).toContain('value');
            expect(variables).toContain('min');
            expect(variables).toContain('max');
            expect(variables).toHaveLength(3);
        });
    });

    describe('CompileTestyAST', () => {
        it('should compile TestyAST directly to TestyTarget', () => {
            // Create source TestyAST
            const testyAST: TestyAST = {
                validation: {
                    expression: 'x > 5',
                    loc: [1, 1]
                },
                msg: {
                    template: 'Value must be greater than 5',
                    loc: [2, 1]
                },
                with: []
            };

            // Compile directly to TestyTarget
            const testyTarget = compileTestyAST(testyAST);

            // Check structure
            expect(testyTarget).toBeDefined();
            expect(testyTarget.validation.code).toBe('x > 5');
            expect(testyTarget.validation.loc).toEqual([1, 1]);
            expect(testyTarget.msg?.template).toBe('Value must be greater than 5');
            expect(testyTarget.with).toHaveLength(0);

            // Verify nodes were generated
            expect(Object.keys(testyTarget.validation.nodes).length).toBeGreaterThan(0);

            // Verify root node exists
            const rootNode = Object.values(testyTarget.validation.nodes)
                .find(node => node.parent === null);
            expect(rootNode).toBeDefined();
        });

        it('should compile TestyAST with with expressions', () => {
            // Create source TestyAST with with expressions
            const testyAST: TestyAST = {
                validation: {
                    expression: 'value > min',
                    loc: [1, 1]
                },
                msg: {
                    template: 'Value #{value} must be greater than #{min}',
                    loc: [2, 1]
                },
                with: [
                    {
                        name: 'value',
                        expression: 'x',
                        loc: [3, 1]
                    },
                    {
                        name: 'min',
                        expression: '5',
                        loc: [4, 1]
                    }
                ]
            };

            // Compile directly to TestyTarget
            const testyTarget = compileTestyAST(testyAST);

            // Check structure
            expect(testyTarget).toBeDefined();
            expect(testyTarget.validation.code).toBe('value > min');
            expect(testyTarget.with).toHaveLength(2);
            expect(testyTarget.with[0].name).toBe('value');
            expect(testyTarget.with[0].code).toBe('x');
            expect(testyTarget.with[1].name).toBe('min');
            expect(testyTarget.with[1].code).toBe('5');

            // Verify nodes were generated for with expressions
            expect(Object.keys(testyTarget.with[0].nodes).length).toBeGreaterThan(0);
            expect(Object.keys(testyTarget.with[1].nodes).length).toBeGreaterThan(0);
        });

        it('should handle errors and return placeholder when suppressErrors is true', () => {
            // Create invalid TestyAST (missing expression)
            const testyAST = {
                validation: {
                    // Missing expression
                    expression: '', // Will be treated as missing in the implementation
                    loc: [1, 1]
                },
                with: []
            } as TestyAST;

            vi.spyOn(console, 'error').mockImplementation(() => {});

            // Should not throw when suppressErrors is true
            const testyTarget = compileTestyAST(testyAST, true);
            expect(console.error).toHaveBeenCalled();

            // Should return a placeholder
            expect(testyTarget).toBeDefined();
            expect(testyTarget.validation.code).toBe('true');
        });

        it('should throw errors when suppressErrors is false', () => {
            // Create invalid TestyAST (missing expression)
            const testyAST = {
                validation: {
                    // Missing expression
                    expression: '', // Will be treated as missing in the implementation
                    loc: [1, 1]
                },
                with: []
            } as TestyAST;

            // Should throw when suppressErrors is false
            expect(() => compileTestyAST(testyAST, false)).toThrow();
        });
    });
});
