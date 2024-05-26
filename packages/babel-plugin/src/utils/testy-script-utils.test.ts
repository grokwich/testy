import { describe, it, expect } from 'vitest';
import { createTestyScriptFromDSL } from './testy-script-utils.js';

describe('createTestyScriptFromDSL', () => {
    it('should transform a simple DSL expression into a TestyScript object', () => {
        // A simple DSL expression
        const dslCode = `testy(x > 5).msg("Value must be greater than 5")`;

        // Log the transformation process
        console.log('Transforming DSL code:', dslCode);

        try {
            // Attempt to transform the DSL code
            const testyScript = createTestyScriptFromDSL(dslCode);

            // Log the result
            console.log('Transformation result:', JSON.stringify(testyScript, null, 2));

            // Basic assertions to verify the structure
            expect(testyScript).toBeDefined();
            expect(testyScript.testy).toBeDefined();
            expect(testyScript.testy.code).toBe('x > 5');
            expect(testyScript.msg).toBeDefined();
            if (testyScript.msg) {
                expect(testyScript.msg.template).toBe('Value must be greater than 5');
            }
        } catch (error: any) {
            // Log detailed error information
            console.error('Transformation failed with error:', error);
            console.error('Error stack:', error.stack);

            // Re-throw to fail the test
            throw error;
        }
    });

    it('should transform a DSL expression with context variables', () => {
        // A DSL expression with context variables
        const dslCode = `
            testy(user.age >= minAge)
                .msg("User must be at least #{minAge} years old")
                .with("minAge", 18)
        `;

        try {
            // Attempt to transform the DSL code
            const testyScript = createTestyScriptFromDSL(dslCode);

            // Log the result
            console.log('Transformation result with context:', JSON.stringify(testyScript, null, 2));

            // Assertions for context variables
            expect(testyScript).toBeDefined();
            expect(testyScript.testy).toBeDefined();
            expect(testyScript.testy.code).toBe('user.age >= minAge');
            expect(testyScript.with).toHaveLength(1);
            expect(testyScript.with[0].name).toBe('minAge');
            expect(testyScript.with[0].code).toBe('18');
            expect(testyScript.msg).toBeDefined();
            if (testyScript.msg) {
                expect(testyScript.msg.template).toBe('User must be at least #{minAge} years old');
            }
        } catch (error: any) {
            // Log detailed error information
            console.error('Transformation with context failed with error:', error);
            console.error('Error stack:', error.stack);

            // Re-throw to fail the test
            throw error;
        }
    });

    it('should handle multiple with clauses', () => {
        const dslCode = `
            testy(user.age >= minAge && user.status === "active")
                .msg("User #{userName} must be at least #{minAge} and have active status")
                .with("minAge", CONFIG.MIN_USER_AGE)
                .with("userName", user.name)
                .with("status", user.status)
        `;

        const testyScript = createTestyScriptFromDSL(dslCode);

        expect(testyScript.testy.code).toBe('user.age >= minAge && user.status === "active"');
        expect(testyScript.with).toHaveLength(3);

        expect(testyScript.with[0].name).toBe('minAge');
        expect(testyScript.with[0].code).toBe('CONFIG.MIN_USER_AGE');

        expect(testyScript.with[1].name).toBe('userName');
        expect(testyScript.with[1].code).toBe('user.name');

        expect(testyScript.with[2].name).toBe('status');
        expect(testyScript.with[2].code).toBe('user.status');
    });

    it('should handle DSL without message', () => {
        const dslCode = `testy(x > 10)`;

        const testyScript = createTestyScriptFromDSL(dslCode);

        expect(testyScript.testy.code).toBe('x > 10');
        expect(testyScript.msg).toBeUndefined();
        expect(testyScript.with).toHaveLength(0);
    });

    it('should handle DSL without with clauses', () => {
        const dslCode = `testy(value !== null).msg("Value cannot be null")`;

        const testyScript = createTestyScriptFromDSL(dslCode);

        expect(testyScript.testy.code).toBe('value !== null');
        expect(testyScript.msg?.template).toBe('Value cannot be null');
        expect(testyScript.with).toHaveLength(0);
    });

    it('should throw error for invalid DSL code', () => {
        const invalidDslCode = `invalid(code)`;

        expect(() => {
            createTestyScriptFromDSL(invalidDslCode);
        }).toThrow('Failed to evaluate TestyScript object');
    });

    it('should handle complex expressions', () => {
        const dslCode = `
            testy(user.permissions.includes("admin") && user.isActive)
                .msg("User must be an active admin")
        `;

        const testyScript = createTestyScriptFromDSL(dslCode);

        expect(testyScript.testy.code).toBe('user.permissions.includes("admin") && user.isActive');
        expect(testyScript.msg?.template).toBe('User must be an active admin');
    });

    it('should handle numeric literals in with clauses', () => {
        const dslCode = `
            testy(age >= minAge)
                .with("minAge", 18)
                .with("maxAge", 65)
        `;

        const testyScript = createTestyScriptFromDSL(dslCode);

        expect(testyScript.with).toHaveLength(2);
        expect(testyScript.with[0].name).toBe('minAge');
        expect(testyScript.with[0].code).toBe('18');
        expect(testyScript.with[1].name).toBe('maxAge');
        expect(testyScript.with[1].code).toBe('65');
    });

    it('should handle string literals in with clauses', () => {
        const dslCode = `
            testy(status === expectedStatus)
                .with("expectedStatus", "active")
        `;

        const testyScript = createTestyScriptFromDSL(dslCode);

        expect(testyScript.with).toHaveLength(1);
        expect(testyScript.with[0].name).toBe('expectedStatus');
        expect(testyScript.with[0].code).toBe('"active"');
    });
});
