import { describe, it, expect } from 'vitest';
import { createChain } from './chain.js';

describe('chain', () => {
    const config = {
        enabled: true,
        expression: 'test',
        verifyName: 'verify'
    };

    describe('string verification', () => {
        it('matches regex pattern', () => {
            const chain = createChain('hello', config);
            expect(chain.matches(/^h/).satisfies(() => true));
            expect(chain.matches(/^x/).satisfies(() => false));
        });

        it('checks string start', () => {
            const chain = createChain('hello', config);
            expect(chain.startsWith('h').satisfies(() => true));
            expect(chain.startsWith('x').satisfies(() => false));
        });

        it('checks string end', () => {
            const chain = createChain('hello', config);
            expect(chain.endsWith('o').satisfies(() => true));
            expect(chain.endsWith('x').satisfies(() => false));
        });

        it('checks substring inclusion', () => {
            const chain = createChain('hello', config);
            expect(chain.includes('ell').satisfies(() => true));
            expect(chain.includes('xyz').satisfies(() => false));
        });

        it('checks string length', () => {
            const chain = createChain('hello', config);
            expect(chain.length(5).satisfies(() => true));
            expect(chain.length(3).satisfies(() => false));
        });
    });

    describe('array verification', () => {
        it('checks item inclusion', () => {
            const chain = createChain([1, 2, 3], config);
            expect(chain.includes(2).satisfies(() => true));
            expect(chain.includes(4).satisfies(() => false));
        });

        it('checks array length', () => {
            const chain = createChain([1, 2, 3], config);
            expect(chain.length(3).satisfies(() => true));
            expect(chain.length(2).satisfies(() => false));
        });

        it('checks item predicate', () => {
            const chain = createChain([1, 2, 3], config);
            expect(chain.contains(x => x > 2).satisfies(() => true));
            expect(chain.contains(x => x > 3).satisfies(() => false));
        });

        it('checks every item', () => {
            const chain = createChain([1, 2, 3], config);
            expect(chain.every(x => x > 0).satisfies(() => true));
            expect(chain.every(x => x > 1).satisfies(() => false));
        });

        it('checks some items', () => {
            const chain = createChain([1, 2, 3], config);
            expect(chain.some(x => x > 2).satisfies(() => true));
            expect(chain.some(x => x > 3).satisfies(() => false));
        });
    });

    describe('object verification', () => {
        it('checks property existence', () => {
            const chain = createChain({ a: 1 }, config);
            expect(chain.hasProperty('a').satisfies(() => true));
        });

        it('checks multiple properties', () => {
            const chain = createChain({ a: 1, b: 2 }, config);
            expect(chain.hasProperties(['a', 'b']).satisfies(() => true));
        });
    });

    describe('promise verification', () => {
        it('checks resolution', async () => {
            const chain = createChain(Promise.resolve(42), config);
            const result = await chain.resolves();
            expect(result.satisfies(() => true));
        });

        it('checks rejection', async () => {
            const chain = createChain(Promise.reject(new Error('test')), config);
            const result = await chain.rejects();
            expect(result.satisfies(() => true));
        });

        it('checks eventual value', async () => {
            const chain = createChain(Promise.resolve(42), config);
            const result = await chain.eventually();
            expect(result.satisfies(() => true));
        });
    });
});
