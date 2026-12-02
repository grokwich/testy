/**
 * Command-line interface for the Testy CLI.
 * This module defines the CLI commands and options.
 */

import { Command } from 'commander';
import chalk from 'chalk';
import * as path from 'path';
import { transformFiles, printSummary, TransformConfig } from './transform.js';
import { generateConfig, ConfigGeneratorOptions } from './config-generator.js';
import { getLogger, LogLevel, resetConfig } from '@grokwich/testy-shared';

const logger = getLogger('testy-cli', LogLevel.INFO);

/**
 * Create and configure the CLI program.
 */
export function createProgram(): Command {
    const program = new Command();

    program
        .name('testy-cli')
        .description('Transform Testy DSL expressions into runtime validation calls')
        .version('0.1.0');

    // Transform command
    program
        .command('transform')
        .alias('t')
        .description('Transform files containing Testy DSL')
        .argument('<input...>', 'Input file patterns (glob patterns supported)')
        .option('-o, --output <dir>', 'Output directory for transformed files')
        .option('--no-preserve-structure', 'Flatten output files (don\'t preserve directory structure)')
        .option('-f, --format <format>', 'Module format for imports: esm, cjs, auto', 'auto')
        .option('--no-imports', 'Don\'t include import statements for runtime functions')
        .option('--overwrite', 'Overwrite existing output files')
        .option('--dry-run', 'Show what would be transformed without writing files')
        .option('-v, --verbose', 'Show detailed output')
        .option('-e, --extensions <exts>', 'File extensions to process (comma-separated)', '.js,.jsx,.ts,.tsx,.mjs,.cjs')
        .action(async (input: string[], options: any) => {
            try {
                const config: TransformConfig = {
                    input,
                    outputDir: options.output,
                    preserveStructure: options.preserveStructure,
                    moduleFormat: options.format,
                    includeImports: options.imports,
                    overwrite: Boolean(options.overwrite),
                    dryRun: Boolean(options.dryRun),
                    verbose: Boolean(options.verbose),
                    extensions: options.extensions.split(',').map((ext: string) => ext.trim())
                };

                console.log(chalk.blue.bold('🧪 Testy CLI - Transform Mode\n'));

                if (config.verbose) {
                    console.log('Configuration:');
                    console.log(`  Input patterns: ${config.input.join(', ')}`);
                    console.log(`  Output directory: ${config.outputDir || '(in-place)'}`);
                    console.log(`  Preserve structure: ${config.preserveStructure}`);
                    console.log(`  Module format: ${config.moduleFormat}`);
                    console.log(`  Include imports: ${config.includeImports}`);
                    console.log(`  Overwrite files: ${config.overwrite}`);
                    console.log(`  Dry run: ${config.dryRun}`);
                    console.log(`  Extensions: ${config.extensions?.join(', ')}`);
                    console.log('');
                }

                const results = await transformFiles(config);
                printSummary(results, config);

                // Exit with error code if any transformations failed
                const failedCount = results.filter(r => !r.success).length;
                if (failedCount > 0) {
                    process.exit(1);
                }

            } catch (error: any) {
                logger.error(`Transform command failed: ${error.message}`);
                if (options.verbose) {
                    console.error(error.stack);
                }
                process.exit(1);
            }
        });

    // Watch command (future enhancement)
    program
        .command('watch')
        .alias('w')
        .description('Watch files for changes and transform automatically (coming soon)')
        .argument('<input...>', 'Input file patterns to watch')
        .action(() => {
            console.log(chalk.yellow('⚠️  Watch mode is not yet implemented'));
            console.log('For now, you can use a file watcher like nodemon:');
            console.log('  npx nodemon --exec "testy-cli transform src/**/*.js" --ext js,ts');
            process.exit(1);
        });

    // Config command group
    const configCommand = program
        .command('config')
        .description('Configuration management commands');

    // Config init command
    configCommand
        .command('init')
        .description('Generate a Testy configuration file')
        .option('-f, --format <format>', 'Output format: ts, js, json', 'ts')
        .option('-o, --output <file>', 'Output file path (defaults to ./testy.config.<format>)')
        .option('--force', 'Overwrite existing config file')
        .option('--minimal', 'Generate minimal config (only runtime section)')
        .action(async (options: any) => {
            try {
                console.log(chalk.blue.bold('🧪 Testy CLI - Config Generator\n'));

                // Reset config to avoid JSON import issues
                resetConfig();

                const config: ConfigGeneratorOptions = {
                    format: options.format,
                    output: options.output,
                    force: options.force,
                    minimal: options.minimal
                };

                if (!['ts', 'js', 'json'].includes(config.format)) {
                    throw new Error(`Unsupported format: ${config.format}. Use ts, js, or json.`);
                }

                console.log(`Generating ${config.minimal ? 'minimal ' : ''}Testy configuration file...`);
                const outputPath = await generateConfig(config);

                console.log(chalk.green(`\n✅ Configuration file generated successfully!`));
                console.log(`\nFile: ${chalk.cyan(outputPath)}`);
                console.log(`\nTo use this configuration in your application:`);
                const relativePath = path.relative(process.cwd(), outputPath);
                const importPath = (path.isAbsolute(relativePath) ? relativePath : './' + relativePath)
                    .replace(/\\/g, '/')
                    .replace(/\.ts$/, '.js');
                const importAttr = importPath.endsWith('.json') ? " with { type: 'json' }" : '';
                console.log(`\n  ${chalk.yellow(`import config from '${importPath}'${importAttr};`)}`);
                console.log(`  ${chalk.yellow(`import { overrideTestyConfig } from '@grokwich/testy-shared';`)}`);
                console.log(`  ${chalk.yellow(`overrideTestyConfig(config.runtime);`)}`);

            } catch (error: any) {
                logger.error(`Config generation failed: ${error.message}`);
                console.error(chalk.red(`\n❌ Error: ${error.message}`));
                process.exit(1);
            }
        });

    // Info command
    program
        .command('info')
        .description('Show information about Testy CLI')
        .action(() => {
            console.log(chalk.blue.bold('🧪 Testy CLI'));
            console.log('');
            console.log('A command-line tool for transforming Testy DSL expressions');
            console.log('into runtime validation calls using the Babel transformation pipeline.');
            console.log('');
            console.log(chalk.bold('Features:'));
            console.log('  • Transform files containing Testy DSL expressions');
            console.log('  • Support for TypeScript, JavaScript, JSX files');
            console.log('  • Configurable module formats (ESM, CommonJS, auto-detect)');
            console.log('  • Batch processing with glob patterns');
            console.log('  • Dry-run mode for safe testing');
            console.log('  • Preserve or flatten directory structures');
            console.log('  • Generate project configuration files');
            console.log('');
            console.log(chalk.bold('Examples:'));
            console.log('  testy-cli transform src/**/*.js --output dist/');
            console.log('  testy-cli transform "src/*.ts" --format esm --verbose');
            console.log('  testy-cli transform . --dry-run --no-imports');
            console.log('  testy-cli config init --format ts');
            console.log('  testy-cli config init --output ./config/testy.config.js --force');
            console.log('');
            console.log('For more help: testy-cli --help');
        });

    return program;
}

/**
 * Run the CLI with the provided arguments.
 */
export async function runCLI(argv: string[] = process.argv): Promise<void> {
    const program = createProgram();

    // Handle uncaught exceptions
    process.on('uncaughtException', (error) => {
        logger.error('Uncaught exception:', error);
        process.exit(1);
    });

    process.on('unhandledRejection', (reason) => {
        logger.error(`Unhandled rejection: ${reason}`);
        process.exit(1);
    });

    try {
        await program.parseAsync(argv);
    } catch (error: any) {
        logger.error(`CLI error: ${error.message}`);
        process.exit(1);
    }
}
