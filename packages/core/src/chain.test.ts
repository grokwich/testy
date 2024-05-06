import { describe, test, expect } from 'vitest';
import { createChain } from './chain.js';
import { VerifyConfig } from './types.js';

describe('Chain', () => {
    const config: VerifyConfig = {
        name: 'test',
        enabled: true
    };

    describe('Basic Chain', () => {
        test('creates chain for any value', () => {
            const chain = createChain(123, config);
            expect(chain).toBeDefined();
        });

        test('satisfies returns chain for truthy predicate', () => {
            const chain = createChain(123, config);
            expect(() => chain.satisfies(() => true)).not.toThrow();
        });

        test('satisfies throws for falsy predicate', () => {
            const chain = createChain(123, config);
            expect(() => chain.satisfies(() => false)).toThrow();
        });

        test('msg sets error message', () => {
            const chain = createChain(123, config);
            expect(() => chain.msg('test message').satisfies(() => false))
                .toThrow('test message');
        });

        test('context sets error context', () => {
            const chain = createChain(123, config);
            expect(() => chain.context('test context').satisfies(() => false))
                .toThrow();
        });
    });

    describe('Falsy Values', () => {
        test('throws for falsy values', () => {
            expect(() => createChain(false, config).satisfies(() => true)).toThrow();
            expect(() => createChain(null, config).satisfies(() => true)).toThrow();
            expect(() => createChain(undefined, config).satisfies(() => true)).toThrow();
        });
    });

    describe('String Chain', () => {
        test('matches pattern', () => {
            const chain = createChain('test', config);
            expect(() => chain.matches(/test/)).not.toThrow();
            expect(() => chain.matches(/other/)).toThrow();
        });

        test('startsWith prefix', () => {
            const chain = createChain('test', config);
            expect(() => chain.startsWith('te')).not.toThrow();
            expect(() => chain.startsWith('st')).toThrow();
        });

        test('endsWith suffix', () => {
            const chain = createChain('test', config);
            expect(() => chain.endsWith('st')).not.toThrow();
            expect(() => chain.endsWith('te')).toThrow();
        });

        test('includes substring', () => {
            const chain = createChain('test', config);
            expect(() => chain.includes('es')).not.toThrow();
            expect(() => chain.includes('xy')).toThrow();
        });

        test('length matches', () => {
            const chain = createChain('test', config);
            expect(() => chain.length(4)).not.toThrow();
            expect(() => chain.length(3)).toThrow();
        });
    });

    describe('Array Chain', () => {
        test('includes item', () => {
            const chain = createChain([1, 2, 3], config);
            expect(() => chain.includes(2)).not.toThrow();
            expect(() => chain.includes(4)).toThrow();
        });

        test('length matches', () => {
            const chain = createChain([1, 2, 3], config);
            expect(() => chain.length(3)).not.toThrow();
            expect(() => chain.length(2)).toThrow();
        });

        test('contains matching item', () => {
            const chain = createChain([1, 2, 3], config);
            expect(() => chain.contains(x => x > 2)).not.toThrow();
            expect(() => chain.contains(x => x > 3)).toThrow();
        });

        test('every item matches', () => {
            const chain = createChain([1, 2, 3], config);
            expect(() => chain.every(x => x > 0)).not.toThrow();
            expect(() => chain.every(x => x > 1)).toThrow();
        });

        test('some item matches', () => {
            const chain = createChain([1, 2, 3], config);
            expect(() => chain.some(x => x > 2)).not.toThrow();
            expect(() => chain.some(x => x > 3)).toThrow();
        });
    });

    describe('Object Chain', () => {
        test('hasProperty checks property existence', () => {
            const chain = createChain({ a: 1 }, config);
            expect(() => chain.hasProperty('a')).not.toThrow();
            expect(() => chain.hasProperty('b')).toThrow();
        });

        test('hasProperty checks property value', () => {
            const chain = createChain({ a: 1 }, config);
            expect(() => chain.hasProperty('a', 1)).not.toThrow();
            expect(() => chain.hasProperty('a', 2)).toThrow();
        });

        test('hasProperties checks multiple properties', () => {
            const chain = createChain({ a: 1, b: 2 }, config);
            expect(() => chain.hasProperties({ a: 1, b: 2 })).not.toThrow();
            expect(() => chain.hasProperties({ a: 1, b: 3 })).toThrow();
        });
    });

    describe('Promise Chain', () => {
        test('resolves checks resolution', async () => {
            const chain = createChain(Promise.resolve(123), config);
            await expect(chain.resolves()).resolves.toBeDefined();
        });

        test('rejects checks rejection', async () => {
            const chain = createChain(Promise.reject(new Error('test')), config);
            await expect(chain.rejects()).resolves.toBeDefined();
        });

        test('eventually waits for resolution', async () => {
            const chain = createChain(Promise.resolve(123), config);
            await expect(chain.eventually()).resolves.toBeDefined();
        });

        test('eventually times out', async () => {
            const chain = createChain(new Promise(() => {}), config);
            await expect(chain.eventually(100)).rejects.toThrow('Timeout');
        });
    });
});
