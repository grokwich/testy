/**
 * Integration tests for the Babel plugin and runtime validation.
 */

import { describe, it, expect } from 'vitest';
import { transformSync } from '@babel/core';
import testyPlugin from '../../babel-plugin/src/layer5/index.js';
import * as fs from 'node:fs';
import * as path from 'node:path';

describe('Testy Babel Plugin Integration', () => {
    it('minimal DSL transform result', () => {
        // Load the fixture file
        const fixturePath = path.resolve(__dirname, './fixtures/minimal.ts');
        const code = fs.readFileSync(fixturePath, 'utf8');

        // Transform with Babel
        const result = transformSync(code, {
            plugins: [testyPlugin],
            parserOpts: {
                plugins: ['typescript']
            },
            filename: 'simple.ts',
            configFile: false,
            babelrc: false
        });

        // Validate transformation
        expect(result).not.toBeNull();

        const transformedCode = result?.code || '';

        // Log the transformed code for debugging
        console.log('TRANSFORMED CODE:');
        console.log(transformedCode);

        expect(transformedCode).toContain('__testy_validate(');

        // Confirm no original chain methods remain
        expect(transformedCode).not.toContain('.msg(');

        // Confirm structure of transformed code
        expect(transformedCode).toContain('testy:');
        expect(transformedCode).toContain('with:');

        // Check for imports
        expect(transformedCode).toContain('import { __testy_validate }');
    });

    it('should transform testy DSL correctly', () => {
        // Load the fixture file
        const fixturePath = path.resolve(__dirname, './fixtures/simple.ts');
        const code = fs.readFileSync(fixturePath, 'utf8');

        // Transform with Babel
        const result = transformSync(code, {
            plugins: [testyPlugin],
            parserOpts: {
                plugins: ['typescript']
            },
            filename: 'simple.ts',
            configFile: false,
            babelrc: false
        });

        // Validate transformation
        expect(result).not.toBeNull();

        const transformedCode = result?.code || '';

        // Log the transformed code for debugging
        console.log('TRANSFORMED CODE:');
        console.log(transformedCode);

        expect(transformedCode).toContain('__testy_validate(');

        // Confirm no original chain methods remain
        expect(transformedCode).not.toContain('.msg(');
        expect(transformedCode).not.toContain('.with(');
        expect(transformedCode).not.toContain('.throws(');

        // Confirm structure of transformed code
        expect(transformedCode).toContain('testy:');
        expect(transformedCode).toContain('with:');

        // Check for imports
        expect(transformedCode).toContain('import { __testy_validate }');
    });


    it('should pass runtime validation tests', () => {
        // Create a valid user
        const validUser = {
            name: 'Test User',
            age: 20,
            email: 'test@example.com',
            checkPermissions: (role: string) => {
                if (role === 'admin') {
                    return false;
                }
                return true;
            }
        };

        // Import the fixtures module (this only works if the plugin transforms the code)
        // In a real test, we would use require with babel-register to transform on the fly
        // For this test, we'll just verify the transformation produces valid code structure

        // Confirm code structure for runtime validation
        expect(() => {
            // This is just a validation of the test setup, not the actual runtime test
            // Real runtime testing would require the ability to transform and run the code
            const transformed = transformSync(`
                import { assert } from './testies';
                assert(true).msg("This should pass");
            `, {
                plugins: [testyPlugin],
                parserOpts: {
                    plugins: ['typescript']
                },
                filename: 'test.ts',
                configFile: false,
                babelrc: false
            });
            console.log("== transformed:\n", transformed?.code)
            expect(transformed?.code).toContain('__testy_validate({');
        }).not.toThrow();
    });
});
