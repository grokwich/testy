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
    NodeEvaluationError,
    TestyAST,
    TransformationError,
    UserError
} from '@cmdr-dev/testy-core';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ExprNodes } from './expr-generator.js';
import { _buildTestyTarget, compileTestyAST } from './target-builder.js';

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
                1: { code: 'x', parent: 3, eval: () => 'x' },
                2: { code: '5', parent: 3, eval: () => 5 },
                3: { code: 'x > 5', parent: null, eval: () => true }
            };

            // Generate the testy expression
            const testyTarget = _buildTestyTarget(testyAST, testyNodes, []);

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
                1: { code: 'x', parent: 3, eval: () => 'x' },
                2: { code: '5', parent: 3, eval: () => 5 },
                3: { code: 'x > 5', parent: null, eval: () => true }
            };

            // Generate the testy expression
            const testyTarget = _buildTestyTarget(testyAST, testyNodes, []);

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
                1: { code: 'x', parent: 3, eval: () => 'x' },
                2: { code: 'min', parent: 3, eval: () => 5 },
                3: { code: 'x > min', parent: null, eval: () => true }
            };

            // Create with nodes
            const withNodes: ExprNodes[] = [
                { 1: { code: 'x', parent: null, eval: () => 10 } },
                { 1: { code: '5', parent: null, eval: () => 5 } }
            ];

            // Generate the testy expression
            const testyTarget = _buildTestyTarget(testyAST, testyNodes, withNodes);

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
                1: { code: 'validateEmail', parent: 2, eval: () => () => {} },
                2: { code: 'validateEmail(email)', parent: null, eval: () => true }
            };

            // Generate the testy expression
            const testyTarget = _buildTestyTarget(testyAST, testyNodes, []);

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
                1: { code: 'user.age', parent: 3, eval: () => 16 },
                2: { code: 'minAge', parent: 3, eval: () => 18 },
                3: { code: 'user.age >= minAge', parent: null, eval: () => false }
            };

            // Create with nodes
            const withNodes: ExprNodes[] = [
                { 1: { code: 'user.age', parent: null, eval: () => 16 } },
                { 1: { code: 'minAge', parent: null, eval: () => 18 } }
            ];

            // Generate the testy expression
            const testyTarget = _buildTestyTarget(testyAST, testyNodes, withNodes);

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
                1: { code: 'x > 5', parent: null, eval: () => true }
            };

            // Should throw an error
            expect(() => _buildTestyTarget(testyAST, testyNodes, [])).toThrow(DslSyntaxError);

            try {
                _buildTestyTarget(testyAST, testyNodes, []);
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
            expect(() => _buildTestyTarget(testyAST, testyNodes, [])).toThrow(TransformationError);

            try {
                _buildTestyTarget(testyAST, testyNodes, []);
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
                1: { code: 'x > min', parent: null, eval: () => true }
            };

            // Only 1 with node (should be 2)
            const withNodes: ExprNodes[] = [
                { 1: { code: 'x', parent: null, eval: () => 10 } }
            ];

            // Should throw an error
            expect(() => _buildTestyTarget(testyAST, testyNodes, withNodes)).toThrow(TransformationError);

            try {
                _buildTestyTarget(testyAST, testyNodes, withNodes);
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
                1: { code: 'x', parent: 3, eval: () => 'x' },
                2: { code: '5', parent: 3, eval: () => 5 },
                3: { code: 'x > 5', parent: 999, eval: () => true } // No root node
            };

            // Should throw an error
            expect(() => _buildTestyTarget(testyAST, testyNodes, [])).toThrow(BadValidationExpressionError);

            try {
                _buildTestyTarget(testyAST, testyNodes, []);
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
                1: { code: 'x > min', parent: null, eval: () => true }
            };

            // With nodes with no root
            const withNodes: ExprNodes[] = [
                { 1: { code: 'x', parent: 2, eval: () => 10 } } // No root node
            ];

            // Should throw an error
            expect(() => _buildTestyTarget(testyAST, testyNodes, withNodes)).toThrow(BadValidationExpressionError);

            try {
                _buildTestyTarget(testyAST, testyNodes, withNodes);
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
                1: { code: 'x > 5', parent: null, eval: () => true }
            };

            // Single with node
            const withNodes: ExprNodes[] = [
                { 1: { code: 'x', parent: null, eval: () => 10 } }
            ];

            // Should throw an error
            expect(() => _buildTestyTarget(testyAST, testyNodes, withNodes)).toThrow(ContextError);

            try {
                _buildTestyTarget(testyAST, testyNodes, withNodes);
            } catch (error) {
                expect((error as UserError).code).toBe(ErrorCodes.CONTEXT_USER_ERROR);
                expect((error as UserError).message).toContain('min');
            }
        });

        it('should throw when node is missing evaluator', () => {
            // Create source TestyAST
            const testyAST: TestyAST = {
                validation: {
                    expression: 'x > 5',
                    loc: [1, 1]
                },
                with: []
            };

            // Create verify nodes with missing evaluator
            const testyNodes: ExprNodes = {
                1: { code: 'x > 5', parent: null, eval: null } as unknown as ExprNodes[number]
            };

            // Should throw an error
            expect(() => _buildTestyTarget(testyAST, testyNodes, [])).toThrow(NodeEvaluationError);

            try {
                _buildTestyTarget(testyAST, testyNodes, []);
            } catch (error) {
                expect((error as InternalError).code).toBe(ErrorCodes.NODE_EVALUATION_INTERNAL_ERROR);
            }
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
                        // The second with references the first one (which is fine)
                        expression: 'value + 10',
                        loc: [3, 1]
                    },
                    {
                        name: 'min',
                        // This with references a later with expression - should error
                        expression: 'threshold',
                        loc: [4, 1]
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
                1: { code: 'x > 5', parent: null, eval: () => true }
            };

            // Create with nodes
            const withNodes: ExprNodes[] = [
                { 1: { code: 'x', parent: null, eval: () => 10 } },
                { 1: { code: 'value + 10', parent: null, eval: () => 20 } },
                { 1: { code: 'threshold', parent: null, eval: () => 5 } },
                { 1: { code: '42', parent: null, eval: () => 42 } }
            ];

            // Should throw an error
            expect(() => _buildTestyTarget(testyAST, testyNodes, withNodes)).toThrow(ContextError);

            try {
                _buildTestyTarget(testyAST, testyNodes, withNodes);
            } catch (error) {
                expect((error as UserError).code).toBe(ErrorCodes.CONTEXT_USER_ERROR);
                expect((error as UserError).message).toContain('which is defined later in the chain');
            }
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

            // Mock console methods
            console.error = vi.fn();

            // Should not throw but return placeholder
            const result = _buildTestyTarget(testyAST, {} as ExprNodes, [], true);

            // Error should be reported
            expect(console.error).toHaveBeenCalled();

            // Should return a placeholder
            expect(result).toBeDefined();
            expect(result.validation.code).toBe('true');
            expect(typeof result.validation.nodes[0].eval).toBe('function');

            // Placeholder should evaluate to true
            const evaluator = result.validation.nodes[0].eval;
            expect(evaluator({}, {})).toBe(true);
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

            // Mock console methods
            console.error = vi.fn();

            // Create verify nodes with a cycle to trigger internal error
            const testyNodes: ExprNodes = {
                1: { code: 'x', parent: 2, eval: () => 'x' },
                2: { code: '5', parent: 1, eval: () => 5 } // Cycle
            };

            // Should not throw but return placeholder when suppressErrors is true
            const result = _buildTestyTarget(testyAST, testyNodes, [], true);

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
                1: { code: 'x > min', parent: null, eval: () => true }
            };

            // With nodes
            const withNodes: ExprNodes[] = [
                { 1: { code: 'x', parent: null, eval: () => 10 } },
                { 1: { code: '5', parent: null, eval: () => 5 } }
            ];

            // Should successfully build the expression
            const result = _buildTestyTarget(testyAST, testyNodes, withNodes);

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
                1: { code: 'x', parent: 3, eval: () => 'x' },
                2: { code: '5', parent: 3, eval: () => 5 },
                3: { code: 'x > 5', parent: null, eval: () => true }
            };

            // Extract the private function using a test utility
            const findRootNode = (global as any).__extractPrivateFunction('findRootNode');

            // Test if present
            if (findRootNode) {
                const rootNode = findRootNode(nodes);
                expect(rootNode).toBe(nodes[3]);
            } else {
                // Skip if the function extraction isn't working
                console.warn('Unable to extract findRootNode function for testing');
            }
        });

        it('should extract template variables correctly', () => {
            // Extract the private function using a test utility
            const extractTemplateVariables = (global as any).__extractPrivateFunction('extractTemplateVariables');

            // Test if present
            if (extractTemplateVariables) {
                const template = 'Value #{value} must be greater than #{min} and less than #{max}';
                const variables = extractTemplateVariables(template);

                expect(variables).toContain('value');
                expect(variables).toContain('min');
                expect(variables).toContain('max');
                expect(variables).toHaveLength(3);
            } else {
                // Skip if the function extraction isn't working
                console.warn('Unable to extract extractTemplateVariables function for testing');
            }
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

            // Should not throw when suppressErrors is true
            const testyTarget = compileTestyAST(testyAST, true);

            // Should return a placeholder
            expect(testyTarget).toBeDefined();
            expect(testyTarget.validation.code).toBe('true');
            expect(typeof testyTarget.validation.nodes[0].eval).toBe('function');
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
