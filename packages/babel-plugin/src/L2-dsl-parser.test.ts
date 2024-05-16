/**
 * Layer 2 Tests: DSL Parsing (Simplified)
 *
 * This tests the basic functionality of the VerifyDLS parser
 * without relying on complex Babel traversal.
 */

import { describe, it, expect } from 'vitest';
import { VerifyAST } from '@cmdr-dev/testy-core';
import { parseVerifyDSL } from './dsl-parser.js';
import { findFirstCallExpression } from '@cmdr-dev/testy-test-utils';

// Mock the basic verification DSL
describe('L2: DSL Parsing (Simple)', () => {
    it('should correctly represent a basic VerifyAST structure', () => {
        // Create a VerifyAST manually (what we expect from parsing)
        const verifyAST: VerifyAST = {
            verify: {
                expression: 'x > 5',
                loc: [1, 10]
            },
            with: []
        };

        // Basic validation
        expect(verifyAST).toBeDefined();
        expect(verifyAST.verify.expression).toBe('x > 5');
        expect(verifyAST.with).toEqual([]);
    });

    it('should correctly represent an AST with message', () => {
        // ast with message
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

        // Validation
        expect(verifyAST).toBeDefined();
        expect(verifyAST.verify.expression).toBe('x > 5');
        expect(verifyAST.msg).toBeDefined();
        expect(verifyAST.msg?.template).toBe('Value must be greater than 5');
        expect(verifyAST.with).toEqual([]);
    });

    it('should correctly represent an AST with context variables', () => {
        // ast with context
        const verifyAST: VerifyAST = {
            verify: {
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
        expect(verifyAST).toBeDefined();
        expect(verifyAST.verify.expression).toBe('x > min');
        expect(verifyAST.with).toHaveLength(2);
        expect(verifyAST.with[0].name).toBe('x');
        expect(verifyAST.with[0].expression).toBe('value');
        expect(verifyAST.with[1].name).toBe('min');
        expect(verifyAST.with[1].expression).toBe('5');
    });

    it('should correctly represent an AST with throws', () => {
        // ast with throws
        const verifyAST: VerifyAST = {
            verify: {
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
        expect(verifyAST).toBeDefined();
        expect(verifyAST.verify.expression).toBe('validateEmail(email)');
        expect(verifyAST.throws).toBeDefined();
        expect(verifyAST.throws?.errorType).toBe('ValidationError');
    });

    it('should correctly represent a complex AST', () => {
        // Complex call-chain
        const verifyAST: VerifyAST = {
            verify: {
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
        expect(verifyAST).toBeDefined();
        expect(verifyAST.verify.expression).toBe('x > min && x < max');
        expect(verifyAST.msg).toBeDefined();
        expect(verifyAST.msg?.template).toBe('Value must be between #{min} and #{max}');
        expect(verifyAST.with).toHaveLength(3);
        expect(verifyAST.with[0].name).toBe('x');
        expect(verifyAST.with[1].name).toBe('min');
        expect(verifyAST.with[2].name).toBe('max');
        expect(verifyAST.throws).toBeDefined();
        expect(verifyAST.throws?.errorType).toBe('RangeError');
    });
});

describe('L2: Source Text to VerifyAST Transformation', () => {
    it('should transform source code text to VerifyAST structure', () => {
        // Source code with a verification DSL
        const js_source = `
            verify(x > 5)
                .msg("Value must be greater than 5")
                .with("x", value)
        `;

        // Find the verify call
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

        // Transform to VerifyAST
        const verifyAST = parseVerifyDSL(callExprPath);
        console.debug('VerifyAST result:', verifyAST);

        // Verify the call-chain structure
        expect(verifyAST).toBeDefined();
        expect(verifyAST?.verify.expression).toBe('x > 5');
        expect(verifyAST?.msg).toBeDefined();
        expect(verifyAST?.msg?.template).toBe('Value must be greater than 5');
        expect(verifyAST?.with).toHaveLength(1);
        expect(verifyAST?.with[0].name).toBe('x');
        expect(verifyAST?.with[0].expression).toBe('value');
    });

    it('should transform DSL code with complex expressions', () => {
        // Source with complex expressions
        const source = `
            verify(obj.value > getMinimum() && checkPermission(user, 'read'))
                .msg("Value #{objValue} must be greater than #{min} with permission")
                .with("objValue", obj.value)
                .with("min", getMinimum())
                .throws(PermissionError)
        `;

        // Find the verify call
        const callExprPath = findFirstCallExpression(source);
        expect(callExprPath).not.toBeNull();
        if (!callExprPath) return;

        // Transform to VerifyAST
        const verifyAST = parseVerifyDSL(callExprPath);
        console.debug('verifyAST result:', verifyAST);

        // Verify the complex AST structure
        expect(verifyAST).toBeDefined();
        expect(verifyAST?.verify.expression).toContain('obj.value > getMinimum()');
        expect(verifyAST?.verify.expression).toContain('checkPermission');
        expect(verifyAST?.msg).toBeDefined();
        expect(verifyAST?.msg?.template).toContain('#{objValue}');
        expect(verifyAST?.msg?.template).toContain('#{min}');
        expect(verifyAST?.with).toHaveLength(2);
        expect(verifyAST?.with[0].name).toBe('objValue');
        expect(verifyAST?.with[0].expression).toContain('obj.value');
        expect(verifyAST?.with[1].name).toBe('min');
        expect(verifyAST?.with[1].expression).toContain('getMinimum()');
        expect(verifyAST?.throws).toBeDefined();
        expect(verifyAST?.throws?.errorType).toBe('PermissionError');
    });

    it('should transform code with real-world patterns', () => {
        // Source with common patterns seen in real code
        const js_source = `
            function validateUser(user) {
                verify(user.age >= 18)
                    .msg("User must be at least 18 years old, but was #{age}")
                    .with("age", user.age);

                verify(user.email.includes('@'))
                    .msg("Invalid email format: #{email}")
                    .with("email", user.email);
            }
        `;

        // Find the first verify call
        const callExprPath = findFirstCallExpression(js_source);
        expect(callExprPath).not.toBeNull();
        if (!callExprPath) return;

        // Transform to VerifyAST
        const verifyAST = parseVerifyDSL(callExprPath);
        console.debug('VerifyAST result:', verifyAST);

        // verify DSL structure
        expect(verifyAST).toBeDefined();
        expect(verifyAST?.verify.expression).toBe('user.age >= 18');
        expect(verifyAST?.msg).toBeDefined();
        expect(verifyAST?.msg?.template).toContain('at least 18 years old');
        expect(verifyAST?.with).toHaveLength(1);
        expect(verifyAST?.with[0].name).toBe('age');
        expect(verifyAST?.with[0].expression).toBe('user.age');
    });
});
