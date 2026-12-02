# Testy Development Plan - Phase 4 and Beyond

## Phase 4: Runtime Implementation (Week 7)

### Overview

Phase 4 focuses on implementing the runtime verification function that consumes the transformed code from the Babel plugin and produces detailed error reports.

### Key Objectives

1. **Runtime Verification Function**: Implement `_testy_verify()` that executes transformed code
2. **Error Formatting**: Create comprehensive error formatting system
3. **Context Building**: Handle context from with() expressions
4. **Integration**: Ensure seamless integration with transformed code

### Implementation Details

#### 1. Runtime Package Setup

```bash
mkdir -p packages/runtime/src
cd packages/runtime
pnpm init
```

**packages/runtime/package.json**:
```json
{
  "name": "@grokwich/testy-runtime",
  "version": "0.0.1",
  "type": "module",
  "main": "./dist/index.js",
  "types": "./dist/index.d.ts",
  "scripts": {
    "build": "tsc -b",
    "test": "vitest",
    "clean": "rm -rf dist"
  },
  "dependencies": {
    "@grokwich/testy-core": "workspace:*"
  }
}
```

#### 2. Runtime Verification Function

**packages/runtime/src/verify.ts**:
```typescript
import { VerificationError } from '@grokwich/testy-core';
import { formatError } from './formatter.js';

export interface VerifyMetadata {
  source: string;
  message?: string;
  tree: ExpressionTree;
  parts: Array<{
    code: string;
    path: string;
    varName: string;
  }>;
  withExpressions?: Record<string, {
    source: string;
    tree: ExpressionTree;
    parts: Array<ExpressionPart>;
  }>;
  contextOrder?: string[];
}

export function _testy_verify(fn: () => any, metadata: VerifyMetadata): void {
  try {
    const results = fn();

    if (!results.result) {
      throw new VerificationError({
        config: { name: 'verify', enabled: true },
        value: results.result,
        message: formatError(results, metadata),
        context: results.context,
        metadata
      });
    }
  } catch (error) {
    if (error instanceof VerificationError) {
      throw error;
    }

    throw new VerificationError({
      config: { name: 'verify', enabled: true },
      value: undefined,
      message: `Runtime error: ${error.message}`,
      metadata,
      originalError: error
    });
  }
}
```

#### 3. Error Formatter

**packages/runtime/src/formatter.ts**:
```typescript
export function formatError(results: any, metadata: VerifyMetadata): string {
  const lines: string[] = [];

  lines.push(`FAILED: Verification failed`);
  lines.push(`Location: ${metadata.location || 'unknown'}`);

  if (metadata.message) {
    lines.push(`Message: ${interpolateTemplate(metadata.message, results.context)}`);
  }

  lines.push(`\nverify(${metadata.source}):`);

  // Format main expression
  metadata.parts.forEach((part, index) => {
    const value = results[part.path];
    const isError = part.path === 'result' && !value;

    lines.push(`${index + 1}. ${part.code} → ${formatValue(value)}${isError ? ' ✗' : ''}`);
  });

  // Format with expressions
  if (metadata.withExpressions && metadata.contextOrder) {
    metadata.contextOrder.forEach(name => {
      const withExpr = metadata.withExpressions![name];

      lines.push(`\nwith("${name}", ${withExpr.source}):`);

      withExpr.parts.forEach((part, index) => {
        const value = results[part.path];
        lines.push(`${index + 1}. ${part.code} → ${formatValue(value)}`);
      });
    });
  }

  // Show final context
  if (results.context) {
    lines.push('\nContext:');
    Object.entries(results.context).forEach(([key, value]) => {
      lines.push(`- ${key}: ${formatValue(value)}`);
    });
  }

  return lines.join('\n');
}

function formatValue(value: unknown): string {
  if (value === undefined) return 'undefined';
  if (value === null) return 'null';
  if (typeof value === 'string') return `"${value}"`;
  if (typeof value === 'object') {
    try {
      return JSON.stringify(value);
    } catch {
      return '[Object]';
    }
  }
  return String(value);
}

function interpolateTemplate(template: string, context: Record<string, any>): string {
  return template.replace(/#{([^}]+)}/g, (_, key) => {
    return String(context[key] ?? `#{${key}}`);
  });
}
```

## Phase 5: CLI Implementation (Week 8)

### Overview

Phase 5 creates command-line tools for transforming JavaScript files in projects that don't use Babel, as well as utilities for project initialization.

### Key Objectives

1. **CLI Tool**: Create command-line interface for transformations
2. **File Processing**: Handle bulk file transformations
3. **Project Initialization**: Provide setup commands
4. **Source Map Support**: Maintain debugging capabilities

### Implementation Details

#### 1. CLI Package Setup

```bash
mkdir -p packages/cli/src
cd packages/cli
pnpm init
```

**packages/cli/package.json**:
```json
{
  "name": "@grokwich/testy-cli",
  "version": "0.0.1",
  "type": "module",
  "bin": {
    "testy": "./dist/index.js"
  },
  "scripts": {
    "build": "tsc -b",
    "test": "vitest",
    "clean": "rm -rf dist"
  },
  "dependencies": {
    "@babel/core": "^7.0.0",
    "@grokwich/testy-babel-plugin": "workspace:*",
    "commander": "^10.0.0",
    "glob": "^10.0.0",
    "chalk": "^5.0.0"
  }
}
```

#### 2. CLI Implementation

**packages/cli/src/index.ts**:
```typescript
#!/usr/bin/env node
import { program } from 'commander';
import { transform } from './commands/transform.js';
import { init } from './commands/init.js';

