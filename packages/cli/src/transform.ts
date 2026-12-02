/**
 * Core transformation module for the Testy CLI.
 * This module processes files using the existing Babel plugin infrastructure.
 */

import { transformSync, TransformOptions } from '@babel/core';
import * as fs from 'node:fs/promises';
import * as path from 'node:path';
import { glob } from 'glob';
import chalk from 'chalk';
import { getLogger, LogLevel } from '@cmdr-dev/testy-shared';

// Import the Babel plugin
import testyPlugin from '@cmdr-dev/testy-babel-plugin';

// CLI messages are user-facing output, so they log at INFO regardless of the library default
const logger = getLogger('testy-cli:transform', LogLevel.INFO);

/**
 * Configuration options for the transformation process.
 */
export interface TransformConfig {
    /**
     * Input file patterns (glob patterns supported).
     */
    input: string[];

    /**
     * Output directory for transformed files.
     */
    outputDir?: string;

    /**
     * Whether to preserve the original directory structure.
     */
    preserveStructure?: boolean;

    /**
     * Module format to use for imports.
     */
    moduleFormat?: 'esm' | 'cjs' | 'auto';

    /**
     * Whether to include import statements for runtime functions.
     */
    includeImports?: boolean;

    /**
     * Whether to overwrite existing files.
     */
    overwrite?: boolean;

    /**
     * Whether to run in dry-run mode (don't write files).
     */
    dryRun?: boolean;

    /**
     * Whether to show verbose output.
     */
    verbose?: boolean;

    /**
     * File extensions to process.
     */
    extensions?: string[];
}

/**
 * Result of a file transformation.
 */
export interface TransformResult {
    /**
     * Input file path.
     */
    inputFile: string;

    /**
     * Output file path.
     */
    outputFile: string;

    /**
     * Whether the file was successfully transformed.
     */
    success: boolean;

    /**
     * Error message if transformation failed.
     */
    error?: string;

    /**
     * Whether the file contained Testy DSL that was transformed.
     */
    hadTestyDSL: boolean;

    /**
     * Original file size in bytes.
     */
    originalSize: number;

    /**
     * Transformed file size in bytes.
     */
    transformedSize: number;
}

/**
 * Default configuration values.
 */
const DEFAULT_CONFIG: Partial<TransformConfig> = {
    preserveStructure: true,
    moduleFormat: 'auto',
    includeImports: true,
    overwrite: false,
    dryRun: false,
    verbose: false,
    extensions: ['.js', '.jsx', '.ts', '.tsx', '.mjs', '.cjs']
};

/**
 * The directory part of a glob pattern before its first wildcard segment
 * (`lib/a/*.js` -> `lib/a`, `src/index.ts` -> `src`; a `**` segment ends the base too).
 */
export function getGlobBase(pattern: string): string {
    const segments = pattern.split(/[\\/]/);
    const firstMagic = segments.findIndex(segment => /[*?[\]{}!()]/.test(segment));
    const staticSegments = firstMagic === -1 ? segments.slice(0, -1) : segments.slice(0, firstMagic);
    const base = staticSegments.join('/');
    return base === '' ? (pattern.startsWith('/') ? '/' : '.') : base;
}

/**
 * Transform a single file using the Testy Babel plugin.
 * With an output directory and preserveStructure, the output path is relative to `basePath`
 * (the static directory of the glob pattern that matched the file).
 */
