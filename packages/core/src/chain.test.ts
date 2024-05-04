import { describe, it, expect } from 'vitest';
import { createChain } from './chain.js';
import { VerificationError } from './errors.js';

describe('Chain Implementations', () => {
    const config = { name: 'test', enabled: true };

    describe('Base Chain', () => {
        it('chains multiple verifications', () => {
            const chain = createChain(true, config)
                .with('x', 1)
                .with('y', 2)
                .msg('Test message')
                .context('Test context');

            expect(chain['x']).toBe(1);
            expect(chain['y']).toBe(2);
        });

        it('evaluates with() expressions in order', () => {
            const chain = createChain(true, config)
                .with('x', 10)
                .with('y', function() { return this.x * 2; })
                .with('z', function() { return this.y + 5; });

            expect(chain['x']).toBe(10);
            expect(chain['y']).toBe(20);
            expect(chain['z']).toBe(25);
        });

        it('includes context in error messages', () => {
            try {
                createChain(true, config)
                    .with('x', 1)
                    .context('Test Context')
                    .msg('Test message')
                    .satisfies(() => false);
                expect.fail('Should have thrown');
            } catch (error) {
                expect(error).toBeInstanceOf(VerificationError);
                expect(error.options.context).toBe('Test Context');
                expect(error.options.message).toBe('Test message');
            }
        });
    });

    describe('String Chain', () => {
        it('matches regex patterns', () => {
            expect(() => createChain('hello', config).matches(/^h/)).not.toThrow();
            expect(() => createChain('hello', config).matches(/^x/)).toThrow(VerificationError);
        });

        it('checks string start/end', () => {
            expect(() => createChain('hello', config).startsWith('h')).not.toThrow();
            expect(() => createChain('hello', config).endsWith('o')).not.toThrow();
            expect(() => createChain('hello', config).startsWith('x')).toThrow(VerificationError);
            expect(() => createChain('hello', config).endsWith('x')).toThrow(VerificationError);
        });

        it('checks string includes', () => {
            expect(() => createChain('hello', config).includes('ll')).not.toThrow();
            expect(() => createChain('hello', config).includes('xx')).toThrow(VerificationError);
        });

        it('checks string length', () => {
            expect(() => createChain('hello', config).length(5)).not.toThrow();
            expect(() => createChain('hello', config).length(3)).toThrow(VerificationError);
        });
    });

    describe('Array Chain', () => {
        it('checks array includes', () => {
            expect(() => createChain([1, 2, 3], config).includes(2)).not.toThrow();
            expect(() => createChain([1, 2, 3], config).includes(4)).toThrow(VerificationError);
        });

        it('checks array length', () => {
            expect(() => createChain([1, 2, 3], config).length(3)).not.toThrow();
            expect(() => createChain([1, 2, 3], config).length(4)).toThrow(VerificationError);
        });

        it('checks array predicates', () => {
            expect(() => createChain([1, 2, 3], config).every(x => x > 0)).not.toThrow();
            expect(() => createChain([1, 2, 3], config).some(x => x > 2)).not.toThrow();
            expect(() => createChain([1, 2, 3], config).contains(x => x === 2)).not.toThrow();

            expect(() => createChain([1, 2, 3], config).every(x => x > 2)).toThrow(VerificationError);
            expect(() => createChain([1, 2, 3], config).some(x => x > 3)).toThrow(VerificationError);
            expect(() => createChain([1, 2, 3], config).contains(x => x === 4)).toThrow(VerificationError);
        });
    });

    describe('Object Chain', () => {
        const obj = { a: 1, b: 2, c: { d: 3 } };

        it('checks object properties', () => {
            expect(() => createChain(obj, config).hasProperty('a')).not.toThrow();
            expect(() => createChain(obj, config).hasProperty('x')).toThrow(VerificationError);
        });

        it('checks property values', () => {
            expect(() => createChain(obj, config).hasProperty('a', 1)).not.toThrow();
            expect(() => createChain(obj, config).hasProperty('a', 2)).toThrow(VerificationError);
        });

        it('checks multiple properties', () => {
            expect(() => createChain(obj, config).hasProperties({ a: 1, b: 2 })).not.toThrow();
            expect(() => createChain(obj, config).hasProperties({ a: 1, x: 2 })).toThrow(VerificationError);
        });
    });

    describe('Promise Chain', () => {
        it('checks promise resolution', async () => {
            await expect(createChain(Promise.resolve(5), config).resolves()).resolves.not.toThrow();
            await expect(createChain(Promise.reject(new Error('test')), config).resolves()).rejects.toThrow();
        });

        it('checks promise rejection', async () => {
            await expect(createChain(Promise.reject(new Error('test')), config).rejects()).resolves.not.toThrow();
            await expect(createChain(Promise.resolve(5), config).rejects()).rejects.toThrow();
        });

        it('handles timeouts', async () => {
            await expect(createChain(Promise.resolve(5), config).eventually(100)).resolves.not.toThrow();
            await expect(
                createChain(new Promise(resolve => setTimeout(resolve, 200)), config).eventually(100)
            ).rejects.toThrow(/Timeout/);
        });

        it('chains verifications after resolution', async () => {
            const chain = await createChain(Promise.resolve([1, 2, 3]), config)
                .resolves()
                .then(result => result
                    .length(3)
                    .includes(2)
                    .every(x => x > 0)
                );

            expect(chain).toBeDefined();
        });
    });
});
