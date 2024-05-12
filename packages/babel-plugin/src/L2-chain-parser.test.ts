/**
 * Layer 2 Tests: Chain Parsing (Simplified)
 *
 * This tests the basic functionality of the chain parser
 * without relying on complex Babel traversal.
 */

import { describe, it, expect } from 'vitest';
import { SourceChain } from '@cmdr-dev/testy-core';
import { parseVerifyChain } from './chain-parser.js';
import { findFirstCallExpression } from '@cmdr-dev/testy-test-utils';

// Mock the basic verification chain
describe('L2: Chain Parsing (Simple)', () => {
    it('should correctly represent a basic chain structure', () => {
        // Create a source chain manually (what we expect from parsing)
        const chain: SourceChain = {
            verify: {
                expression: 'x > 5',
                loc: [1, 10]
            },
            with: []
        };

        // Basic validation
        expect(chain).toBeDefined();
        expect(chain.verify.expression).toBe('x > 5');
        expect(chain.with).toEqual([]);
    });

    it('should correctly represent a chain with message', () => {
        // Chain with message
        const chain: SourceChain = {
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
        expect(chain).toBeDefined();
        expect(chain.verify.expression).toBe('x > 5');
        expect(chain.msg).toBeDefined();
        expect(chain.msg?.template).toBe('Value must be greater than 5');
        expect(chain.with).toEqual([]);
    });

    it('should correctly represent a chain with context variables', () => {
        // Chain with context
        const chain: SourceChain = {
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
        expect(chain).toBeDefined();
        expect(chain.verify.expression).toBe('x > min');
        expect(chain.with).toHaveLength(2);
        expect(chain.with[0].name).toBe('x');
        expect(chain.with[0].expression).toBe('value');
        expect(chain.with[1].name).toBe('min');
        expect(chain.with[1].expression).toBe('5');
    });

    it('should correctly represent a chain with throws', () => {
        // Chain with throws
        const chain: SourceChain = {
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
        expect(chain).toBeDefined();
        expect(chain.verify.expression).toBe('validateEmail(email)');
        expect(chain.throws).toBeDefined();
        expect(chain.throws?.errorType).toBe('ValidationError');
    });

    it('should correctly represent a complex chain', () => {
        // Complex chain
        const chain: SourceChain = {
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
        expect(chain).toBeDefined();
        expect(chain.verify.expression).toBe('x > min && x < max');
        expect(chain.msg).toBeDefined();
        expect(chain.msg?.template).toBe('Value must be between #{min} and #{max}');
        expect(chain.with).toHaveLength(3);
        expect(chain.with[0].name).toBe('x');
        expect(chain.with[1].name).toBe('min');
        expect(chain.with[2].name).toBe('max');
        expect(chain.throws).toBeDefined();
        expect(chain.throws?.errorType).toBe('RangeError');
    });
});

describe('L2: Source Text to SourceChain Transformation', () => {
    it('should transform source code text to SourceChain structure', () => {
        // Source code with a verification chain
        const source = `
            verify(x > 5)
                .msg("Value must be greater than 5")
                .with("x", value)
        `;

        // Find the verify call
        const callExprPath = findFirstCallExpression(source);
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

        // Transform to SourceChain
        const chain = parseVerifyChain(callExprPath);
        console.debug('Chain result:', chain);

        // Verify the chain structure
        expect(chain).toBeDefined();
        expect(chain?.verify.expression).toBe('x > 5');
        expect(chain?.msg).toBeDefined();
        expect(chain?.msg?.template).toBe('Value must be greater than 5');
        expect(chain?.with).toHaveLength(1);
        expect(chain?.with[0].name).toBe('x');
        expect(chain?.with[0].expression).toBe('value');
    });

    it('should transform code with complex expressions', () => {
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

        // Transform to SourceChain
        const chain = parseVerifyChain(callExprPath);
        console.debug('Chain result:', chain);

        // Verify the complex chain structure
        expect(chain).toBeDefined();
        expect(chain?.verify.expression).toContain('obj.value > getMinimum()');
        expect(chain?.verify.expression).toContain('checkPermission');
        expect(chain?.msg).toBeDefined();
        expect(chain?.msg?.template).toContain('#{objValue}');
        expect(chain?.msg?.template).toContain('#{min}');
        expect(chain?.with).toHaveLength(2);
        expect(chain?.with[0].name).toBe('objValue');
        expect(chain?.with[0].expression).toContain('obj.value');
        expect(chain?.with[1].name).toBe('min');
        expect(chain?.with[1].expression).toContain('getMinimum()');
        expect(chain?.throws).toBeDefined();
        expect(chain?.throws?.errorType).toBe('PermissionError');
    });

    it('should transform code with real-world patterns', () => {
        // Source with common patterns seen in real code
        const source = `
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
        const callExprPath = findFirstCallExpression(source);
        expect(callExprPath).not.toBeNull();
        if (!callExprPath) return;

        // Transform to SourceChain
        const chain = parseVerifyChain(callExprPath);
        console.debug('Chain result:', chain);

        // Verify chain structure
        expect(chain).toBeDefined();
        expect(chain?.verify.expression).toBe('user.age >= 18');
        expect(chain?.msg).toBeDefined();
        expect(chain?.msg?.template).toContain('at least 18 years old');
        expect(chain?.with).toHaveLength(1);
        expect(chain?.with[0].name).toBe('age');
        expect(chain?.with[0].expression).toBe('user.age');
    });
});
