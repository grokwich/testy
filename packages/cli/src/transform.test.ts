/**
 * Tests for the transform module
 */

import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import * as fs from 'node:fs/promises';
import * as path from 'node:path';
import { transformFile, transformFiles, TransformConfig } from './transform.js';

const TEST_DIR = path.join(process.cwd(), 'test-temp');

describe('Transform Module', () => {
    beforeEach(async () => {
        // Create test directory
        await fs.mkdir(TEST_DIR, { recursive: true });
    });

    afterEach(async () => {
        // Clean up test directory
        try {
            await fs.rm(TEST_DIR, { recursive: true, force: true });
        } catch {
            // Ignore cleanup errors
        }
    });

    describe('transformFile', () => {
        it('should transform a file with Testy DSL', async () => {
            const inputFile = path.join(TEST_DIR, 'input.js');
            const outputFile = path.join(TEST_DIR, 'output.js');

            // Create test input file
            const inputCode = `
import { testy } from '@cmdr-dev/testy';

function test() {
    testy(true).msg("Test message");
}
            `.trim();

            await fs.writeFile(inputFile, inputCode);

            const config: TransformConfig = {
                input: [inputFile],
                outputDir: path.dirname(outputFile),
                includeImports: true,
                overwrite: true,
                verbose: false
            };

            const result = await transformFile(inputFile, config);

            if (!result.success) {
                console.error('Transform failed:', result.error);
            }
            expect(result.success).toBe(true);
            expect(result.hadTestyDSL).toBe(true);
            expect(result.transformedSize).toBeGreaterThan(result.originalSize);

            // Check that output file was created
            const outputExists = await fs.access(result.outputFile).then(() => true).catch(() => false);
            expect(outputExists).toBe(true);

            // Check that transformed code contains __testy_validate
            const transformedCode = await fs.readFile(result.outputFile, 'utf-8');
            expect(transformedCode).toContain('__testy_validate');
            expect(transformedCode).toContain('import { __testy_validate } from "@cmdr-dev/testy-runtime"');
        });

        it('should handle files without Testy DSL', async () => {
            const inputFile = path.join(TEST_DIR, 'no-testy.js');

            // Create test input file without Testy DSL
            const inputCode = `
function regularFunction() {
    return true;
}
            `.trim();

            await fs.writeFile(inputFile, inputCode);

            const config: TransformConfig = {
                input: [inputFile],
                overwrite: true,
                verbose: false
            };

            const result = await transformFile(inputFile, config);

            expect(result.success).toBe(true);

            // Read the actual transformed file to check if it contains __testy_validate
            const transformedCode = await fs.readFile(result.outputFile, 'utf-8');
            const hasTestyValidate = transformedCode.includes('__testy_validate');

            // If it has __testy_validate but no actual Testy DSL transformations,
            // the plugin still added imports but didn't transform anything meaningful
            expect(hasTestyValidate).toBe(true); // Plugin adds import even without Testy DSL
            expect(result.hadTestyDSL).toBe(false); // But no actual DSL was transformed
        });

        it('should work in dry-run mode', async () => {
            const inputFile = path.join(TEST_DIR, 'dry-run.js');

            const inputCode = `
import { testy } from '@cmdr-dev/testy';
testy(true);
            `.trim();

            await fs.writeFile(inputFile, inputCode);

            const config: TransformConfig = {
                input: [inputFile],
                dryRun: true,
                verbose: false
            };

            const result = await transformFile(inputFile, config);

            expect(result.success).toBe(true);
            expect(result.hadTestyDSL).toBe(true);

            // In dry-run mode, original file should be unchanged
            const originalCode = await fs.readFile(inputFile, 'utf-8');
            expect(originalCode).toBe(inputCode);
        });
    });

    describe('transformFiles', () => {
        it('should transform multiple files', async () => {
            // Create multiple test files
            const files = ['file1.js', 'file2.js'];

            for (const fileName of files) {
                const filePath = path.join(TEST_DIR, fileName);
                const content = `
import { testy } from '@cmdr-dev/testy';
testy(true).msg("Test ${fileName}");
                `.trim();
                await fs.writeFile(filePath, content);
            }

            const config: TransformConfig = {
                input: [path.join(TEST_DIR, '*.js')],
                outputDir: path.join(TEST_DIR, 'output'),
                verbose: false
            };

            const results = await transformFiles(config);

            expect(results).toHaveLength(2);
            expect(results.every(r => r.success)).toBe(true);
            expect(results.every(r => r.hadTestyDSL)).toBe(true);
        });

        it('should handle empty input patterns', async () => {
            const config: TransformConfig = {
                input: [path.join(TEST_DIR, 'nonexistent-*.js')],
                verbose: false
            };

            const results = await transformFiles(config);

            expect(results).toHaveLength(0);
        });
    });
});
