/**
 * Layer 4: TestyScript Generator Tests
 *
 * These tests verify the TestyScript generator's ability to:
 * 1. Convert TestyTarget to Babel AST nodes
 * 2. Generate __testy_validate function calls
 * 3. Handle various TestyTarget configurations
 */

import { describe, it, expect } from 'vitest';
import * as t from '@babel/types';
import { TestyTarget } from '@cmdr-dev/testy-core';
import { generateTestyScript } from './testy-script-generator.js';

describe('L4: TestyScript Generator', () => {
    describe('Basic Functionality', () => {
        it('should generate a __testy_validate call expression', () => {
            // Create a minimal TestyTarget
            const testyTarget: TestyTarget = {
                validation: {
                    code: 'x > 5',
                    loc: [1, 1],
                    nodes: {
                        1: {
                            code: 'x > 5',
                            parent: null,
                            nodeType: 'BinaryExpression',
                            meta: {
                                operator: '>'
                            }
                        }
                    }
                },
                with: []
            };

            // Generate the script
            const result = generateTestyScript(testyTarget, null);
            // console.log("Basic Functionality:")
            // console.dir(result, {depth:null})

            // Verify it's a call expression
            expect(result.type).toBe('CallExpression');
            expect((result as t.CallExpression).callee.type).toBe('Identifier');
            expect(((result as t.CallExpression).callee as t.Identifier).name).toBe('__testy_validate');
            expect((result as t.CallExpression).arguments.length).toBe(1);
        });

        it('should use the provided identifier if given', () => {
            // Create a minimal TestyTarget
            const testyTarget: TestyTarget = {
                validation: {
                    code: 'x > 5',
                    loc: [1, 1],
                    nodes: {
                        1: {
                            code: 'x > 5',
                            parent: null,
                            nodeType: 'BinaryExpression',
                            meta: {
                                operator: '>'
                            }
                        }
                    }
                },
                with: []
            };

            // Create a custom identifier
            const customId = t.identifier('customValidate');

            // Generate the script with custom identifier
            const result = generateTestyScript(testyTarget, customId);

            // Verify it uses the custom identifier
            expect(result.type).toBe('CallExpression');
            expect(((result as t.CallExpression).callee as t.Identifier).name).toBe('customValidate');
        });
    });

    describe('TestyTarget to AST Conversion', () => {
        it('should convert validation expression correctly', () => {
            // Create a TestyTarget with validation
            const testyTarget: TestyTarget = {
                validation: {
                    code: 'x > 5',
                    loc: [1, 1],
                    nodes: {
                        1: {
                            code: 'x',
                            parent: 3,
                            nodeType: 'Identifier',
                            meta: {}
                        },
                        2: {
                            code: '5',
                            parent: 3,
                            nodeType: 'NumericLiteral',
                            meta: {}
                        },
                        3: {
                            code: 'x > 5',
                            parent: null,
                            nodeType: 'BinaryExpression',
                            meta: {
                                operator: '>'
                            }
                        }
                    }
                },
                with: []
            };

            // Generate the script
            const result = generateTestyScript(testyTarget, null);

            // Ensure we have a CallExpression
            expect(result.type).toBe('CallExpression');

            // Get the object expression (first argument)
            const objExpr = (result as t.CallExpression).arguments[0] as t.ObjectExpression;

            // Find the validation property
            const testyProp = objExpr.properties.find(
                p => p.type === 'ObjectProperty' &&
                (p as t.ObjectProperty).key.type === 'Identifier' &&
                ((p as t.ObjectProperty).key as t.Identifier).name === 'testy'
            ) as t.ObjectProperty;

            expect(testyProp).toBeDefined();

            // Check the validation code
            const testyObj = testyProp.value as t.ObjectExpression;
            const codeProp = testyObj.properties.find(
                p => p.type === 'ObjectProperty' &&
                (p as t.ObjectProperty).key.type === 'Identifier' &&
                ((p as t.ObjectProperty).key as t.Identifier).name === 'code'
            ) as t.ObjectProperty;

            expect(codeProp).toBeDefined();
            expect((codeProp.value as t.StringLiteral).value).toBe('x > 5');
        });

        it('should convert with expressions correctly', () => {
            // Create a TestyTarget with with expressions
            const testyTarget: TestyTarget = {
                validation: {
                    code: 'x > min',
                    loc: [1, 1],
                    nodes: {
                        1: {
                            code: 'x > min',
                            parent: null,
                            nodeType: 'BinaryExpression',
                            meta: {
                                operator: '>'
                            }
                        }
                    }
                },
                with: [
                    {
                        name: 'x',
                        code: 'value',
                        loc: [2, 1],
                        nodes: {
                            1: {
                                code: 'value',
                                parent: null,
                                nodeType: 'Identifier',
                                meta: {}
                            }
                        }
                    },
                    {
                        name: 'min',
                        code: '5',
                        loc: [3, 1],
                        nodes: {
                            1: {
                                code: '5',
                                parent: null,
                                nodeType: 'NumericLiteral',
                                meta: {}
                            }
                        }
                    }
                ]
            };

            // Generate the script
            const result = generateTestyScript(testyTarget, null);

            // Ensure we have a CallExpression
            expect(result.type).toBe('CallExpression');

            // Get the object expression (first argument)
            const objExpr = (result as t.CallExpression).arguments[0] as t.ObjectExpression;

            // Find the with property
            const withProp = objExpr.properties.find(
                p => p.type === 'ObjectProperty' &&
                (p as t.ObjectProperty).key.type === 'Identifier' &&
                ((p as t.ObjectProperty).key as t.Identifier).name === 'with'
            ) as t.ObjectProperty;

            expect(withProp).toBeDefined();

            // Check the with array
            const withArray = withProp.value as t.ArrayExpression;
            expect(withArray.elements.length).toBe(2);

            // Check first with item
            const firstWith = withArray.elements[0] as t.ObjectExpression;
            const nameProp = firstWith.properties.find(
                p => p.type === 'ObjectProperty' &&
                (p as t.ObjectProperty).key.type === 'Identifier' &&
                ((p as t.ObjectProperty).key as t.Identifier).name === 'name'
            ) as t.ObjectProperty;

            expect(nameProp).toBeDefined();
            expect((nameProp.value as t.StringLiteral).value).toBe('x');
        });

        it('should include optional properties when present', () => {
            // Create a TestyTarget with all optional properties
            const testyTarget: TestyTarget = {
                validation: {
                    code: 'x > 5',
                    loc: [1, 1],
                    nodes: {
                        1: {
                            code: 'x > 5',
                            parent: null,
                            nodeType: 'BinaryExpression',
                            meta: {
                                operator: '>'
                            }
                        }
                    }
                },
                with: [],
                msg: {
                    template: 'Value must be greater than 5',
                    loc: [2, 1]
                },
                throws: {
                    errorType: 'ValidationError',
                    loc: [3, 1]
                },
                enabled: true
            };

            // Generate the script
            const result = generateTestyScript(testyTarget, null);

            // Ensure we have a CallExpression
            expect(result.type).toBe('CallExpression');

            // Get the object expression (first argument)
            const objExpr = (result as t.CallExpression).arguments[0] as t.ObjectExpression;

            // Check for msg property
            const msgProp = objExpr.properties.find(
                p => p.type === 'ObjectProperty' &&
                (p as t.ObjectProperty).key.type === 'Identifier' &&
                ((p as t.ObjectProperty).key as t.Identifier).name === 'msg'
            );
            expect(msgProp).toBeDefined();

            // Check for throws property
            const throwsProp = objExpr.properties.find(
                p => p.type === 'ObjectProperty' &&
                (p as t.ObjectProperty).key.type === 'Identifier' &&
                ((p as t.ObjectProperty).key as t.Identifier).name === 'throws'
            );
            expect(throwsProp).toBeDefined();

            // Check for enabled property
            const enabledProp = objExpr.properties.find(
                p => p.type === 'ObjectProperty' &&
                (p as t.ObjectProperty).key.type === 'Identifier' &&
                ((p as t.ObjectProperty).key as t.Identifier).name === 'enabled'
            );
            expect(enabledProp).toBeDefined();
        });
    });

    describe('Debug Metadata Exclusion', () => {
        it('should exclude debug metadata from the final script', () => {
            // Create a TestyTarget with debug metadata
            const testyTarget: TestyTarget = {
                validation: {
                    code: 'x > 5',
                    loc: [1, 1],
                    nodes: {
                        1: {
                            code: 'x > 5',
                            parent: null,
                            nodeType: 'BinaryExpression',
                            meta: {
                                operator: '>'
                            },
                            absLoc: {
                                start: { line: 1, column: 0 },
                                end: { line: 1, column: 5 }
                            }
                        }
                    }
                },
                with: []
            };

            // Generate the script
            const result = generateTestyScript(testyTarget, null);

            // Ensure we have a CallExpression
            expect(result.type).toBe('CallExpression');

            // Get the object expression (first argument)
            const objExpr = (result as t.CallExpression).arguments[0] as t.ObjectExpression;

            // Find the testy property
            const testyProp = objExpr.properties.find(
                p => p.type === 'ObjectProperty' &&
                (p as t.ObjectProperty).key.type === 'Identifier' &&
                ((p as t.ObjectProperty).key as t.Identifier).name === 'testy'
            ) as t.ObjectProperty;

            // Get the nodes property
            const testyObj = testyProp.value as t.ObjectExpression;
            const nodesProp = testyObj.properties.find(
                p => p.type === 'ObjectProperty' &&
                (p as t.ObjectProperty).key.type === 'Identifier' &&
                ((p as t.ObjectProperty).key as t.Identifier).name === 'nodes'
            ) as t.ObjectProperty;

            const nodesObj = nodesProp.value as t.ObjectExpression;
            const node1Prop = nodesObj.properties.find(
                p => p.type === 'ObjectProperty' &&
                (p as t.ObjectProperty).key.type === 'NumericLiteral' &&
                ((p as t.ObjectProperty).key as t.NumericLiteral).value === 1
            ) as t.ObjectProperty;

            // The node should be a tuple [parent, loc, eval]
            const nodeTuple = node1Prop.value as t.ArrayExpression;

            // Verify it's a tuple with exactly 3 elements
            expect(nodeTuple.elements.length).toBe(3);

            // First element should be parent (null)
            expect(nodeTuple.elements[0]?.type).toBe('NullLiteral');

            // Second element should be loc (null in this case)
            expect(nodeTuple.elements[1]?.type).toBe('NullLiteral');

            // Third element should be eval function
            expect(nodeTuple.elements[2]?.type).toBe('ArrowFunctionExpression');

            // Verify debug metadata is not present in the tuple
            // The tuple should not contain code, nodeType, absLoc, or meta
            const tupleString = JSON.stringify(nodeTuple);
            expect(tupleString).not.toContain('code');
            expect(tupleString).not.toContain('nodeType');
            expect(tupleString).not.toContain('absLoc');
            expect(tupleString).not.toContain('meta');
        });
    });
});
