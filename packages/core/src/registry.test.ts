import { describe, it, expect } from 'vitest';
import { createVerify } from './verify.js';
import { VerifyConfig } from './types.js';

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
            expect(result.matches(/^h/).satisfies(() => true));
        });
    });

    describe('array verification', () => {
        it('checks item inclusion', () => {
            const result = verify([1, 2, 3]);
            expect(result.includes(2).satisfies(() => true));
        });

        it('checks array length', () => {
            const result = verify([1, 2, 3]);
            expect(result.length(3).satisfies(() => true));
        });
    });

    describe('object verification', () => {
        it('checks property existence', () => {
            const result = verify({ a: 1 });
            expect(result.hasProperty('a').satisfies(() => true));
        });
    });

    describe('promise verification', () => {
        it('checks resolution', async () => {
            const result = verify(Promise.resolve(42));
            const resolved = await result.resolves();
            expect(resolved.satisfies(() => true));
        });
    });
});
