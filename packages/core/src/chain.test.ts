import { describe, it } from 'vitest';
import { createChain } from './chain.js';
import { ArrayVerifyChain, ObjectVerifyChain, PromiseVerifyChain, StringVerifyChain } from './types.js';
import { satisfies } from './test-utils.js';

describe('chain', () => {
    const config = {
        enabled: true,
        expression: 'test',
        verifyName: 'verify'
    };

    describe('string verification', () => {
        it('matches regex pattern', () => {
            const chain = createChain('hello', config) as StringVerifyChain;
            satisfies(chain, { valid: /^h/.test('hello') });
            satisfies(chain, { valid: /^x/.test('hello') });
        });

        it('checks string start', () => {
            const chain = createChain('hello', config) as StringVerifyChain;
            satisfies(chain, { valid: 'hello'.startsWith('h') });
            satisfies(chain, { valid: 'hello'.startsWith('x') });
        });

        it('checks string end', () => {
            const chain = createChain('hello', config) as StringVerifyChain;
            satisfies(chain, { valid: 'hello'.endsWith('o') });
            satisfies(chain, { valid: 'hello'.endsWith('x') });
        });

        it('checks substring inclusion', () => {
            const chain = createChain('hello', config) as StringVerifyChain;
            satisfies(chain, { valid: 'hello'.includes('ell') });
            satisfies(chain, { valid: 'hello'.includes('xyz') });
        });

        it('checks string length', () => {
            const chain = createChain('hello', config) as StringVerifyChain;
            satisfies(chain, { valid: 'hello'.length === 5 });
            satisfies(chain, { valid: 'hello'.length === 3 });
        });
    });

    describe('array verification', () => {
        it('checks item inclusion', () => {
            const chain = createChain([1, 2, 3], config) as ArrayVerifyChain<number>;
            satisfies(chain, { valid: [1, 2, 3].includes(2) });
            satisfies(chain, { valid: [1, 2, 3].includes(4) });
        });

        it('checks array length', () => {
            const chain = createChain([1, 2, 3], config) as ArrayVerifyChain<number>;
            satisfies(chain, { valid: [1, 2, 3].length === 3 });
            satisfies(chain, { valid: [1, 2, 3].length === 2 });
        });

        it('checks item predicate', () => {
            const chain = createChain([1, 2, 3], config) as ArrayVerifyChain<number>;
            satisfies(chain, { valid: [1, 2, 3].some(x => x > 2) });
            satisfies(chain, { valid: [1, 2, 3].some(x => x > 3) });
        });

        it('checks every item', () => {
            const chain = createChain([1, 2, 3], config) as ArrayVerifyChain<number>;
            satisfies(chain, { valid: [1, 2, 3].every(x => x > 0) });
            satisfies(chain, { valid: [1, 2, 3].every(x => x > 1) });
        });

        it('checks some items', () => {
            const chain = createChain([1, 2, 3], config) as ArrayVerifyChain<number>;
            satisfies(chain, { valid: [1, 2, 3].some(x => x > 2) });
            satisfies(chain, { valid: [1, 2, 3].some(x => x > 3) });
        });
    });

    describe('object verification', () => {
        it('checks property existence', () => {
            const chain = createChain({ a: 1 }, config) as ObjectVerifyChain<{ a: number }>;
            satisfies(chain, { valid: 'a' in { a: 1 } });
        });

        it('checks multiple properties', () => {
            const chain = createChain({ a: 1, b: 2 }, config) as ObjectVerifyChain<{ a: number; b: number }>;
            satisfies(chain, { valid: ['a', 'b'].every(key => key in { a: 1, b: 2 }) });
        });
    });

    describe('promise verification', () => {
        it('checks resolution', async () => {
            const chain = createChain(Promise.resolve(42), config) as PromiseVerifyChain<number>;
            const result = await chain.resolves();
            satisfies(result, { valid: true });
        });

        it('checks rejection', async () => {
            const chain = createChain(Promise.reject(new Error('test')), config) as PromiseVerifyChain<never>;
            const result = await chain.rejects();
            satisfies(result, { valid: true });
        });

        it('checks eventual value', async () => {
            const chain = createChain(Promise.resolve(42), config) as PromiseVerifyChain<number>;
            const result = await chain.eventually();
            satisfies(result, { valid: true });
        });
    });
});
