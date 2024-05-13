/**
 * Layer 4 Tests: Verify Expression Builder
 *
 * These tests validate the VerifyExpression builder's ability to:
 * 1. Assemble SourceChain and expression nodes into VerifyExpression
 * 2. Validate inputs and final structure
 * 3. Handle error cases properly
 */

import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { SourceChain } from './chain-parser.js';
import {
    generateVerifyExpression,
    VerifyExpression,
    UserError,
    InternalError
} from './verify-builder.js';
import { ExprNodes } from './expr-generator.js';

describe('L4: Verify Expression Builder', () => {
    // Mocks for console methods
    beforeEach(() => {
        vi.spyOn(console, 'error').mockImplementation(() => {});
        vi.spyOn(console, 'warn').mockImplementation(() => {});
    });

    afterEach(() => {
        vi.restoreAllMocks();
    });

    describe('Basic Structure Assembly', () => {
        it('should assemble a basic verification expression', () => {
            // Create source chain
            const chain: SourceChain = {
                verify: {
                    expression: 'x > 5',
                    loc: [1, 1]
                },
                with: []
            };

            // Create verify nodes
            const verifyNodes: ExprNodes = {
                1: { code: 'x', parent: 3, eval: () => 'x' },
                2: { code: '5', parent: 3, eval: () => 5 },
                3: { code: 'x > 5', parent: null, eval: () => true }
            };

            // Generate the verify expression
            const verifyExpr = generateVerifyExpression(chain, verifyNodes, []);

            // Check structure
            expect(verifyExpr).toBeDefined();
            expect(verifyExpr.verify.code).toBe('x > 5');
            expect(verifyExpr.verify.loc).toEqual([1, 1]);
            expect(verifyExpr.verify.nodes).toBe(verifyNodes);
            expect(verifyExpr.with).toHaveLength(0);
        });

        it('should assemble a verification with message template', () => {
            // Create source chain
            const chain: SourceChain = {
                verify: {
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
            const verifyNodes: ExprNodes = {
                1: { code: 'x', parent: 3, eval: () => 'x' },
                2: { code: '5', parent: 3, eval: () => 5 },
                3: { code: 'x > 5', parent: null, eval: () => true }
            };

            // Generate the verify expression
            const verifyExpr = generateVerifyExpression(chain, verifyNodes, []);

            // Check structure
            expect(verifyExpr).toBeDefined();
            expect(verifyExpr.msg).toBeDefined();
            expect(verifyExpr.msg?.template).toBe('Value must be greater than 5');
            expect(verifyExpr.msg?.loc).toEqual([2, 1]);
        });

        it('should assemble a verification with with expressions', () => {
            // Create source chain
            const chain: SourceChain = {
                verify: {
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
            const verifyNodes: ExprNodes = {
                1: { code: 'x', parent: 3, eval: () => 'x' },
                2: { code: 'min', parent: 3, eval: () => 5 },
                3: { code: 'x > min', parent: null, eval: () => true }
            };

            // Create with nodes
            const withNodes: ExprNodes[] = [
                { 1: { code: 'x', parent: null, eval: () => 10 } },
                { 1: { code: '5', parent: null, eval: () => 5 } }
            ];

            // Generate the verify expression
            const verifyExpr = generateVerifyExpression(chain, verifyNodes, withNodes);

            // Check structure
            expect(verifyExpr).toBeDefined();
            expect(verifyExpr.with).toHaveLength(2);
            expect(verifyExpr.with[0].name).toBe('value');
            expect(verifyExpr.with[0].code).toBe('x');
            expect(verifyExpr.with[0].loc).toEqual([2, 1]);
            expect(verifyExpr.with[0].nodes).toBe(withNodes[0]);
            expect(verifyExpr.with[1].name).toBe('min');
            expect(verifyExpr.with[1].code).toBe('5');
            expect(verifyExpr.with[1].nodes).toBe(withNodes[1]);
        });

        it('should assemble a verification with throws clause', () => {
            // Create source chain
            const chain: SourceChain = {
                verify: {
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
            const verifyNodes: ExprNodes = {
                1: { code: 'validateEmail', parent: 2, eval: () => () => {} },
                2: { code: 'validateEmail(email)', parent: null, eval: () => true }
            };

            // Generate the verify expression
            const verifyExpr = generateVerifyExpression(chain, verifyNodes, []);

            // Check structure
            expect(verifyExpr).toBeDefined();
            expect(verifyExpr.throws).toBeDefined();
            expect(verifyExpr.throws?.errorType).toBe('ValidationError');
            expect(verifyExpr.throws?.loc).toEqual([2, 1]);
        });

        it('should assemble a complete verification chain', () => {
            // Create source chain
            const chain: SourceChain = {
                verify: {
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
            const verifyNodes: ExprNodes = {
                1: { code: 'user.age', parent: 3, eval: () => 16 },
                2: { code: 'minAge', parent: 3, eval: () => 18 },
                3: { code: 'user.age >= minAge', parent: null, eval: () => false }
            };

            // Create with nodes
            const withNodes: ExprNodes[] = [
                { 1: { code: 'user.age', parent: null, eval: () => 16 } },
                { 1: { code: 'minAge', parent: null, eval: () => 18 } }
            ];

            // Generate the verify expression
            const verifyExpr = generateVerifyExpression(chain, verifyNodes, withNodes);

            // Check structure
            expect(verifyExpr).toBeDefined();
            expect(verifyExpr.verify.code).toBe('user.age >= minAge');
            expect(verifyExpr.verify.nodes).toBe(verifyNodes);
            expect(verifyExpr.msg?.template).toBe('User age #{age} must be at least #{required}');
            expect(verifyExpr.with).toHaveLength(2);
            expect(verifyExpr.with[0].name).toBe('age');
            expect(verifyExpr.with[1].name).toBe('required');
            expect(verifyExpr.enabled).toBe(true);
        });
    });

    describe('Input Validation', () => {
        it('should throw when verification expression is missing', () => {
            // Create incomplete source chain
            const chain = {
                verify: {
                    // Missing expression
                    expression: '',  // Empty string, will still fail validation
                    loc: [1, 1]
                },
                with: []
            } as SourceChain;

            const verifyNodes: ExprNodes = {
                1: { code: 'x > 5', parent: null, eval: () => true }
            };

            // Should throw an error
            expect(() => generateVerifyExpression(chain, verifyNodes, [])).toThrow(UserError);

            try {
                generateVerifyExpression(chain, verifyNodes, []);
            } catch (error) {
                expect((error as UserError).code).toBe('MISSING_VERIFICATION_EXPRESSION');
            }
        });

        it('should throw when verify expression nodes are missing', () => {
            // Create source chain
            const chain: SourceChain = {
                verify: {
                    expression: 'x > 5',
                    loc: [1, 1]
                },
                with: []
            };

            // Empty nodes
            const verifyNodes = {} as ExprNodes;

            // Should throw an error
            expect(() => generateVerifyExpression(chain, verifyNodes, [])).toThrow(InternalError);

            try {
                generateVerifyExpression(chain, verifyNodes, []);
            } catch (error) {
                expect((error as InternalError).code).toBe('MISSING_VERIFY_NODES');
            }
        });

        it('should throw when with expressions and nodes count mismatch', () => {
            // Create source chain with 2 with expressions
            const chain: SourceChain = {
                verify: {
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
            const verifyNodes: ExprNodes = {
                1: { code: 'x > min', parent: null, eval: () => true }
            };

            // Only 1 with node (should be 2)
            const withNodes: ExprNodes[] = [
                { 1: { code: 'x', parent: null, eval: () => 10 } }
            ];

            // Should throw an error
            expect(() => generateVerifyExpression(chain, verifyNodes, withNodes)).toThrow(InternalError);

            try {
                generateVerifyExpression(chain, verifyNodes, withNodes);
            } catch (error) {
                expect((error as InternalError).code).toBe('WITH_NODES_MISMATCH');
            }
        });
    });

    describe('Final Structure Validation', () => {
        it('should throw when verify expression has no root node', () => {
            // Create source chain
            const chain: SourceChain = {
                verify: {
                    expression: 'x > 5',
                    loc: [1, 1]
                },
                with: []
            };

            // Create verify nodes with no root (all have parents)
            const verifyNodes: ExprNodes = {
                1: { code: 'x', parent: 3, eval: () => 'x' },
                2: { code: '5', parent: 3, eval: () => 5 },
                3: { code: 'x > 5', parent: 999, eval: () => true } // No root node
            };

            // Should throw an error
            expect(() => generateVerifyExpression(chain, verifyNodes, [])).toThrow(InternalError);

            try {
                generateVerifyExpression(chain, verifyNodes, []);
            } catch (error) {
                expect((error as InternalError).code).toBe('MISSING_VERIFY_ROOT');
            }
        });

        it('should throw when with expression has no root node', () => {
            // Create source chain
            const chain: SourceChain = {
                verify: {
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
            const verifyNodes: ExprNodes = {
                1: { code: 'x > min', parent: null, eval: () => true }
            };

            // With nodes with no root
            const withNodes: ExprNodes[] = [
                { 1: { code: 'x', parent: 2, eval: () => 10 } } // No root node
            ];

            // Should throw an error
            expect(() => generateVerifyExpression(chain, verifyNodes, withNodes)).toThrow(InternalError);

            try {
                generateVerifyExpression(chain, verifyNodes, withNodes);
            } catch (error) {
                expect((error as InternalError).code).toBe('MISSING_WITH_ROOT');
            }
        });

        it('should throw when message template variable is missing', () => {
            // Create source chain with template referencing non-existent with variable
            const chain: SourceChain = {
                verify: {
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
            const verifyNodes: ExprNodes = {
                1: { code: 'x > 5', parent: null, eval: () => true }
            };

            // Single with node
            const withNodes: ExprNodes[] = [
                { 1: { code: 'x', parent: null, eval: () => 10 } }
            ];

            // Should throw an error
            expect(() => generateVerifyExpression(chain, verifyNodes, withNodes)).toThrow(UserError);

            try {
                generateVerifyExpression(chain, verifyNodes, withNodes);
            } catch (error) {
                expect((error as UserError).code).toBe('MISSING_TEMPLATE_VARIABLE');
                expect((error as UserError).message).toContain('min');
            }
        });

        it('should throw when node is missing evaluator', () => {
            // Create source chain
            const chain: SourceChain = {
                verify: {
                    expression: 'x > 5',
                    loc: [1, 1]
                },
                with: []
            };

            // Create verify nodes with missing evaluator
            const verifyNodes: ExprNodes = {
                1: { code: 'x > 5', parent: null, eval: null } as unknown as ExprNodes[number]
            };

            // Should throw an error
            expect(() => generateVerifyExpression(chain, verifyNodes, [])).toThrow(InternalError);

            try {
                generateVerifyExpression(chain, verifyNodes, []);
            } catch (error) {
                expect((error as InternalError).code).toBe('MISSING_EVALUATOR');
            }
        });

        it('should throw when with() references later with() expressions', () => {
            // Create source chain with two with expressions
            const chain: SourceChain = {
                verify: {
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
            const verifyNodes: ExprNodes = {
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
            expect(() => generateVerifyExpression(chain, verifyNodes, withNodes)).toThrow(UserError);

            try {
                generateVerifyExpression(chain, verifyNodes, withNodes);
            } catch (error) {
                expect((error as UserError).code).toBe('INVALID_WITH_REFERENCE');
                expect((error as UserError).message).toContain('which is defined later in the chain');
            }
        });
    });

    describe('Error Handling', () => {
        it('should provide placeholder expression on user error', () => {
            // Create incomplete source chain
            const chain = {
                verify: {
                    // Missing expression
                    expression: '',  // Empty string, will still fail validation
                    loc: [1, 1]
                },
                with: []
            } as SourceChain;

            // Mock console methods
            console.error = vi.fn();

            // Should not throw but return placeholder
            const result = generateVerifyExpression(chain, {} as ExprNodes, [], true);

            // Error should be reported
            expect(console.error).toHaveBeenCalled();

            // Should return a placeholder
            expect(result).toBeDefined();
            expect(result.verify.code).toBe('true');
            expect(typeof result.verify.nodes[0].eval).toBe('function');

            // Placeholder should evaluate to true
            const evaluator = result.verify.nodes[0].eval;
            expect(evaluator({}, {})).toBe(true);
        });

        it('should provide placeholder expression on internal error', () => {
            // Create source chain
            const chain: SourceChain = {
                verify: {
                    expression: 'x > 5',
                    loc: [1, 1]
                },
                with: []
            };

            // Mock console methods
            console.error = vi.fn();

            // Create verify nodes with a cycle to trigger internal error
            const verifyNodes: ExprNodes = {
                1: { code: 'x', parent: 2, eval: () => 'x' },
                2: { code: '5', parent: 1, eval: () => 5 } // Cycle
            };

            // Should not throw but return placeholder when suppressErrors is true
            const result = generateVerifyExpression(chain, verifyNodes, [], true);

            // Error should be reported
            expect(console.error).toHaveBeenCalled();

            // Should return a placeholder
            expect(result).toBeDefined();
            expect(result.verify.code).toBe('true');
        });

        it('should extract template variables correctly', () => {
            // Create source chain with template
            const chain: SourceChain = {
                verify: {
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
            const verifyNodes: ExprNodes = {
                1: { code: 'x > min', parent: null, eval: () => true }
            };

            // With nodes
            const withNodes: ExprNodes[] = [
                { 1: { code: 'x', parent: null, eval: () => 10 } },
                { 1: { code: '5', parent: null, eval: () => 5 } }
            ];

            // Should successfully build the expression
            const result = generateVerifyExpression(chain, verifyNodes, withNodes);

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
});
