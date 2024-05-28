/**
 * Tests for transform-js-code utility functions.
 */

import { describe, it, expect } from 'vitest';
import { transformJsCode } from './transform-js-code.js';
import type { PluginOptions } from '../layer5/plugin.js';

describe('transform-js-code', () => {
    describe('transformJsCode', () => {
        it('should transform DSL code with testy call', () => {
            // Test the specific scenario: x = 0 but testy(x > 5)
            const dslCode = `
                // error: missing testy import...
                const x = 0;
                testy(x > 5);
            `;

            // Use default plugin options
            const pluginOptions: PluginOptions = {
                moduleFormat: 'cjs',
                includeImports: true
            };

            // Execute the transformation
            const result = transformJsCode(dslCode, pluginOptions);

            // Verify the transformation succeeds
            expect(result).toBeDefined();
            expect(typeof result).toBe('string');
            expect(result.length).toBeGreaterThan(0);

            // Verify the transformed code contains expected elements
            expect(result).toContain('__testy_validate');
            expect(result).toContain('const x = 0');
        });

        it('should recognize and transform conventional testy instance', () => {
            // Test with proper import of conventional instance
            const dslCode = `
                import { testy } from '@cmdr-dev/testy';
                const x = 0;
                testy(x > 5);
            `;

            // Use ESM plugin options
            const pluginOptions: PluginOptions = {
                moduleFormat: 'esm',
                includeImports: true
            };

            // Execute the transformation
            const result = transformJsCode(dslCode, pluginOptions);

            // Verify the transformation succeeds
            expect(result).toBeDefined();
            expect(typeof result).toBe('string');
            expect(result.length).toBeGreaterThan(0);

            // Verify the transformed code contains expected elements
            expect(result).toContain('__testy_validate');
            expect(result).toContain("import { testy } from '@cmdr-dev/testy'");
            // The testy(x > 5) should be transformed to __testy_validate(...)
            expect(result).toContain('__testy_validate(');
            expect(result).not.toContain('testy(x > 5)');
        });
    });
});