program
  .name('testy')
  .description('CLI tools for the Testy assertion library')
  .version('1.0.0');

program
  .command('transform')
  .description('Transform JavaScript files')
  .argument('<pattern>', 'Glob pattern for files')
  .option('-o, --outDir <dir>', 'Output directory')
  .option('-v, --verbose', 'Enable verbose logging')
  .option('--sourceMaps', 'Generate source maps', true)
  .action(transform);

program
  .command('init')
  .description('Initialize Testy in your project')
  .option('--typescript', 'Setup for TypeScript project')
  .option('--babel', 'Add Babel configuration')
  .action(init);

program.parse();
```

#### 3. Transform Command

**packages/cli/src/commands/transform.ts**:
```typescript
import { glob } from 'glob';
import * as babel from '@babel/core';
import * as fs from 'fs';
import * as path from 'path';
import chalk from 'chalk';
import testyBabelPlugin from '@grokwich/testy-babel-plugin';

export async function transform(pattern: string, options: any) {
  const files = await glob(pattern);

  console.log(chalk.blue(`Found ${files.length} files to transform`));

  let successCount = 0;
  let errorCount = 0;

  for (const file of files) {
    try {
      const source = fs.readFileSync(file, 'utf8');

      const result = babel.transformSync(source, {
        plugins: [testyBabelPlugin],
        filename: file,
        sourceMaps: options.sourceMaps
      });

      if (!result || !result.code) {
        console.error(chalk.red(`Error transforming ${file}: No output generated`));
        errorCount++;
        continue;
      }

      const outputFile = options.outDir
        ? path.join(options.outDir, path.relative(process.cwd(), file))
        : file;

      if (options.outDir) {
        const outputDir = path.dirname(outputFile);
        fs.mkdirSync(outputDir, { recursive: true });
      }

      fs.writeFileSync(outputFile, result.code);

      if (result.map && options.sourceMaps) {
        fs.writeFileSync(`${outputFile}.map`, JSON.stringify(result.map));
      }

      if (options.verbose) {
        console.log(chalk.green(`✓ Transformed: ${file}`));
      }

      successCount++;
    } catch (error) {
      console.error(chalk.red(`✗ Error processing ${file}:`), error);
      errorCount++;
    }
  }

  console.log(chalk.blue(`\nTransformation complete:`));
  console.log(chalk.green(`  ✓ ${successCount} files transformed`));
  if (errorCount > 0) {
    console.log(chalk.red(`  ✗ ${errorCount} files failed`));
  }
}
```

#### 4. Init Command

**packages/cli/src/commands/init.ts**:
```typescript
import * as fs from 'fs';
import * as path from 'path';
import chalk from 'chalk';

