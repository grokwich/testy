import { describe, it } from 'vitest';
import { createVerify } from './verify.js';
import { VerifyConfig } from './types.js';
import { satisfies } from './test-utils.js';

describe('registry', () => {
    const config: VerifyConfig = {
        enabled: true,
        expression: 'test',
        verifyName: 'verify'
    };

    const verify = createVerify(config);

    describe('string verification', () => {
        it('matches regex pattern', () => {
            const result = verify('hello');
            satisfies(result, { valid: /^h/.test('hello') });
        });
    });

    describe('array verification', () => {
        it('checks item inclusion', () => {
            const result = verify([1, 2, 3]);
            satisfies(result, { valid: [1, 2, 3].includes(2) });
        });

        it('checks array length', () => {
            const result = verify([1, 2, 3]);
            satisfies(result, { valid: [1, 2, 3].length === 3 });
        });
    });

    describe('object verification', () => {
        it('checks property existence', () => {
            const result = verify({ a: 1 });
            satisfies(result, { valid: 'a' in { a: 1 } });
        });
    });

    describe('promise verification', () => {
        it('checks resolution', async () => {
            const result = verify(Promise.resolve(42));
            const resolved = await result.resolves();
            satisfies(resolved, { valid: true });
        });
    });
});
