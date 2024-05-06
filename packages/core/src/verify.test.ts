import { describe, it, expect } from 'vitest';
import { createVerify } from './verify.js';
import { VerifyConfig } from './types.js';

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
            expect(result.satisfies(() => true));
        });

        it('handles function inputs', () => {
            const verify = createVerify(config);
            const result = verify(() => 42);
            expect(result.satisfies(() => true));
        });
    });

    describe('string verification', () => {
        it('matches regex pattern', () => {
            const verify = createVerify(config);
            const result = verify('hello');
            expect(result.matches(/^h/).satisfies(() => true));
        });

        it('checks string start', () => {
            const verify = createVerify(config);
            const result = verify('hello');
            expect(result.startsWith('h').satisfies(() => true));
        });

        it('checks string end', () => {
            const verify = createVerify(config);
            const result = verify('hello');
            expect(result.endsWith('o').satisfies(() => true));
        });

        it('checks substring inclusion', () => {
            const verify = createVerify(config);
            const result = verify('hello');
            expect(result.includes('ell').satisfies(() => true));
        });

        it('checks string length', () => {
            const verify = createVerify(config);
            const result = verify('hello');
            expect(result.length(5).satisfies(() => true));
        });
    });

    describe('array verification', () => {
        it('checks item inclusion', () => {
            const verify = createVerify(config);
            const result = verify([1, 2, 3]);
            expect(result.includes(2).satisfies(() => true));
        });

        it('checks array length', () => {
            const verify = createVerify(config);
            const result = verify([1, 2, 3]);
            expect(result.length(3).satisfies(() => true));
        });

        it('checks item predicate', () => {
            const verify = createVerify(config);
            const result = verify([1, 2, 3]);
            expect(result.contains(x => x > 2).satisfies(() => true));
        });

        it('checks every item', () => {
            const verify = createVerify(config);
            const result = verify([1, 2, 3]);
            expect(result.every(x => x > 0).satisfies(() => true));
        });

        it('checks some items', () => {
            const verify = createVerify(config);
            const result = verify([1, 2, 3]);
            expect(result.some(x => x > 2).satisfies(() => true));
        });
    });

    describe('object verification', () => {
        it('checks property existence', () => {
            const verify = createVerify(config);
            const result = verify({ a: 1 });
            expect(result.hasProperty('a').satisfies(() => true));
        });

        it('checks multiple properties', () => {
            const verify = createVerify(config);
            const result = verify({ a: 1, b: 2 });
            expect(result.hasProperties(['a', 'b']).satisfies(() => true));
        });
    });

    describe('promise verification', () => {
        it('checks resolution', async () => {
            const verify = createVerify(config);
            const result = verify(Promise.resolve(42));
            const resolved = await result.resolves();
            expect(resolved.satisfies(() => true));
        });

        it('checks rejection', async () => {
            const verify = createVerify(config);
            const result = verify(Promise.reject(new Error('test')));
            const rejected = await result.rejects();
            expect(rejected.satisfies(() => true));
        });

        it('checks eventual value', async () => {
            const verify = createVerify(config);
            const result = verify(Promise.resolve(42));
            const eventual = await result.eventually();
            expect(eventual.satisfies(() => true));
        });
    });

    describe('disabled verification', () => {
        it('returns no-op chain when disabled', () => {
            const verify = createVerify({ ...config, enabled: false });
            const result = verify(42);
            expect(result.satisfies(() => true));
        });
    });
});
