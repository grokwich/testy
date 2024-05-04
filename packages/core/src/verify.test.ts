import { describe, it, expect, vi } from 'vitest';
import { createVerify } from './index.js';
import { VerificationError } from './errors.js';

describe('Verify Function', () => {
    const verify = createVerify({ name: 'test', enabled: true });

    describe('Basic Verification', () => {
        it('verifies truthy values', () => {
            expect(() => verify(true)).not.toThrow();
            expect(() => verify(1)).not.toThrow();
            expect(() => verify('test')).not.toThrow();
            expect(() => verify({})).not.toThrow();
            expect(() => verify([])).not.toThrow();
        });

        it('throws on falsy values', () => {
            expect(() => verify(false)).toThrow(VerificationError);
            expect(() => verify(null)).toThrow(VerificationError);
            expect(() => verify(undefined)).toThrow(VerificationError);
            expect(() => verify(0)).not.toThrow(); // 0 is considered valid
            expect(() => verify('')).not.toThrow(); // empty string is considered valid
        });

        it('evaluates function expressions', () => {
            const fn = vi.fn(() => true);
            verify(fn);
            expect(fn).toHaveBeenCalledTimes(1);
        });
    });

    describe('String Verification', () => {
        it('verifies string patterns', () => {
            expect(() => verify('hello').matches(/^h/)).not.toThrow();
            expect(() => verify('hello').matches(/^x/)).toThrow(VerificationError);
        });

        it('verifies string start/end', () => {
            expect(() => verify('hello').startsWith('h')).not.toThrow();
            expect(() => verify('hello').endsWith('o')).not.toThrow();
            expect(() => verify('hello').startsWith('x')).toThrow(VerificationError);
            expect(() => verify('hello').endsWith('x')).toThrow(VerificationError);
        });

        it('verifies string includes', () => {
            expect(() => verify('hello').includes('ll')).not.toThrow();
            expect(() => verify('hello').includes('xx')).toThrow(VerificationError);
        });

        it('verifies string length', () => {
            expect(() => verify('hello').length(5)).not.toThrow();
            expect(() => verify('hello').length(3)).toThrow(VerificationError);
        });
    });

    describe('Array Verification', () => {
        it('verifies array includes', () => {
            expect(() => verify([1, 2, 3]).includes(2)).not.toThrow();
            expect(() => verify([1, 2, 3]).includes(4)).toThrow(VerificationError);
        });

        it('verifies array length', () => {
            expect(() => verify([1, 2, 3]).length(3)).not.toThrow();
            expect(() => verify([1, 2, 3]).length(4)).toThrow(VerificationError);
        });

        it('verifies array predicates', () => {
            expect(() => verify([1, 2, 3]).every(x => x > 0)).not.toThrow();
            expect(() => verify([1, 2, 3]).some(x => x > 2)).not.toThrow();
            expect(() => verify([1, 2, 3]).contains(x => x === 2)).not.toThrow();

            expect(() => verify([1, 2, 3]).every(x => x > 2)).toThrow(VerificationError);
            expect(() => verify([1, 2, 3]).some(x => x > 3)).toThrow(VerificationError);
            expect(() => verify([1, 2, 3]).contains(x => x === 4)).toThrow(VerificationError);
        });
    });

    describe('Object Verification', () => {
        const obj = { a: 1, b: 2, c: { d: 3 } };

        it('verifies object properties', () => {
            expect(() => verify(obj).hasProperty('a')).not.toThrow();
            expect(() => verify(obj).hasProperty('x')).toThrow(VerificationError);
        });

        it('verifies property values', () => {
            expect(() => verify(obj).hasProperty('a', 1)).not.toThrow();
            expect(() => verify(obj).hasProperty('a', 2)).toThrow(VerificationError);
        });

        it('verifies multiple properties', () => {
            expect(() => verify(obj).hasProperties({ a: 1, b: 2 })).not.toThrow();
            expect(() => verify(obj).hasProperties({ a: 1, x: 2 })).toThrow(VerificationError);
        });
    });

    describe('Promise Verification', () => {
        it('verifies promise resolution', async () => {
            await expect(verify(Promise.resolve(5)).resolves()).resolves.not.toThrow();
            await expect(verify(Promise.reject(new Error('test'))).resolves()).rejects.toThrow();
        });

        it('verifies promise rejection', async () => {
            await expect(verify(Promise.reject(new Error('test'))).rejects()).resolves.not.toThrow();
            await expect(verify(Promise.resolve(5)).rejects()).rejects.toThrow();
        });

        it('handles timeouts', async () => {
            await expect(verify(Promise.resolve(5)).eventually(100)).resolves.not.toThrow();
            await expect(
                verify(new Promise(resolve => setTimeout(resolve, 200))).eventually(100)
            ).rejects.toThrow(/Timeout/);
        });
    });

    describe('Context Building', () => {
        it('builds context from with() expressions', () => {
            const chain = verify(true)
                .with('a', 1)
                .with('b', () => 2)
                .with('c', { value: 3 });

            expect(chain['a']).toBe(1);
            expect(chain['b']).toBe(2);
            expect(chain['c']).toEqual({ value: 3 });
        });

        it('allows with() expressions to reference previous values', () => {
            const chain = verify(true)
                .with('x', 10)
                .with('y', function() { return this.x * 2; })
                .with('z', function() { return this.y + 5; });

            expect(chain['x']).toBe(10);
            expect(chain['y']).toBe(20);
            expect(chain['z']).toBe(25);
        });

        it('includes context in error messages', () => {
            try {
                verify(false)
                    .with('x', 1)
                    .with('y', 2)
                    .context('Test Context')
                    .msg('Test message');
                expect.fail('Should have thrown');
            } catch (error) {
                expect(error).toBeInstanceOf(VerificationError);
                expect(error.options.withValues).toEqual({ x: 1, y: 2 });
                expect(error.options.context).toBe('Test Context');
                expect(error.options.message).toBe('Test message');
            }
        });
    });

    describe('Disabled Verification', () => {
        const noopVerify = createVerify({ name: 'test', enabled: false });

        it('skips verification when disabled', () => {
            expect(() => noopVerify(false)).not.toThrow();
            expect(() => noopVerify(null)).not.toThrow();
            expect(() => noopVerify(undefined)).not.toThrow();
        });

        it('skips with() expressions when disabled', () => {
            const fn = vi.fn(() => { throw new Error('Should not be called'); });
            noopVerify(true).with('value', fn);
            expect(fn).not.toHaveBeenCalled();
        });

        it('chains all methods without evaluation when disabled', () => {
            const chain = noopVerify('test')
                .with('x', () => { throw new Error('Should not be called'); })
                .msg('Error message')
                .context('Test context')
                .matches(/test/)
                .startsWith('t')
                .endsWith('t')
                .includes('es')
                .length(4);

            expect(chain).toBeDefined();
        });
    });
});
