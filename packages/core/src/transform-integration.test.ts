import { describe, it, expect } from 'vitest';
import { createVerify } from './verify.js';
import { VerificationError } from './errors.js';

describe('Transform Integration Tests', () => {
    const verify = createVerify({
        enabled: true,
        expression: 'test',
        verifyName: 'verify'
    });

    describe('Expression Transformation and Evaluation', () => {
        it('correctly transforms and evaluates binary expressions', () => {
            const x = 5;
            const y = 10;

            try {
                verify(x > y)
                    .msg('Expected #{left} to be greater than #{right}')
                    .with('left', x)
                    .with('right', y);
                expect.fail('Should have thrown');
            } catch (error) {
                expect(error).toBeInstanceOf(VerificationError);
                const err = error as VerificationError;
                expect(err.message).toContain('Expected 5 to be greater than 10');
                expect(err.message).toContain('x > y → false');
            }
        });

        it('correctly transforms and evaluates member expressions', () => {
            const user = { profile: { age: 15 } };
            const settings = { minAge: 18 };

            try {
                verify(user.profile.age >= settings.minAge)
                    .msg('User age #{age} must be at least #{required}')
                    .with('age', user.profile.age)
                    .with('required', settings.minAge);
                expect.fail('Should have thrown');
            } catch (error) {
                expect(error).toBeInstanceOf(VerificationError);
                const err = error as VerificationError;
                expect(err.message).toContain('User age 15 must be at least 18');
                expect(err.message).toContain('user.profile.age → 15');
                expect(err.message).toContain('settings.minAge → 18');
            }
        });

        it('evaluates with expressions in correct order', () => {
            const settings = { maxAttempts: 3 };
            const attempts = 4;

            try {
                // These variables will be resolved from with context
                let remaining = -1; // Dummy value, will be overridden by with context
                verify(() => remaining >= 0)
                    .with('remaining', settings.maxAttempts - attempts)
                    .msg('No attempts remaining (used #{attempts} of #{maxAttempts})')
                    .with('attempts', attempts)
                    .with('maxAttempts', settings.maxAttempts);
                expect.fail('Should have thrown');
            } catch (error) {
                expect(error).toBeInstanceOf(VerificationError);
                const err = error as VerificationError;
                expect(err.message).toContain('No attempts remaining (used 4 of 3)');
                expect(err.message).toContain('settings.maxAttempts - attempts → -1');
                expect(err.message).toContain('remaining >= 0 → false');
            }
        });

        it('handles cross-references between with expressions', () => {
            const user = { loginAttempts: 4 };
            const settings = { maxRetries: 3 };

            try {
                // This variable will be resolved from with context
                let attempts = -1; // Dummy value, will be overridden by with context
                verify(() => attempts <= settings.maxRetries)
                    .with('attempts', user.loginAttempts)
                    .with('remaining', () => settings.maxRetries - attempts)
                    .msg('User has #{attempts} attempts (#{remaining} remaining)');
                expect.fail('Should have thrown');
            } catch (error) {
                expect(error).toBeInstanceOf(VerificationError);
                const err = error as VerificationError;
                expect(err.message).toContain('User has 4 attempts (-1 remaining)');
                // Verify with expression evaluation order
                expect(err.message).toMatch(/with\("attempts".*user\.loginAttempts.*→ 4/s);
                expect(err.message).toMatch(/with\("remaining".*settings\.maxRetries - attempts.*→ -1/s);
            }
        });

        it('preserves scope when evaluating with expressions', () => {
            const value = 5;
            let evaluationCount = 0;

            function getValue() {
                evaluationCount++;
                return value;
            }

            // This variable will be resolved from with context
            let x = -1; // Dummy value, will be overridden by with context
            verify(() => x === value)
                .with('x', getValue())
                .msg('Expected #{x} to equal #{value}')
                .with('value', getValue());

            // Each expression should be evaluated exactly once
            expect(evaluationCount).toBe(2);
        });

        it('handles complex object and array expressions', () => {
            const items = [1, 2, 3];
            const config = { threshold: 2 };

            try {
                verify(() => items.filter(x => x > config.threshold).length > 0)
                    .with('threshold', config.threshold)
                    .msg('Expected items above #{threshold}');
                expect.fail('Should have thrown');
            } catch (error) {
                expect(error).toBeInstanceOf(VerificationError);
                const err = error as VerificationError;
                expect(err.message).toContain('items.filter(x => x > threshold) → [3]');
                expect(err.message).toContain('[3].length → 1');
            }
        });

        it('maintains proper evaluation order with nested expressions', () => {
            const obj = { value: 5 };
            const arr = [1, 2, 3];

            try {
                verify(obj.value === arr[arr.length - 1])
                    .msg('Expected #{left} to equal #{right}')
                    .with('left', obj.value)
                    .with('right', arr[arr.length - 1]);
                expect.fail('Should have thrown');
            } catch (error) {
                expect(error).toBeInstanceOf(VerificationError);
                const err = error as VerificationError;
                // Verify evaluation steps are in correct order
                expect(err.message).toMatch(/obj\.value.*→.*5.*arr\.length.*→.*3.*arr\[2\].*→.*3/s);
            }
        });
    });

    describe('NoOpChain Behavior', () => {
        const disabledVerify = createVerify({
            enabled: false,
            expression: 'test',
            verifyName: 'verify'
        });

        it('skips evaluation when disabled', () => {
            let evaluated = false;
            const getValue = () => {
                evaluated = true;
                return true;
            };

            disabledVerify(getValue())
                .with('x', getValue())
                .msg('Should not evaluate');

            expect(evaluated).toBe(false);
        });

        it('returns NoOpChain for all method calls', () => {
            const chain = disabledVerify(true);
            const withChain = chain.with('x', 1);
            const msgChain = withChain.msg('test');

            // All chains should be the same NoOpChain instance
            expect(withChain).toBe(chain);
            expect(msgChain).toBe(chain);
        });
    });

    describe('Error Formatting', () => {
        it('formats complex error messages with context', () => {
            const user = { profile: { age: 15, name: 'John' } };
            const settings = { minAge: 18, maxAge: 65 };

            try {
                // These variables will be resolved from with context
                let age = -1, min = -1, max = -1; // Dummy values, will be overridden by with context
                verify(() => age >= min && age <= max)
                    .with('age', user.profile.age)
                    .with('name', user.profile.name)
                    .with('min', settings.minAge)
                    .with('max', settings.maxAge)
                    .msg('User #{name} age (#{age}) must be between #{min} and #{max}');
                expect.fail('Should have thrown');
            } catch (error) {
                expect(error).toBeInstanceOf(VerificationError);
                const err = error as VerificationError;
                expect(err.message).toContain('User John age (15) must be between 18 and 65');
                expect(err.message).toContain('age >= min → false');
                expect(err.message).toContain('age <= max → true');
                expect(err.message).toContain('age >= min && age <= max → false');
            }
        });

        it('includes all intermediate values in error output', () => {
            const arr = [1, 2, 3];
            const target = 5;

            try {
                verify(arr.reduce((sum, x) => sum + x, 0) > target)
                    .with('sum', arr.reduce((sum, x) => sum + x, 0))
                    .with('target', target)
                    .msg('Sum #{sum} should be greater than #{target}');
                expect.fail('Should have thrown');
            } catch (error) {
                expect(error).toBeInstanceOf(VerificationError);
                const err = error as VerificationError;
                expect(err.message).toContain('Sum 6 should be greater than 5');
                expect(err.message).toContain('arr.reduce((sum, x) => sum + x, 0) → 6');
                expect(err.message).toContain('6 > target → true');
            }
        });
    });
});
