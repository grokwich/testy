import { describe, test, expect } from 'vitest';
import { transformSync } from '@babel/core';
import plugin from './index.js';

function transform(code: string) {
    const result = transformSync(code, {
        plugins: [plugin],
        filename: 'test.ts',
        configFile: false,
        babelrc: false
    });

    return result?.code || '';
}

describe('testy-babel-plugin', () => {
    test('transforms simple verify call', () => {
        const code = `verify(x > 5)`;
        const result = transform(code);

        expect(result).toContain('_testy_verify');
        expect(result).toContain('x > 5');
    });

    test('transforms verify chain with msg', () => {
        const code = `verify(x > 5).msg("Value too small")`;
        const result = transform(code);

        expect(result).toContain('_testy_verify');
        expect(result).toContain('x > 5');
        expect(result).toContain('Value too small');
    });

    test('transforms verify chain with with', () => {
        const code = `verify(x > min).with("x", value).with("min", threshold)`;
        const result = transform(code);

        expect(result).toContain('_testy_verify');
        expect(result).toContain('x > min');
        expect(result).toContain('value');
        expect(result).toContain('threshold');
    });

    test('transforms verify chain with type-specific method', () => {
        const code = `verify("test").matches(/pattern/)`;
        const result = transform(code);

        expect(result).toContain('_testy_verify');
        expect(result).toContain('test');
        expect(result).toContain('/pattern/');
    });

    test('transforms verify chain with satisfies', () => {
        const code = `verify(x).satisfies(value => value > 0)`;
        const result = transform(code);

        expect(result).toContain('_testy_verify');
        expect(result).toContain('value => value > 0');
    });

    test('transforms complex verify chain', () => {
        const code = `
            verify(user.age >= minAge)
                .msg("User age verification failed")
                .with("userAge", user.profile.age)
                .with("minAge", config.requirements.minAge)
                .satisfies(value => value > 0);
        `;
        const result = transform(code);

        expect(result).toContain('_testy_verify');
        expect(result).toContain('user.age >= minAge');
        expect(result).toContain('User age verification failed');
        expect(result).toContain('user.profile.age');
        expect(result).toContain('config.requirements.minAge');
        expect(result).toContain('value => value > 0');
    });

    test('preserves location information', () => {
        const code = `verify(x > 5)`;
        const result = transform(code);

        expect(result).toContain('line');
        expect(result).toContain('column');
    });

    test('handles invalid verify chains', () => {
        // msg after with
        expect(() => transform(`verify(x).with("x", 1).msg("test")`))
            .toThrow(/Invalid method 'msg' after with\(\)/);

        // with after type-specific method
        expect(() => transform(`verify("test").matches(/pattern/).with("x", 1)`))
            .toThrow(/Invalid method 'with' after type-specific methods/);

        // multiple msg calls
        expect(() => transform(`verify(x).msg("test1").msg("test2")`))
            .toThrow(/Invalid method 'msg' after msg\(\)/);
    });

    test('removes verify calls in production', () => {
        const originalEnv = process.env.NODE_ENV;
        process.env.NODE_ENV = 'production';

        const code = `verify(x > 5)`;
        const result = transform(code);

        expect(result.replace(/;$/, '')).toBe('void 0');

        process.env.NODE_ENV = originalEnv;
    });

    test('handles custom verify names in production', () => {
        const originalEnv = process.env.NODE_ENV;
        process.env.NODE_ENV = 'production';

        const code = `assert(x > 5)`;
        const result = transformSync(code, {
            plugins: [[plugin, { verifyNames: ['assert'] }]],
            filename: 'test.ts',
            configFile: false,
            babelrc: false
        })?.code || '';

        expect(result.replace(/;$/, '')).toBe('void 0');

        process.env.NODE_ENV = originalEnv;
    });

    test('handles custom runtime name in production', () => {
        const originalEnv = process.env.NODE_ENV;
        process.env.NODE_ENV = 'production';

        const code = `verify(x > 5)`;
        const result = transformSync(code, {
            plugins: [[plugin, { runtimeName: '_custom_verify' }]],
            filename: 'test.ts',
            configFile: false,
            babelrc: false
        })?.code || '';

        expect(result.replace(/;$/, '')).toBe('void 0');

        process.env.NODE_ENV = originalEnv;
    });
});
