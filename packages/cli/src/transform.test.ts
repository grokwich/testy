/**
 * Tests for the transform module
 */

import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import * as fs from 'node:fs/promises';
import * as path from 'node:path';
import { transformFile, transformFiles, getGlobBase, TransformConfig } from './transform.js';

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

            // Files without Testy calls are left untouched: no runtime import is added
            expect(hasTestyValidate).toBe(false);
            expect(result.hadTestyDSL).toBe(false);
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

    describe('output paths', () => {
        it('getGlobBase returns the directory before the first wildcard', () => {
            expect(getGlobBase('src/**/*.ts')).toBe('src');
            expect(getGlobBase('lib/a/*.js')).toBe('lib/a');
            expect(getGlobBase('src/index.ts')).toBe('src');
            expect(getGlobBase('*.js')).toBe('.');
        });

        it('preserves structure under the output directory for ** patterns', async () => {
            const srcDir = path.join(TEST_DIR, 'src');
            await fs.mkdir(path.join(srcDir, 'sub'), { recursive: true });
            await fs.writeFile(path.join(srcDir, 'sub', 'a.js'), 'const x = 1;\n');

            const outDir = path.join(TEST_DIR, 'out');
            const results = await transformFiles({
                input: [path.join(srcDir, '**', '*.js')],
                outputDir: outDir,
                preserveStructure: true
            });

            expect(results).toHaveLength(1);
            expect(results[0].outputFile).toBe(path.join(outDir, 'sub', 'a.js'));
            await expect(fs.access(path.join(outDir, 'sub', 'a.js'))).resolves.toBeUndefined();
        });
    });

    it('keeps original line numbers in transformed output', async () => {
        const inputFile = path.join(TEST_DIR, 'lines.js');
        const outputFile = path.join(TEST_DIR, 'out', 'lines.js');
        await fs.writeFile(inputFile, [
            "import { testy } from '@cmdr-dev/testy';",
            "",
            "const x = 1;",
            "",
            "",
            "testy(x > 5).msg('x must exceed 5');"
        ].join('\n'));

        await transformFile(inputFile, { input: [inputFile], outputDir: path.join(TEST_DIR, 'out'), preserveStructure: false });
        const lines = (await fs.readFile(outputFile, 'utf-8')).split('\n');
        expect(lines[5]).toContain('__testy_validate(');
    });

    it('counts files that only use assert() as transformed', async () => {
        const inputFile = path.join(TEST_DIR, 'assert-only.js');
        await fs.writeFile(inputFile, "import { assert } from '@cmdr-dev/testy';\nassert(1 > 0);\n");
        const result = await transformFile(inputFile, { input: [inputFile], outputDir: path.join(TEST_DIR, 'out'), preserveStructure: false });
        expect(result.hadTestyDSL).toBe(true);
    });
});
