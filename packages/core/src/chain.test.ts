import { describe, it, expect } from 'vitest';
import { createChain } from './chain.js';
import { StringVerifyChain, ArrayVerifyChain, ObjectVerifyChain, PromiseVerifyChain } from './types.js';

describe('chain', () => {
    const config = {
        enabled: true,
        expression: 'test',
        verifyName: 'verify'
    };

    describe('string verification', () => {
        it('matches regex pattern', () => {
            const chain = createChain('hello', config) as StringVerifyChain;
            expect(chain.matches(/^h/).satisfies(() => true));
            expect(chain.matches(/^x/).satisfies(() => false));
        });

        it('checks string start', () => {
            const chain = createChain('hello', config) as StringVerifyChain;
            expect(chain.startsWith('h').satisfies(() => true));
            expect(chain.startsWith('x').satisfies(() => false));
        });

        it('checks string end', () => {
            const chain = createChain('hello', config) as StringVerifyChain;
            expect(chain.endsWith('o').satisfies(() => true));
            expect(chain.endsWith('x').satisfies(() => false));
        });

        it('checks substring inclusion', () => {
            const chain = createChain('hello', config) as StringVerifyChain;
            expect(chain.includes('ell').satisfies(() => true));
            expect(chain.includes('xyz').satisfies(() => false));
        });

        it('checks string length', () => {
            const chain = createChain('hello', config) as StringVerifyChain;
            expect(chain.length(5).satisfies(() => true));
            expect(chain.length(3).satisfies(() => false));
        });
    });

    describe('array verification', () => {
        it('checks item inclusion', () => {
            const chain = createChain([1, 2, 3], config) as ArrayVerifyChain<number>;
            expect(chain.includes(2).satisfies(() => true));
            expect(chain.includes(4).satisfies(() => false));
        });

        it('checks array length', () => {
            const chain = createChain([1, 2, 3], config) as ArrayVerifyChain<number>;
            expect(chain.length(3).satisfies(() => true));
            expect(chain.length(2).satisfies(() => false));
        });

        it('checks item predicate', () => {
            const chain = createChain([1, 2, 3], config) as ArrayVerifyChain<number>;
            expect(chain.contains((x: number) => x > 2).satisfies(() => true));
            expect(chain.contains((x: number) => x > 3).satisfies(() => false));
        });

        it('checks every item', () => {
            const chain = createChain([1, 2, 3], config) as ArrayVerifyChain<number>;
            expect(chain.every((x: number) => x > 0).satisfies(() => true));
            expect(chain.every((x: number) => x > 1).satisfies(() => false));
        });

        it('checks some items', () => {
            const chain = createChain([1, 2, 3], config) as ArrayVerifyChain<number>;
            expect(chain.some((x: number) => x > 2).satisfies(() => true));
            expect(chain.some((x: number) => x > 3).satisfies(() => false));
        });
    });

    describe('object verification', () => {
        it('checks property existence', () => {
            const chain = createChain({ a: 1 }, config) as ObjectVerifyChain<{ a: number }>;
            expect(chain.hasProperty('a').satisfies(() => true));
        });

        it('checks multiple properties', () => {
            const chain = createChain({ a: 1, b: 2 }, config) as ObjectVerifyChain<{ a: number; b: number }>;
            expect(chain.hasProperties(['a', 'b']).satisfies(() => true));
        });
    });

    describe('promise verification', () => {
        it('checks resolution', async () => {
            const chain = createChain(Promise.resolve(42), config) as PromiseVerifyChain<number>;
            const result = await chain.resolves();
            expect(result.satisfies(() => true));
        });

        it('checks rejection', async () => {
            const chain = createChain(Promise.reject(new Error('test')), config) as PromiseVerifyChain<never>;
            const result = await chain.rejects();
            expect(result.satisfies(() => true));
        });

        it('checks eventual value', async () => {
            const chain = createChain(Promise.resolve(42), config) as PromiseVerifyChain<number>;
            const result = await chain.eventually();
            expect(result.satisfies(() => true));
        });
    });
});
