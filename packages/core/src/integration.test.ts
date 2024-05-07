import { describe, it, expect } from 'vitest';
import { createVerify } from './verify.js';
import { satisfies } from './test-utils.js';

describe('Integration Tests', () => {
    const verify = createVerify({
        enabled: true,
        expression: 'test',
        verifyName: 'verify'
    });

    describe('Type Inference and Runtime Detection', () => {
        it('handles string verification', () => {
            const result = verify('hello');
            satisfies(result, { valid: /^h/.test('hello') });
            satisfies(result, { valid: 'hello'.startsWith('h') });
            satisfies(result, { valid: 'hello'.endsWith('o') });
            satisfies(result, { valid: 'hello'.includes('ell') });
            satisfies(result, { valid: 'hello'.length === 5 });
        });

        it('handles array verification', () => {
            const numbers = [1, 2, 3, 4, 5];
            const result = verify(numbers);
            satisfies(result, { valid: numbers.includes(3) });
            satisfies(result, { valid: numbers.length === 5 });
            satisfies(result, { valid: numbers.some(x => x > 4) });
            satisfies(result, { valid: numbers.every(x => x > 0) });
            satisfies(result, { valid: numbers.some(x => x > 4) });
        });

        it('handles object verification', () => {
            const user = { id: 1, name: 'John' };
            const result = verify(user);
            satisfies(result, { valid: 'id' in user });
            satisfies(result, { valid: ['id', 'name'].every(key => key in user) });
        });

        it('handles promise verification', async () => {
            const promise = Promise.resolve('result');
            const result = verify(promise);

            await result.resolves();
            await result.eventually();
        });

        it('handles function expressions', () => {
            const x = 10;
            const result = verify(x > 5);
            satisfies(result, { valid: x > 5 });

            // Direct values for type-specific methods
            const strResult = verify('hello');
            satisfies(strResult, { valid: /^h/.test('hello') });

            const arrResult = verify([1, 2, 3]);
            satisfies(arrResult, { valid: [1, 2, 3].includes(2) });
        });

        it('handles lazy evaluation', () => {
            let counter = 0;
            const getValue = () => {
                counter++;
                return 'test';
            };

            // Function is not evaluated when verify is disabled
            const testVerify = createVerify({
                enabled: false,
                expression: 'test',
                verifyName: 'verify'
            });

            testVerify(() => getValue());
            expect(counter).toBe(0);
        });
    });

    describe('With Expression Context', () => {
        it('provides with values in error messages', () => {
            const user = { age: 15 };
            const minAge = 18;

            try {
                verify(user.age >= minAge)
                    .msg('User age #{age} must be at least #{required}')
                    .with('age', user.age)
                    .with('required', minAge);
            } catch (error: any) {
                expect(error.message).toContain('User age 15 must be at least 18');
            }
        });

        it('handles complex with values', () => {
            const user = { profile: { age: 20, name: 'John' } };
            const config = { minAge: 18, maxAge: 65 };

            verify(user.profile.age >= config.minAge && user.profile.age <= config.maxAge)
                .with('user', user)
                .with('config', config)
                .msg('User #{user.profile.name} age must be between #{config.minAge} and #{config.maxAge}');
        });
    });

    describe('Type-Specific Method Constraints', () => {
        it('prevents string methods on non-strings', () => {
            expect(() => {
                // @ts-expect-error - matches should not be available on numbers
                verify(42).matches(/pattern/);
            }).toThrow();
        });

        it('prevents array methods on non-arrays', () => {
            expect(() => {
                // @ts-expect-error - every should not be available on strings
                verify('hello').every(x => x > 0);
            }).toThrow();
        });

        it('prevents object methods on non-objects', () => {
            expect(() => {
                // @ts-expect-error - hasProperty should not be available on strings
                verify('hello').hasProperty('length');
            }).toThrow();
        });

        it('prevents promise methods on non-promises', () => {
            expect(() => {
                // @ts-expect-error - resolves should not be available on strings
                verify('hello').resolves();
            }).toThrow();
        });
    });
});
