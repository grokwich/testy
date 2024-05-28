/**
 * Tests for validation testing utilities.
 *
 * These tests verify that the DSL transformation and execution utilities
 * work correctly, with special focus on closure variable capture.
 */

import { describe, expect, it, vi } from 'vitest';
import { ValidationError } from '@cmdr-dev/testy-core';
import { expectTransformEvalToSucceed, expectTransformEvalToThrowValidationError } from './validation-testing.js';

describe('validation-testing utilities', () => {
    describe('expectTransformEvalToSucceed', () => {
        it('should execute simple valid DSL code', () => {
            const dslCode = `
                import { testy } from '@cmdr-dev/testy';
                const x = 42;
                testy(x > 10);
            `;

            // Should not throw any errors
            expect(() => expectTransformEvalToSucceed(dslCode)).not.toThrow();
        });

        it('should capture closure variables in testy expressions', () => {
            const dslCode = `
                import { testy } from '@cmdr-dev/testy';
                const x = 42;
                const name = "test";
                const isActive = true;
                testy(x > 10 && name.length > 0 && isActive);
            `;

            // Should succeed because x=42 > 10, "test".length > 0, and isActive=true
            expect(() => expectTransformEvalToSucceed(dslCode)).not.toThrow();
        });

        it('should handle multiple closure variables with complex expressions', () => {
            const dslCode = `
                import { testy } from '@cmdr-dev/testy';
                const user = { age: 25, name: "Alice" };
                const minAge = 18;
                const isActive = true;
                testy(user.age >= minAge && isActive && user.name.length > 0);
            `;

            expect(() => expectTransformEvalToSucceed(dslCode)).not.toThrow();
        });

        it('should handle numeric and string literals correctly', () => {
            const dslCode = `
                import { testy } from '@cmdr-dev/testy';
                const count = 5;
                const message = "hello";
                testy(count === 5 && message === "hello");
            `;

            expect(() => expectTransformEvalToSucceed(dslCode)).not.toThrow();
        });

        it('should handle boolean expressions with closure variables', () => {
            const dslCode = `
                import { testy } from '@cmdr-dev/testy';
                const isEnabled = true;
                const isValid = false;
                testy(isEnabled && !isValid);
            `;

            expect(() => expectTransformEvalToSucceed(dslCode)).not.toThrow();
        });

        it('should handle context variables when provided', () => {
            const dslCode = `
                import { testy } from '@cmdr-dev/testy';
                testy(contextVar > 10);
            `;

            const context = { contextVar: 20 };
            expect(() => expectTransformEvalToSucceed(dslCode, context)).not.toThrow();
        });

        it('should return execution context with variables', () => {
            const dslCode = `
                import { testy } from '@cmdr-dev/testy';
                const testVar = 123;
                testy(testVar > 0);
            `;

            const result = expectTransformEvalToSucceed(dslCode);

            // The execution context should be returned
            expect(result).toBeDefined();
            expect(typeof result).toBe('object');
        });

        it('should handle object property access in closures', () => {
            const dslCode = `
                import { testy } from '@cmdr-dev/testy';
                const config = {
                    maxRetries: 3,
                    timeout: 5000,
                    nested: { value: 42 }
                };
                testy(config.maxRetries > 0 && config.nested.value === 42);
            `;

            expect(() => expectTransformEvalToSucceed(dslCode)).not.toThrow();
        });

        it('should handle array access in closures', () => {
            const dslCode = `
                import { testy } from '@cmdr-dev/testy';
                const items = [1, 2, 3, 4, 5];
                const index = 2;
                testy(items[index] === 3 && items.length === 5);
            `;

            expect(() => expectTransformEvalToSucceed(dslCode)).not.toThrow();
        });
    });

    describe('expectTransformEvalToThrowValidationError', () => {
        it('should catch and return ValidationError for failing assertions', () => {
            const dslCode = `
                import { testy } from '@cmdr-dev/testy';
                const x = 5;
                testy(x > 10);  // This should fail: 5 is not > 10
            `;

            const error = expectTransformEvalToThrowValidationError(dslCode);

            expect(error).toBeInstanceOf(ValidationError);
            expect(error.name).toBe('ValidationError');
            expect(error.message).toBeDefined();
        });

        it('should verify ValidationError properties are correct', () => {
            const dslCode = `
                import { testy } from '@cmdr-dev/testy';
                const value = 0;
                testy(value > 5);
            `;

            const error = expectTransformEvalToThrowValidationError(dslCode);

            // Verify error structure
            expect(error.failedTarget).toBeDefined();
            expect(error.failedTarget.testy).toBeDefined();
            expect(error.failedTarget.testy.code).toContain('value > 5');
            expect(error.code).toBe('VALIDATION_ERROR');
        });

        it('should handle complex failing expressions with closures', () => {
            const dslCode = `
                import { testy } from '@cmdr-dev/testy';
                const user = { age: 16, status: "inactive" };
                const minAge = 18;
                testy(user.age >= minAge && user.status === "active");
            `;

            const error = expectTransformEvalToThrowValidationError(dslCode);

            expect(error).toBeInstanceOf(ValidationError);
            expect(error.failedTarget.testy.code).toContain('user.age >= minAge');
        });

        it('should re-throw non-ValidationError exceptions', () => {
            const dslCode = `
                import { testy } from '@cmdr-dev/testy';
                const x = undefined;
                testy(x.someProperty > 5);  // This should throw TypeError, not ValidationError
            `;

            // Should re-throw the TypeError, not wrap it in a ValidationError
            expect(() => expectTransformEvalToThrowValidationError(dslCode)).toThrow();
        });

        it('should throw error when code succeeds but ValidationError was expected', () => {
            const dslCode = `
                import { testy } from '@cmdr-dev/testy';
                const x = 15;
                testy(x > 10);  // This should succeed
            `;

            expect(() => expectTransformEvalToThrowValidationError(dslCode))
                .toThrow('Expected ValidationError to be thrown, but code succeeded');
        });

        it('should handle ValidationError with context variables', () => {
            const dslCode = `
                import { testy } from '@cmdr-dev/testy';
                testy(contextValue > 100);
            `;

            const context = { contextValue: 50 };
            const error = expectTransformEvalToThrowValidationError(dslCode, context);

            expect(error).toBeInstanceOf(ValidationError);
            expect(error.failedTarget.testy.code).toContain('contextValue > 100');
        });

        it('should preserve original expression structure in error', () => {
            const dslCode = `
                import { testy } from '@cmdr-dev/testy';
                const items = [1, 2];
                const minLength = 5;
                testy(items.length >= minLength);
            `;

            const error = expectTransformEvalToThrowValidationError(dslCode);

            expect(error.failedTarget.testy.code.trim()).toBe('items.length >= minLength');
            expect(error.failedTarget.testy.nodes).toBeDefined();
            expect(Object.keys(error.failedTarget.testy.nodes).length).toBeGreaterThan(0);
        });
    });

    describe('integration tests', () => {
        it('should handle the full transform → execute → validate pipeline', () => {
            // Test a scenario that should succeed
            const successCode = `
                import { testy } from '@cmdr-dev/testy';
                const config = { enabled: true, maxCount: 10 };
                const currentCount = 5;
                testy(config.enabled && currentCount < config.maxCount);
            `;

            expect(() => expectTransformEvalToSucceed(successCode)).not.toThrow();

            // Test a scenario that should fail
            const failCode = `
                import { testy } from '@cmdr-dev/testy';
                const config = { enabled: true, maxCount: 10 };
                const currentCount = 15;
                testy(config.enabled && currentCount < config.maxCount);
            `;

            const error = expectTransformEvalToThrowValidationError(failCode);
            expect(error).toBeInstanceOf(ValidationError);
        });

        it('should verify closure capture works correctly across different variable types', () => {
            const dslCode = `
                import { testy } from '@cmdr-dev/testy';

                // Different variable types that should be captured as closures
                const numberVar = 42;
                const stringVar = "test";
                const booleanVar = true;
                const objectVar = { prop: "value" };
                const arrayVar = [1, 2, 3];
                const nullVar = null;
                const undefinedVar = undefined;

                // All these should be captured directly, not via resolve()
                testy(
                    numberVar === 42 &&
                    stringVar === "test" &&
                    booleanVar === true &&
                    objectVar.prop === "value" &&
                    arrayVar.length === 3 &&
                    nullVar === null &&
                    undefinedVar === undefined
                );
            `;

            expect(() => expectTransformEvalToSucceed(dslCode)).not.toThrow();
        });
    });
});
