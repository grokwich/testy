import { describe, test, expect, beforeEach, afterEach } from 'vitest';
import { transformSync } from '@babel/core';
import plugin from './index.js';

function prettyPrint(title: string, code: string, result: string) {
    console.log('\n' + '='.repeat(80));
    console.log(`${title}:`);
    console.log('-'.repeat(40));
    console.log('Input:');
    console.log(code);
    console.log('-'.repeat(40));
    console.log('Output:');
    console.log(result);
    console.log('='.repeat(80) + '\n');
}

describe('babel plugin debug tests', () => {
    let originalEnv: string | undefined;

    beforeEach(() => {
        originalEnv = process.env.NODE_ENV;
        // Default to development mode
        process.env.NODE_ENV = 'development';
    });

    afterEach(() => {
        process.env.NODE_ENV = originalEnv;
    });

    test('production mode', () => {
        process.env.NODE_ENV = 'production';
        const code = 'verify(x > 5)';
        const result = transformSync(code, {
            plugins: [[plugin]],
            filename: 'test.ts',
            configFile: false,
            babelrc: false
        })?.code || '';

        prettyPrint('Production Mode Transform', code, result);
        // In production, verify calls are removed and replaced with void 0
        expect(result.replace(/;$/, '')).toBe('void 0');
    });

    test('custom verify names', () => {
        const code = 'assert(x > 5)';
        const result = transformSync(code, {
            plugins: [[plugin, { verifyNames: ['assert'] }]],
            filename: 'test.ts',
            configFile: false,
            babelrc: false
        })?.code || '';

        prettyPrint('Custom Verify Names Transform', code, result);
        expect(result).toContain('_testy_verify');
    });

    test('custom runtime name', () => {
        const code = 'verify(x > 5)';
        const result = transformSync(code, {
            plugins: [[plugin, { runtimeName: '_custom_verify' }]],
            filename: 'test.ts',
            configFile: false,
            babelrc: false
        })?.code || '';

        prettyPrint('Custom Runtime Name Transform', code, result);
        expect(result).toContain('_custom_verify');
    });

    test('invalid chain', () => {
        // Test case: verify(x).with("x", 1).msg("test")
        // This should fail because msg() is not allowed after with()
        const code = 'verify(x).with("x", 1).msg("test")';
        console.log('\nTesting invalid chain:', code);
        expect(() => transformSync(code, {
            plugins: [[plugin]],
            filename: 'test.ts',
            configFile: false,
            babelrc: false
        })).toThrow(/Invalid method 'msg' after with\(\)/);
    });
});
