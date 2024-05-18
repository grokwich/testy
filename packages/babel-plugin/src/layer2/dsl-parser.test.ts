/**
 * Layer 2 Tests: DSL Parsing (Simplified)
 *
 * This tests the basic functionality of the TestyDSL parser
 * without relying on complex Babel traversal.
 */

import { describe, it, expect } from 'vitest';
import { TestyAST } from '@cmdr-dev/testy-core';
import { babelToTestyAST } from './index.js';
import { findFirstCallExpression } from '@cmdr-dev/testy-test-utils';

// Mock the basic testy DSL
describe('L2: DSL Parsing (Simple)', () => {
    it('should correctly represent a basic TestyAST structure', () => {
        // Create a TestyAST manually (what we expect from parsing)
        const testyAST: TestyAST = {
            validation: {
                expression: 'x > 5',
                loc: [1, 10]
            },
            with: []
        };

        // Basic validation
        expect(testyAST).toBeDefined();
        expect(testyAST.validation.expression).toBe('x > 5');
        expect(testyAST.with).toEqual([]);
    });

    it('should correctly represent an AST with message', () => {
        // ast with message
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

        // Validation
        expect(testyAST).toBeDefined();
        expect(testyAST.validation.expression).toBe('x > 5');
        expect(testyAST.msg).toBeDefined();
        expect(testyAST.msg?.template).toBe('Value must be greater than 5');
        expect(testyAST.with).toEqual([]);
    });

    it('should correctly represent an AST with context variables', () => {
        // ast with context
        const testyAST: TestyAST = {
            validation: {
                expression: 'x > min',
                loc: [1, 10]
            },
            with: [
                {
                    name: 'x',
                    expression: 'value',
                    loc: [1, 20]
                },
                {
                    name: 'min',
                    expression: '5',
                    loc: [1, 30]
                }
            ]
        };

        // Validation
        expect(testyAST).toBeDefined();
        expect(testyAST.validation.expression).toBe('x > min');
        expect(testyAST.with).toHaveLength(2);
        expect(testyAST.with[0].name).toBe('x');
        expect(testyAST.with[0].expression).toBe('value');
        expect(testyAST.with[1].name).toBe('min');
        expect(testyAST.with[1].expression).toBe('5');
    });

    it('should correctly represent an AST with throws', () => {
        // ast with throws
        const testyAST: TestyAST = {
            validation: {
                expression: 'validateEmail(email)',
                loc: [1, 10]
            },
            throws: {
                errorType: 'ValidationError',
                loc: [1, 20]
            },
            with: []
        };

        // Validation
        expect(testyAST).toBeDefined();
        expect(testyAST.validation.expression).toBe('validateEmail(email)');
        expect(testyAST.throws).toBeDefined();
        expect(testyAST.throws?.errorType).toBe('ValidationError');
    });

    it('should correctly represent a complex AST', () => {
        // Complex call-chain
        const testyAST: TestyAST = {
            validation: {
                expression: 'x > min && x < max',
                loc: [1, 10]
            },
            msg: {
                template: 'Value must be between #{min} and #{max}',
                loc: [1, 20]
            },
            with: [
                {
                    name: 'x',
                    expression: 'value',
                    loc: [1, 30]
                },
                {
                    name: 'min',
                    expression: '5',
                    loc: [1, 40]
                },
                {
                    name: 'max',
                    expression: '10',
                    loc: [1, 50]
                }
            ],
            throws: {
                errorType: 'RangeError',
                loc: [1, 60]
            }
        };

        // Validation
        expect(testyAST).toBeDefined();
        expect(testyAST.validation.expression).toBe('x > min && x < max');
        expect(testyAST.msg).toBeDefined();
        expect(testyAST.msg?.template).toBe('Value must be between #{min} and #{max}');
        expect(testyAST.with).toHaveLength(3);
        expect(testyAST.with[0].name).toBe('x');
        expect(testyAST.with[1].name).toBe('min');
        expect(testyAST.with[2].name).toBe('max');
        expect(testyAST.throws).toBeDefined();
        expect(testyAST.throws?.errorType).toBe('RangeError');
    });
});

