import { describe, it } from 'vitest';
import { createVerify } from './verify.js';
import { VerifyConfig } from './types.js';
import { satisfies } from './test-utils.js';

describe('verify', () => {
    const config: VerifyConfig = {
        enabled: true,
        expression: 'test',
        verifyName: 'verify'
    };

    describe('basic verification', () => {
        it('creates verification chain', () => {
            const verify = createVerify(config);
            const result = verify(42);
            satisfies(result, { valid: true });
        });

        it('handles function inputs', () => {
            const verify = createVerify(config);
            const result = verify(() => 42);
            satisfies(result, { valid: true });
        });
    });

    describe('string verification', () => {
        it('matches regex pattern', () => {
            const verify = createVerify(config);
            const result = verify('hello');
            satisfies(result, { valid: /^h/.test('hello') });
        });

        it('checks string start', () => {
            const verify = createVerify(config);
            const result = verify('hello');
            satisfies(result, { valid: 'hello'.startsWith('h') });
        });

        it('checks string end', () => {
            const verify = createVerify(config);
            const result = verify('hello');
            satisfies(result, { valid: 'hello'.endsWith('o') });
        });

        it('checks substring inclusion', () => {
            const verify = createVerify(config);
            const result = verify('hello');
            satisfies(result, { valid: 'hello'.includes('ell') });
        });

        it('checks string length', () => {
            const verify = createVerify(config);
            const result = verify('hello');
            satisfies(result, { valid: 'hello'.length === 5 });
        });
    });

    describe('array verification', () => {
        it('checks item inclusion', () => {
            const verify = createVerify(config);
            const result = verify([1, 2, 3]);
            satisfies(result, { valid: [1, 2, 3].includes(2) });
        });

        it('checks array length', () => {
            const verify = createVerify(config);
            const result = verify([1, 2, 3]);
            satisfies(result, { valid: [1, 2, 3].length === 3 });
        });

        it('checks item predicate', () => {
            const verify = createVerify(config);
            const result = verify([1, 2, 3]);
            satisfies(result, { valid: [1, 2, 3].some(x => x > 2) });
        });

        it('checks every item', () => {
            const verify = createVerify(config);
            const result = verify([1, 2, 3]);
            satisfies(result, { valid: [1, 2, 3].every(x => x > 0) });
        });

        it('checks some items', () => {
            const verify = createVerify(config);
            const result = verify([1, 2, 3]);
            satisfies(result, { valid: [1, 2, 3].some(x => x > 2) });
        });
    });

    describe('object verification', () => {
        it('checks property existence', () => {
            const verify = createVerify(config);
            const result = verify({ a: 1 });
            satisfies(result, { valid: 'a' in { a: 1 } });
        });

        it('checks multiple properties', () => {
            const verify = createVerify(config);
            const result = verify({ a: 1, b: 2 });
            satisfies(result, { valid: ['a', 'b'].every(key => key in { a: 1, b: 2 }) });
        });
    });

    describe('promise verification', () => {
        it('checks resolution', async () => {
            const verify = createVerify(config);
            const result = verify(Promise.resolve(42));
            const resolved = await result.resolves();
            satisfies(resolved, { valid: true });
        });

        it('checks rejection', async () => {
            const verify = createVerify(config);
            const result = verify(Promise.reject(new Error('test')));
            const rejected = await result.rejects();
            satisfies(rejected, { valid: true });
        });

        it('checks eventual value', async () => {
            const verify = createVerify(config);
            const result = verify(Promise.resolve(42));
            const eventual = await result.eventually();
            satisfies(eventual, { valid: true });
        });
    });

    describe('disabled verification', () => {
        it('returns no-op chain when disabled', () => {
            const verify = createVerify({ ...config, enabled: false });
            const result = verify(42);
            satisfies(result, { valid: true });
        });
    });
});
