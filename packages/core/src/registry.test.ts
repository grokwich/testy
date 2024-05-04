import { describe, it, expect, beforeEach, afterAll } from 'vitest';
import { getVerify, registerVerify, unregisterVerify, createVerify } from './index.js';
import { VerificationError } from './errors.js';

describe('Registry System', () => {
    const originalEnv = process.env.NODE_ENV;

    beforeEach(() => {
        // Clear any registered instances
        unregisterVerify('assert');
        unregisterVerify('testy');
        unregisterVerify('custom');
        // Reset NODE_ENV
        process.env.NODE_ENV = originalEnv;
    });

    afterAll(() => {
        process.env.NODE_ENV = originalEnv;
    });

    describe('getVerify', () => {
        it('creates verify instance with default config', () => {
            const verify = getVerify('verify', { enabled: true });
            expect(() => verify(true)).not.toThrow();
            expect(() => verify(false)).toThrow(VerificationError);
        });

        it('creates verify instance respecting NODE_ENV', () => {
            // Ensure we start with a clean registry
            unregisterVerify('verify');

            // Test production mode
            process.env.NODE_ENV = 'production';
            const prodVerify = getVerify('verify', { enabled: false });
            expect(() => prodVerify(false)).not.toThrow();

            // Clear instance for next test
            unregisterVerify('verify');

            // Test development mode
            process.env.NODE_ENV = 'development';
            const devVerify = getVerify('verify', { enabled: true });
            expect(() => devVerify(false)).toThrow(VerificationError);
        });

        it('returns same instance for same name', () => {
            const verify1 = getVerify('verify', { enabled: true });
            const verify2 = getVerify('verify');
            expect(verify1).toBe(verify2);
        });

        it('allows custom config for new instances', () => {
            const verify = getVerify('verify', { enabled: false });
            expect(() => verify(false)).not.toThrow();
        });

        it('requires config for unknown names', () => {
            expect(() => getVerify('custom')).toThrow();
            expect(() => getVerify('custom', { enabled: true })).not.toThrow();
        });
    });

    describe('registerVerify', () => {
        it('registers custom instances', () => {
            const customVerify = createVerify({ name: 'custom', enabled: true });
            registerVerify('custom', customVerify);

            const retrieved = getVerify('custom');
            expect(retrieved).toBe(customVerify);
        });

        it('allows overriding existing instances', () => {
            const originalVerify = getVerify('verify', { enabled: true });
            const newVerify = createVerify({ name: 'verify', enabled: false });

            registerVerify('verify', newVerify);
            const retrieved = getVerify('verify');

            expect(retrieved).toBe(newVerify);
            expect(retrieved).not.toBe(originalVerify);
            expect(() => retrieved(false)).not.toThrow();
        });
    });

    describe('unregisterVerify', () => {
        it('removes registered instances', () => {
            getVerify('verify', { enabled: true }); // Create instance
            expect(unregisterVerify('verify')).toBe(true);

            // Should require config for new instance
            expect(() => getVerify('verify')).toThrow();
            const newVerify = getVerify('verify', { enabled: true });
            expect(() => newVerify(false)).toThrow(VerificationError);
        });

        it('returns false for non-existent instances', () => {
            expect(unregisterVerify('nonexistent')).toBe(false);
        });
    });

    describe('Example Usage', () => {
        it('demonstrates typical usage pattern', () => {
            // App startup: create and register instances
            const assert = createVerify({ name: 'assert', enabled: true });
            const testy = createVerify({
                name: 'testy',
                enabled: process.env.NODE_ENV !== 'production'
            });

            registerVerify('assert', assert);
            registerVerify('testy', testy);

            // Later in code: retrieve instances
            const retrievedAssert = getVerify('assert');
            const retrievedTesty = getVerify('testy');

            expect(retrievedAssert).toBe(assert);
            expect(retrievedTesty).toBe(testy);

            // Use the instances
            expect(() => retrievedAssert(true)).not.toThrow();
            expect(() => retrievedAssert(false)).toThrow(VerificationError);
        });
    });
});