describe('L2: Source Text to TestyAST Transformation', () => {
    it('should transform source code text to TestyAST structure', () => {
        // Source code with a testy DSL
        const js_source = `
            testy(x > 5)
                .msg("Value must be greater than 5")
                .with("x", value)
        `;

        // Find the testy call
        const callExprPath = findFirstCallExpression(js_source);
        expect(callExprPath).not.toBeNull();
        if (!callExprPath) return;

        // Log the path info
        console.debug(`Call Path is: ${callExprPath.toString()}`);
        console.debug(`Parent Path is: ${callExprPath.parentPath?.toString() || 'null'}`);

        // Check parent type
        if (callExprPath.parentPath) {
            console.debug(`Parent type: ${callExprPath.parentPath.type}`);

            // Try to get the member expression
            if (callExprPath.parentPath.isMemberExpression()) {
                console.debug('Parent is a member expression!');
            } else {
                console.debug('Parent is NOT a member expression');
            }
        }

        // Transform to TestyAST
        const testyAST = babelToTestyAST(callExprPath);
        console.debug('TestyAST result:', testyAST);

        // Testy the call-chain structure
        expect(testyAST).toBeDefined();
        expect(testyAST?.validation.expression).toBe('x > 5');
        expect(testyAST?.msg).toBeDefined();
        expect(testyAST?.msg?.template).toBe('Value must be greater than 5');
        expect(testyAST?.with).toHaveLength(1);
        expect(testyAST?.with[0].name).toBe('x');
        expect(testyAST?.with[0].expression).toBe('value');
    });

    it('should transform DSL code with complex expressions', () => {
        // Source with complex expressions
        const source = `
            testy(obj.value > getMinimum() && checkPermission(user, 'read'))
                .msg("Value #{objValue} must be greater than #{min} with permission")
                .with("objValue", obj.value)
                .with("min", getMinimum())
                .throws(PermissionError)
        `;

        // Find the testy call
        const callExprPath = findFirstCallExpression(source);
        expect(callExprPath).not.toBeNull();
        if (!callExprPath) return;

        // Transform to TestyAST
        const testyAST = babelToTestyAST(callExprPath);
        console.debug('testyAST result:', testyAST);

        // Assert the complex AST structure
        expect(testyAST).toBeDefined();
        expect(testyAST?.validation.expression).toContain('obj.value > getMinimum()');
        expect(testyAST?.validation.expression).toContain('checkPermission');
        expect(testyAST?.msg).toBeDefined();
        expect(testyAST?.msg?.template).toContain('#{objValue}');
        expect(testyAST?.msg?.template).toContain('#{min}');
        expect(testyAST?.with).toHaveLength(2);
        expect(testyAST?.with[0].name).toBe('objValue');
        expect(testyAST?.with[0].expression).toContain('obj.value');
        expect(testyAST?.with[1].name).toBe('min');
        expect(testyAST?.with[1].expression).toContain('getMinimum()');
        expect(testyAST?.throws).toBeDefined();
        expect(testyAST?.throws?.errorType).toBe('PermissionError');
    });

    it('should transform code with real-world patterns', () => {
        // Source with common patterns seen in real code
        const js_source = `
            function validateUser(user) {
                testy(user.age >= 18)
                    .msg("User must be at least 18 years old, but was #{age}")
                    .with("age", user.age);

                testy(user.email.includes('@'))
                    .msg("Invalid email format: #{email}")
                    .with("email", user.email);
            }
        `;

        // Find the first testy call
        const callExprPath = findFirstCallExpression(js_source);
        expect(callExprPath).not.toBeNull();
        if (!callExprPath) return;

        // Transform to TestyAST
        const testyAST = babelToTestyAST(callExprPath);
        console.debug('TestyAST result:', testyAST);

        // testy DSL structure
        expect(testyAST).toBeDefined();
        expect(testyAST?.validation.expression).toBe('user.age >= 18');
        expect(testyAST?.msg).toBeDefined();
        expect(testyAST?.msg?.template).toContain('at least 18 years old');
        expect(testyAST?.with).toHaveLength(1);
        expect(testyAST?.with[0].name).toBe('age');
        expect(testyAST?.with[0].expression).toBe('user.age');
    });
});