export async function transformFile(
    inputFile: string,
    config: TransformConfig,
    basePath: string = getGlobBase(config.input[0] ?? '.')
): Promise<TransformResult> {
    const result: TransformResult = {
        inputFile,
        outputFile: '',
        success: false,
        hadTestyDSL: false,
        originalSize: 0,
        transformedSize: 0
    };

    try {
        // Read the input file
        const originalCode = await fs.readFile(inputFile, 'utf-8');
        result.originalSize = Buffer.byteLength(originalCode, 'utf-8');

        // Determine output file path
        if (config.outputDir) {
            if (config.preserveStructure) {
                // Preserve directory structure relative to the static part of the matching pattern;
                // a file outside that base (should not happen) is flattened rather than written outside outputDir
                const relativePath = path.relative(path.resolve(basePath), path.resolve(inputFile));
                result.outputFile = relativePath.startsWith('..') || path.isAbsolute(relativePath)
                    ? path.join(config.outputDir, path.basename(inputFile))
                    : path.join(config.outputDir, relativePath);
            } else {
                // Flatten to output directory
                result.outputFile = path.join(config.outputDir, path.basename(inputFile));
            }
        } else {
            // Transform in place
            result.outputFile = inputFile;
        }

        // Configure Babel transformation
        const babelOptions: TransformOptions = {
            filename: inputFile,
            plugins: [
                [testyPlugin, {
                    moduleFormat: config.moduleFormat,
                    includeImports: config.includeImports
                }]
            ],
            parserOpts: {
                plugins: ['jsx', 'typescript'],
                strictMode: false
            },
            generatorOpts: {
                retainLines: false,
                compact: false
            },
            sourceMaps: false,
            configFile: false,
            babelrc: false
        };

        // Transform the code
        const transformResult = transformSync(originalCode, babelOptions);

        if (!transformResult || !transformResult.code) {
            throw new Error('Babel transformation returned no code');
        }

        const transformedCode = transformResult.code;
        result.transformedSize = Buffer.byteLength(transformedCode, 'utf-8');

        // Check if any transformation actually occurred (had Testy DSL)
        // More sophisticated check: look for __testy_validate calls in the transformed code
        // but ignore just the import statements that the plugin always adds
        const hasTestyValidateCalls = transformedCode.includes('__testy_validate({');
        const originalHadTestyCalls = originalCode.includes('testy(');

        // Only consider it a meaningful transformation if:
        // 1. The original had testy() calls AND the transformed has __testy_validate({}) calls
        // 2. OR there's a significant size increase indicating real transformation
        result.hadTestyDSL = hasTestyValidateCalls && originalHadTestyCalls;

        if (!config.dryRun) {
            // Ensure output directory exists
            await fs.mkdir(path.dirname(result.outputFile), { recursive: true });

            // Check if file exists and overwrite is disabled
            if (!config.overwrite) {
                try {
                    await fs.access(result.outputFile);
                    throw new Error(`Output file exists and overwrite is disabled: ${result.outputFile}`);
                } catch (err: any) {
                    if (err.code !== 'ENOENT') {
                        throw err;
                    }
                }
            }

            // Write the transformed code
            await fs.writeFile(result.outputFile, transformedCode, 'utf-8');
        }

        result.success = true;

        if (config.verbose) {
            const status = result.hadTestyDSL ? chalk.green('TRANSFORMED') : chalk.yellow('NO CHANGE');
            const sizeInfo = `${result.originalSize} → ${result.transformedSize} bytes`;
            logger.info(`${status} ${inputFile} → ${result.outputFile} (${sizeInfo})`);
        }

    } catch (error: any) {
        result.error = error.message;
        result.success = false;

        if (config.verbose) {
            logger.error(`${chalk.red('ERROR')} ${inputFile}: ${error.message}`);
        }
    }

    return result;
}

/**
 * Transform multiple files based on glob patterns.
 */
export async function transformFiles(config: TransformConfig): Promise<TransformResult[]> {
    const mergedConfig = { ...DEFAULT_CONFIG, ...config };
    const results: TransformResult[] = [];

    // Expand glob patterns to get file list (file -> base directory of the pattern that matched it)
    const allFiles = new Map<string, string>();

    for (const pattern of mergedConfig.input) {
        try {
            const files = await glob(pattern, {
                ignore: ['node_modules/**', '**/node_modules/**'],
                absolute: true
            });

            for (const file of files) {
                // Check if file has a supported extension
                const ext = path.extname(file);
                if (mergedConfig.extensions!.includes(ext) && !allFiles.has(file)) {
                    allFiles.set(file, getGlobBase(pattern));
                }
            }
        } catch (error: any) {
            logger.error(`Error expanding pattern "${pattern}": ${error.message}`);
        }
    }

    const fileList = Array.from(allFiles.keys()).sort();

    if (fileList.length === 0) {
        logger.warn('No files found matching the input patterns');
        return results;
    }

    logger.info(`Found ${fileList.length} file(s) to process`);

    // Process each file
    for (const file of fileList) {
        const result = await transformFile(file, mergedConfig, allFiles.get(file));
        results.push(result);
    }

    return results;
}

/**
 * Print a summary of transformation results.
 */
export function printSummary(results: TransformResult[], config: TransformConfig): void {
    const successful = results.filter(r => r.success);
    const failed = results.filter(r => !r.success);
    const transformed = successful.filter(r => r.hadTestyDSL);
    const unchanged = successful.filter(r => !r.hadTestyDSL);

    console.log('\n' + chalk.bold('Transformation Summary:'));
    console.log(`${chalk.green('✓')} ${successful.length} file(s) processed successfully`);

    if (transformed.length > 0) {
        console.log(`${chalk.blue('⚡')} ${transformed.length} file(s) contained Testy DSL and were transformed`);
    }

    if (unchanged.length > 0) {
        console.log(`${chalk.yellow('○')} ${unchanged.length} file(s) had no Testy DSL (unchanged)`);
    }

    if (failed.length > 0) {
        console.log(`${chalk.red('✗')} ${failed.length} file(s) failed to process`);

        if (config.verbose) {
            console.log('\nErrors:');
            for (const result of failed) {
                console.log(`  ${chalk.red('•')} ${result.inputFile}: ${result.error}`);
            }
        }
    }

    if (config.dryRun) {
        console.log(chalk.gray('\n(Dry run - no files were modified)'));
    }
}
