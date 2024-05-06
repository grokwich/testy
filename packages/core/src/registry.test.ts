import { describe, test, expect } from 'vitest';
import { createVerify } from './verify.js';
import {
    VerifyConfig,
    StringVerifyChain,
    ArrayVerifyChain,
    ObjectVerifyChain,
    PromiseVerifyChain
} from './types.js';

describe('Registry', () => {
    const config: VerifyConfig = {
        name: 'test',
        enabled: true
    };

    describe('createVerify', () => {
        test('creates verify function', () => {
            const verify = createVerify(config);
            expect(verify).toBeDefined();
            expect(typeof verify).toBe('function');
        });

        test('verify function returns chain', () => {
            const verify = createVerify(config);
            const chain = verify(true);
            expect(chain).toBeDefined();
            expect(typeof chain.satisfies).toBe('function');
        });

        test('verify function handles falsy values', () => {
            const verify = createVerify(config);
            expect(() => verify(false)).toThrow();
            expect(() => verify(null)).toThrow();
            expect(() => verify(undefined)).toThrow();
        });
    });

    describe('String Chain', () => {
        test('string chain has string methods', () => {
            const verify = createVerify(config);
            const chain = verify('test') as StringVerifyChain<string>;
            expect(typeof chain.matches).toBe('function');
            expect(typeof chain.startsWith).toBe('function');
            expect(typeof chain.endsWith).toBe('function');
            expect(typeof chain.includes).toBe('function');
            expect(typeof chain.length).toBe('function');
        });
    });

    describe('Array Chain', () => {
        test('array chain has array methods', () => {
            const verify = createVerify(config);
            const chain = verify([1, 2, 3]) as ArrayVerifyChain<number[]>;
            expect(typeof chain.includes).toBe('function');
            expect(typeof chain.length).toBe('function');
            expect(typeof chain.contains).toBe('function');
            expect(typeof chain.every).toBe('function');
            expect(typeof chain.some).toBe('function');
        });
    });

    describe('Object Chain', () => {
        test('object chain has object methods', () => {
            const verify = createVerify(config);
            const chain = verify({ a: 1 }) as ObjectVerifyChain<{ a: number }>;
            expect(typeof chain.hasProperty).toBe('function');
            expect(typeof chain.hasProperties).toBe('function');
        });
    });

    describe('Promise Chain', () => {
        test('promise chain has promise methods', () => {
            const verify = createVerify(config);
            const chain = verify(Promise.resolve()) as PromiseVerifyChain<Promise<void>, void>;
            expect(typeof chain.resolves).toBe('function');
            expect(typeof chain.rejects).toBe('function');
            expect(typeof chain.eventually).toBe('function');
        });
    });

    describe('Type Detection', () => {
        test('detects string type', () => {
            const verify = createVerify(config);
            const chain = verify('test') as StringVerifyChain<string>;
            expect(() => chain.matches(/test/)).not.toThrow();
        });

        test('detects array type', () => {
            const verify = createVerify(config);
            const chain = verify([1, 2, 3]) as ArrayVerifyChain<number[]>;
            expect(() => chain.includes(2)).not.toThrow();
        });

        test('detects object type', () => {
            const verify = createVerify(config);
            const chain = verify({ a: 1 }) as ObjectVerifyChain<{ a: number }>;
            expect(() => chain.hasProperty('a')).not.toThrow();
        });

        test('detects promise type', () => {
            const verify = createVerify(config);
            const chain = verify(Promise.resolve()) as PromiseVerifyChain<Promise<void>, void>;
            expect(() => chain.resolves()).not.toThrow();
        });
    });
});