export async function init(options: any) {
  console.log(chalk.blue('Initializing Testy in your project...'));

  // Check if package.json exists
  const packageJsonPath = path.join(process.cwd(), 'package.json');
  if (!fs.existsSync(packageJsonPath)) {
    console.error(chalk.red('Error: package.json not found. Please run npm init first.'));
    process.exit(1);
  }

  // Add Testy to dependencies
  const packageJson = JSON.parse(fs.readFileSync(packageJsonPath, 'utf8'));
  packageJson.devDependencies = packageJson.devDependencies || {};
  packageJson.devDependencies['@grokwich/testy'] = '^1.0.0';

  if (options.babel) {
    packageJson.devDependencies['@grokwich/testy-babel-plugin'] = '^1.0.0';

    // Create babel.config.js
    const babelConfig = `module.exports = {
  plugins: [
    '@grokwich/testy-babel-plugin'
  ]
};`;

    fs.writeFileSync('babel.config.js', babelConfig);
    console.log(chalk.green('✓ Created babel.config.js'));
  }

  if (options.typescript) {
    // Add TypeScript configuration
    const tsConfig = {
      compilerOptions: {
        // ... TypeScript options
      }
    };

    fs.writeFileSync('tsconfig.json', JSON.stringify(tsConfig, null, 2));
    console.log(chalk.green('✓ Created tsconfig.json'));
  }

  fs.writeFileSync(packageJsonPath, JSON.stringify(packageJson, null, 2));
  console.log(chalk.green('✓ Updated package.json'));

  console.log(chalk.blue('\nNext steps:'));
  console.log('1. Run npm install');
  console.log('2. Start using Testy in your code!');
}
```

## Phase 6: Main Package Assembly (Week 9-10)

### Overview

Phase 6 assembles all the individual packages into the main Testy package that users will install.

### Key Objectives

1. **Package Assembly**: Create the main entry point
2. **Export Management**: Properly export all public APIs
3. **Documentation**: Generate comprehensive documentation
4. **Testing**: End-to-end integration testing

### Implementation Details

#### 1. Main Package Setup

```bash
mkdir -p packages/testy/src
cd packages/testy
pnpm init
```

**packages/testy/package.json**:
```json
{
  "name": "@grokwich/testy",
  "version": "0.0.1",
  "type": "module",
  "main": "./dist/index.js",
  "types": "./dist/index.d.ts",
  "exports": {
    ".": {
      "types": "./dist/index.d.ts",
      "import": "./dist/index.js"
    }
  },
  "scripts": {
    "build": "tsc -b",
    "test": "vitest"
  },
  "dependencies": {
    "@grokwich/testy-core": "workspace:*",
    "@grokwich/testy-matchers": "workspace:*",
    "@grokwich/testy-runtime": "workspace:*"
  },
  "peerDependencies": {
    "@grokwich/testy-babel-plugin": "workspace:*"
  }
}
```

#### 2. Main Entry Point

**packages/testy/src/index.ts**:
```typescript
// Re-export core functionality
export * from '@grokwich/testy-core';
export * from '@grokwich/testy-matchers';

// Re-export runtime for direct import if needed
export { _testy_verify } from '@grokwich/testy-runtime';

// Re-export primary functions
export {
  verify,
  assert,
  expect,
  testy,
  createVerify
} from '@grokwich/testy-core';

// Export types
export type {
  VerifyChain,
  VerifyConfig,
  VerifyFunction,
  ValidationResult,
  VerificationError
} from '@grokwich/testy-core';
```

## Future Phases

### Phase 7: Advanced Features

1. **Async Support**: Enhanced support for Promise-based assertions
2. **Custom Reporters**: Pluggable error reporting formats
3. **IDE Integration**: VS Code extension for better DX
4. **Performance Optimization**: Caching and incremental transforms

### Phase 8: Ecosystem Development

1. **Framework Integrations**: Jest, Mocha, Vitest plugins
2. **Build Tool Plugins**: Webpack, Rollup, Vite support
3. **Extension Marketplace**: Community-contributed extensions
4. **Documentation Site**: Interactive examples and guides

### Phase 9: Enterprise Features

1. **Error Tracking**: Integration with error monitoring services
2. **Performance Monitoring**: Assertion performance metrics
3. **Team Collaboration**: Shared configuration and rules
4. **Security Scanning**: Assertion security best practices

## Development Workflow

### Common Commands

```bash
# Build all packages
pnpm build

# Run all tests
pnpm test

# Clean all builds
pnpm clean

# Develop with watch mode
pnpm turbo run build --watch

# Run specific package test
pnpm --filter @grokwich/testy-core test
```

### Publishing Process

```bash
# Check for build errors
pnpm build

# Run all tests
pnpm test

# Update versions
pnpm version patch

# Publish to npm
pnpm publish -r
```

## Success Metrics

### Technical Metrics
- 100% test coverage on core packages
- < 50ms build time per package
- < 10KB core bundle size (minified + gzipped)
- Zero runtime overhead when disabled

### Quality Metrics
- All tests passing in CI
- No TypeScript errors
- ESLint compliance
- Cross-platform compatibility

### Adoption Metrics
- Complete API documentation
- Comprehensive examples
- Clear migration guides
- Active community engagement

## Risk Management

### Technical Risks
1. **AST Transformation Complexity**: Mitigate with extensive testing
2. **Performance Impact**: Regular benchmarking and optimization
3. **Build Tool Compatibility**: Test with major build systems
4. **Type Safety**: Comprehensive TypeScript testing

### Adoption Risks
1. **Learning Curve**: Provide clear documentation and examples
2. **Migration Effort**: Create migration tools and guides
3. **Community Support**: Build active community channels
4. **Enterprise Adoption**: Address security and compliance needs

## Conclusion

This development plan provides a comprehensive roadmap for building Testy from core functionality through advanced features. Each phase builds on previous work while maintaining clear objectives and success criteria. The modular architecture ensures maintainability and extensibility as the project grows.
