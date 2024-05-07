# Testy Development Plan - Phase 3 (Revised): Babel Plugin and Extensions

## Overview

Phase 3 builds on the complete transformation system and chain API from Phases 1 and 2 to add automated transformation via a Babel plugin, advanced extension mechanisms, and integration with build tools. This phase focuses on making Testy easy to adopt in various environments without manual transformation.

## Timeline

Weeks 7-9

## Key Objectives

1. **Babel Plugin**: Create a Babel plugin for automatic transformation of verify expressions.

2. **Extension Framework**: Build a comprehensive extension system for custom verification types.

3. **Build Tool Integration**: Ensure seamless integration with various build systems.

4. **CLI Tool**: Implement a command-line interface for transformation and setup.

5. **Performance Optimization**: Optimize transformation and runtime performance.

## Implementation Approach

### 1. Babel Plugin Development

- Implement a Babel plugin to detect and transform verify expressions
- Support automatic transformation of verify chains
- Preserve source maps for debugging
- Handle all expression types consistently
- Support configuration options for customization

```typescript
import { PluginObj, NodePath } from '@babel/core';
import { CallExpression } from '@babel/types';
import { transformExpression } from './transform';
import { isVerifyFunction, detectVerifyChain } from './utils';

export default function testyBabelPlugin(): PluginObj {
  return {
    visitor: {
      CallExpression(path: NodePath<CallExpression>) {
        // Check if this is a verify() call
        if (isVerifyFunction(path.node.callee)) {
          // Detect if it's part of a chain (verify().with().msg())
          const chain = detectVerifyChain(path);
          
          if (chain) {
            transformVerifyChain(chain);
          } else {
            transformSingleVerify(path);
          }
        }
      }
    }
  };
}

function transformSingleVerify(path: NodePath<CallExpression>) {
  const expr = path.node.arguments[0];
  
  // Transform the expression
  const result = transformExpression(expr);
  
  // Create function that returns results
  const resultsFn = createArrowFunction(
    result.declarations,
    createReturnStatement(createResultsObject(result))
  );
  
  // Create metadata object
  const metadata = createMetadata(expr, result);
  
  // Replace with instrumented call
  path.replaceWith(
    createCallExpression(
      createIdentifier('_testy_verify'),
      [resultsFn, metadata]
    )
  );
}

function transformVerifyChain(chain) {
  const { verifyCall, withCalls, msgCall } = chain;
  
  // Transform main verify expression
  const mainExpr = verifyCall.arguments[0];
  const mainResult = transformExpression(mainExpr);
  
  // Transform with expressions
  const withResults = withCalls.map(call => ({
    name: call.arguments[0].value,
    transform: transformExpression(call.arguments[1])
  }));
  
  // Create combined evaluation function
  const evaluationFn = createChainEvaluationFunction(
    mainResult,
    withResults
  );
  
  // Create comprehensive metadata
  const metadata = createChainMetadata(
    mainExpr,
    mainResult,
    withResults,
    msgCall
  );
  
  // Replace entire chain with instrumented call
  chain.rootPath.replaceWith(
    createCallExpression(
      createIdentifier('_testy_verify'),
      [evaluationFn, metadata]
    )
  );
}
```

### 2. Extension Framework

- Create a flexible extension system for custom verification types
- Implement extension registration mechanism
- Support runtime type detection for extensions
- Allow composition of extensions
- Provide TypeScript type definitions for extensions

```typescript
export interface VerifyExtension<T> {
  name: string;
  typeGuard: (value: unknown) => value is T;
  methods: Record<string, (...args: any[]) => any>;
}

const extensions = new Map<string, VerifyExtension<any>>();

export function registerExtension<T>(extension: VerifyExtension<T>): void {
  extensions.set(extension.name, extension);
}

export function getExtensionsForValue(value: unknown): Array<VerifyExtension<any>> {
  return Array.from(extensions.values()).filter(ext => ext.typeGuard(value));
}

export function enhanceChainWithExtensions<T>(chain: VerifyChain<T>, value: T): VerifyChain<T> {
  const matchingExtensions = getExtensionsForValue(value);
  
  for (const extension of matchingExtensions) {
    for (const [methodName, method] of Object.entries(extension.methods)) {
      if (!(methodName in chain)) {
        Object.defineProperty(chain, methodName, {
          value: function(...args: any[]) {
            return method.apply(chain, [value, ...args]);
          },
          configurable: true,
          enumerable: true
        });
      }
    }
  }
  
  return chain;
}
```

### 3. Build Tool Integration

- Create integrations for common build tools:
  - Webpack loader
  - Rollup plugin
  - ESBuild plugin
  - TypeScript compiler plugin
- Support configuration options for each build tool
- Ensure source map preservation
- Handle production builds appropriately

```typescript
// Webpack loader
export default function testyWebpackLoader(source: string): string {
  // Get loader options
  const options = this.getOptions();
  
  // Skip in production mode if configured
  if (options.disableInProduction && process.env.NODE_ENV === 'production') {
    return source;
  }
  
  // Transform the code
  const result = transform(source, {
    filename: this.resourcePath,
    sourceMaps: this.sourceMap,
    ...options
  });
  
  // Handle source maps
  if (this.sourceMap && result.map) {
    this.callback(null, result.code, result.map);
    return;
  }
  
  return result.code;
}

// Rollup plugin
export function testyRollupPlugin(options = {}): Plugin {
  return {
    name: 'testy-transform',
    
    transform(code, id) {
      // Skip in production mode if configured
      if (options.disableInProduction && process.env.NODE_ENV === 'production') {
        return null;
      }
      
      // Skip non-JS/TS files
      if (!id.match(/\.(js|jsx|ts|tsx)$/)) {
        return null;
      }
      
      // Transform the code
      const result = transform(code, {
        filename: id,
        sourceMaps: true,
        ...options
      });
      
      return {
        code: result.code,
        map: result.map
      };
    }
  };
}
```

### 4. CLI Tool Implementation

- Create a command-line interface for transformation and setup
- Support transforming JavaScript files without a build step
- Provide project initialization commands
- Handle configuration management
- Support various output formats

```typescript
import { Command } from 'commander';
import { transform } from './transform';
import { glob } from 'glob';
import { readFileSync, writeFileSync, mkdirSync } from 'fs';
import { dirname, join, relative } from 'path';

const program = new Command();

program
  .name('testy')
  .description('CLI for the Testy assertion library')
  .version('1.0.0');

program
  .command('transform')
  .description('Transform JavaScript files')
  .argument('<pattern>', 'Glob pattern for files to transform')
  .option('-o, --out-dir <dir>', 'Output directory')
  .option('--source-maps', 'Generate source maps', true)
  .option('--keep-original', 'Keep original files')
  .action(async (pattern, options) => {
    const files = await glob(pattern);
    
    console.log(`Found ${files.length} files to transform`);
    
    for (const file of files) {
      try {
        const source = readFileSync(file, 'utf8');
        
        const result = transform(source, {
          filename: file,
          sourceMaps: options.sourceMaps
        });
        
        const outputFile = options.outDir
          ? join(options.outDir, relative(process.cwd(), file))
          : file;
        
        if (options.outDir) {
          mkdirSync(dirname(outputFile), { recursive: true });
        }
        
        writeFileSync(
          options.outDir || options.keepOriginal ? outputFile : file,
          result.code
        );
        
        if (options.sourceMaps && result.map) {
          writeFileSync(`${outputFile}.map`, JSON.stringify(result.map));
        }
        
        console.log(`Transformed: ${file}`);
      } catch (error) {
        console.error(`Error transforming ${file}:`, error);
      }
    }
  });

program
  .command('init')
  .description('Initialize Testy in your project')
  .option('--typescript', 'Setup for TypeScript')
  .option('--babel', 'Add Babel configuration')
  .option('--webpack', 'Add Webpack configuration')
  .action((options) => {
    console.log('Initializing Testy in your project');
    
    // Add dependencies to package.json
    // Create configuration files
    // Set up build scripts
  });

program.parse();
```

### 5. Performance Optimization

- Optimize transformation process for better performance:
  - Caching transformed expressions
  - Incremental transformation for watch mode
  - Minimal runtime overhead
  - Tree-shaking friendly exports
- Implement smart error formatting that only runs on failure
- Optimize extension system for runtime performance

```typescript
// Transformation cache
const transformCache = new Map<string, TransformResult>();

export function transformExpression(node: Node, options: TransformOptions = {}): TransformResult {
  // Generate cache key
  const cacheKey = generateCacheKey(node, options);
  
  // Check cache first
  if (options.cache !== false && transformCache.has(cacheKey)) {
    return transformCache.get(cacheKey)!;
  }
  
  // Perform transformation
  const result = doTransformExpression(node, options);
  
  // Cache result
  if (options.cache !== false) {
    transformCache.set(cacheKey, result);
  }
  
  return result;
}

// Optimized error formatting that only processes on failure
function _testy_verify(fn: () => any, metadata: any): void {
  try {
    const results = fn();
    
    if (!results.result) {
      // Only format error on failure
      const errorMessage = formatError(results, metadata);
      
      throw new VerificationError({
        metadata,
        values: results,
        message: errorMessage
      });
    }
  } catch (error) {
    // Handle and enhance errors
    throw enhanceError(error, metadata);
  }
}
```

## Deliverables

### 1. Enhanced Package Structure

```
packages/
├── babel-plugin/               # Babel plugin for transformation
│   ├── src/
│   │   ├── index.ts            # Plugin entry point
│   │   ├── utils.ts            # Utility functions
│   │   └── metadata.ts         # Metadata generation
│   └── package.json
├── transform/                  # Core transformation system
│   ├── src/
│   │   ├── transform.ts        # Expression transformation
│   │   ├── verify.ts           # Runtime verification
│   │   └── error.ts            # Error handling
│   └── package.json
├── extensions/                 # Extension framework
│   ├── src/
│   │   ├── core.ts             # Extension core
│   │   ├── registry.ts         # Extension registry
│   │   └── builtin/            # Built-in extensions
│   │       ├── date.ts         # Date verification
│   │       ├── number.ts       # Number verification
│   │       └── regex.ts        # RegExp verification
│   └── package.json
├── cli/                        # Command-line interface
│   ├── src/
│   │   ├── index.ts            # CLI entry point
│   │   ├── commands/           # CLI commands
│   │   │   ├── transform.ts    # Transform command
│   │   │   └── init.ts         # Init command
│   │   └── templates/          # Project templates
│   └── package.json
├── build-tools/                # Build tool integrations
│   ├── src/
│   │   ├── webpack.ts          # Webpack loader
│   │   ├── rollup.ts           # Rollup plugin
│   │   ├── esbuild.ts          # ESBuild plugin
│   │   └── typescript.ts       # TypeScript plugin
│   └── package.json
└── testy/                      # Main package
    ├── src/
    │   └── index.ts            # Main entry point
    └── package.json
```

### 2. Babel Plugin Interface

```typescript
interface BabelPluginOptions {
  // Disable in production builds
  disableInProduction?: boolean;
  
  // Custom runtime function name
  runtimeName?: string;
  
  // Verification names to transform
  verifyNames?: string[];
  
  // Source map options
  sourceMaps?: boolean;
  
  // Cache options
  cache?: boolean;
}

// Usage in Babel config
/*
module.exports = {
  plugins: [
    ['@cmdr-dev/testy-babel-plugin', {
      disableInProduction: true,
      verifyNames: ['verify', 'assert', 'expect']
    }]
  ]
}
*/
```

### 3. Extension System Interface

```typescript
export interface VerifyExtension<T> {
  // Unique extension name
  name: string;
  
  // Type guard function for runtime type detection
  typeGuard: (value: unknown) => value is T;
  
  // Extension methods
  methods: Record<string, (this: VerifyChain<T>, ...args: any[]) => VerifyChain<T>>;
}

// Extension registration API
export function registerExtension<T>(extension: VerifyExtension<T>): void;
export function unregisterExtension(name: string): void;
export function getExtension(name: string): VerifyExtension<any> | undefined;
export function getExtensionsForValue(value: unknown): VerifyExtension<any>[];

// Type augmentation for TypeScript
declare module '@cmdr-dev/testy' {
  interface TypedVerifyChain<T> {
    // Use conditional types to add extension methods
    T extends Date ? DateVerifyChain<T> :
    T extends RegExp ? RegExpVerifyChain<T> :
    VerifyChain<T>;
  }
}

// Example extension
const dateExtension: VerifyExtension<Date> = {
  name: 'date',
  typeGuard: (value): value is Date => value instanceof Date,
  methods: {
    isBefore(this: VerifyChain<Date>, date: Date): VerifyChain<Date> {
      return this._satisfies({
        valid: value < date,
        message: `Expected date to be before ${date}`
      });
    },
    isAfter(this: VerifyChain<Date>, date: Date): VerifyChain<Date> {
      return this._satisfies({
        valid: value > date,
        message: `Expected date to be after ${date}`
      });
    }
  }
};
```

### 4. CLI Interface

```
Usage: testy [options] [command]

CLI for the Testy assertion library

Options:
  -V, --version                output the version number
  -h, --help                   display help for command

Commands:
  transform [options] <pattern>  Transform JavaScript files
  init [options]               Initialize Testy in your project
  help [command]               display help for command

transform options:
  -o, --out-dir <dir>         Output directory
  --source-maps               Generate source maps (default: true)
  --keep-original             Keep original files

init options:
  --typescript                Setup for TypeScript
  --babel                     Add Babel configuration
  --webpack                   Add Webpack configuration
```

## Implementation Details

### 1. Babel Plugin Implementation

```typescript
import { PluginObj, NodePath } from '@babel/core';
import { CallExpression } from '@babel/types';

export default function testyBabelPlugin(babel: any, options: BabelPluginOptions = {}): PluginObj {
  const { types: t } = babel;
  
  // Default options
  const opts = {
    disableInProduction: true,
    runtimeName: '_testy_verify',
    verifyNames: ['verify', 'assert', 'expect', 'testy'],
    sourceMaps: true,
    cache: true,
    ...options
  };
  
  // Skip in production if configured
  if (opts.disableInProduction && process.env.NODE_ENV === 'production') {
    return { visitor: {} };
  }
  
  return {
    visitor: {
      CallExpression(path: NodePath<CallExpression>) {
        // Check if this is a verify() call
        if (isVerifyCall(path.node, opts.verifyNames)) {
          // Detect if it's part of a chain
          const chain = detectVerifyChain(path);
          
          if (chain) {
            transformVerifyChain(chain, t, opts);
          } else {
            transformSingleVerify(path, t, opts);
          }
        }
      }
    }
  };
}

function isVerifyCall(node: CallExpression, verifyNames: string[]): boolean {
  if (node.callee.type === 'Identifier') {
    return verifyNames.includes(node.callee.name);
  }
  return false;
}

function detectVerifyChain(path: NodePath<CallExpression>) {
  const calls = [];
  let current = path;
  let parent = path.parentPath;
  
  // Collect the verify() call
  calls.push({ 
    type: 'verify', 
    node: current.node, 
    path: current 
  });
  
  // Walk up the AST to find chained calls
  while (
    parent &&
    parent.isCallExpression() &&
    parent.node.callee.type === 'MemberExpression' &&
    parent.node.callee.object === current.node
  ) {
    const methodName = parent.node.callee.property.name;
    
    calls.push({
      type: methodName,
      node: parent.node,
      path: parent
    });
    
    current = parent;
    parent = parent.parentPath;
  }
  
  if (calls.length > 1) {
    return {
      calls,
      rootPath: calls[calls.length - 1].path
    };
  }
  
  return null;
}
```

### 2. Extension Registry Implementation

```typescript
// Extension registry
const extensions = new Map<string, VerifyExtension<any>>();

export function registerExtension<T>(extension: VerifyExtension<T>): void {
  if (!extension.name) {
    throw new Error('Extension must have a name');
  }
  
  if (typeof extension.typeGuard !== 'function') {
    throw new Error('Extension must have a typeGuard function');
  }
  
  if (!extension.methods || typeof extension.methods !== 'object') {
    throw new Error('Extension must have methods object');
  }
  
  extensions.set(extension.name, extension);
}

export function unregisterExtension(name: string): void {
  extensions.delete(name);
}

export function getExtension(name: string): VerifyExtension<any> | undefined {
  return extensions.get(name);
}

export function getExtensionsForValue(value: unknown): VerifyExtension<any>[] {
  return Array.from(extensions.values()).filter(ext => {
    try {
      return ext.typeGuard(value);
    } catch (error) {
      // Avoid breaking if typeGuard throws
      return false;
    }
  });
}

export function enhanceChainWithExtensions<T>(chain: VerifyChain<T>, value: T): VerifyChain<T> {
  const matchingExtensions = getExtensionsForValue(value);
  
  for (const extension of matchingExtensions) {
    for (const [methodName, method] of Object.entries(extension.methods)) {
      if (!(methodName in chain)) {
        Object.defineProperty(chain, methodName, {
          value: function(...args: any[]) {
            return method.apply(chain, args);
          },
          configurable: true,
          enumerable: true
        });
      }
    }
  }
  
  return chain;
}

// Extension helper for TypeScript integration
export function createVerifyExtension<T>(options: {
  name: string;
  typeGuard: (value: unknown) => value is T;
  methods: Record<string, (this: VerifyChain<T>, ...args: any[]) => VerifyChain<T>>;
}): VerifyExtension<T> {
  return {
    name: options.name,
    typeGuard: options.typeGuard,
    methods: options.methods
  };
}
```

### 3. Build Tool Integration Implementation

```typescript
// Webpack loader
import { getOptions } from 'loader-utils';
import { transform } from '@cmdr-dev/testy-transform';

export default function testyWebpackLoader(source: string): string {
  // Get loader options
  const options = getOptions(this) || {};
  
  // Skip in production mode if configured
  if (options.disableInProduction && process.env.NODE_ENV === 'production') {
    return source;
  }
  
  // Transform the code
  const result = transform(source, {
    filename: this.resourcePath,
    sourceMaps: this.sourceMap,
    ...options
  });
  
  // Handle source maps
  if (this.sourceMap && result.map) {
    this.callback(null, result.code, result.map);
    return '';
  }
  
  return result.code;
}

// ESBuild plugin
import { Plugin } from 'esbuild';
import { transform } from '@cmdr-dev/testy-transform';

export function testyEsbuildPlugin(options = {}): Plugin {
  return {
    name: 'testy-transform',
    setup(build) {
      build.onLoad({ filter: /\.(js|jsx|ts|tsx)$/ }, async (args) => {
        // Skip in production mode if configured
        if (options.disableInProduction && process.env.NODE_ENV === 'production') {
          return null;
        }
        
        // Transform the code
        const result = transform(args.path, {
          filename: args.path,
          sourceMaps: true,
          ...options
        });
        
        return {
          contents: result.code,
          loader: args.path.endsWith('.ts') || args.path.endsWith('.tsx') ? 'ts' : 'js',
          sourcefile: args.path,
          sourcemap: result.map
        };
      });
    }
  };
}
```

### 4. CLI Implementation Details

```typescript
import { Command } from 'commander';
import { transform } from '@cmdr-dev/testy-transform';
import { glob } from 'glob';
import { readFileSync, writeFileSync, mkdirSync, existsSync } from 'fs';
import { dirname, join, relative } from 'path';

// Transform command implementation
async function runTransform(pattern: string, options: any) {
  try {
    const files = await glob(pattern);
    
    if (files.length === 0) {
      console.log('No files found matching pattern');
      return;
    }
    
    console.log(`Found ${files.length} files to transform`);
    
    for (const file of files) {
      try {
        const source = readFileSync(file, 'utf8');
        
        const result = transform(source, {
          filename: file,
          sourceMaps: options.sourceMaps
        });
        
        const outputFile = options.outDir
          ? join(options.outDir, relative(process.cwd(), file))
          : file;
        
        if (options.outDir) {
          mkdirSync(dirname(outputFile), { recursive: true });
        }
        
        writeFileSync(
          options.outDir || options.keepOriginal ? outputFile : file,
          result.code
        );
        
        if (options.sourceMaps && result.map) {
          writeFileSync(`${outputFile}.map`, JSON.stringify(result.map));
        }
        
        console.log(`✓ Transformed: ${file}`);
      } catch (error) {
        console.error(`✗ Error transforming ${file}:`, error);
      }
    }
  } catch (error) {
    console.error('Error running transform:', error);
  }
}

// Init command implementation
function runInit(options: any) {
  // Check if package.json exists
  if (!existsSync('package.json')) {
    console.error('package.json not found. Please run npm init first.');
    return;
  }
  
  // Read package.json
  const packageJson = JSON.parse(readFileSync('package.json', 'utf8'));
  
  // Add testy to dependencies
  packageJson.devDependencies = packageJson.devDependencies || {};
  packageJson.devDependencies['@cmdr-dev/testy'] = '^1.0.0';
  
  // Add babel plugin if requested
  if (options.babel) {
    packageJson.devDependencies['@babel/core'] = '^7.0.0';
    packageJson.devDependencies['@cmdr-dev/testy-babel-plugin'] = '^1.0.0';
    
    // Create babel.config.js
    const babelConfig = `module.exports = {
  plugins: [
    ['@cmdr-dev/testy-babel-plugin', {
      disableInProduction: true
    }]
  ]
};`;
    
    writeFileSync('babel.config.js', babelConfig);
    console.log('✓ Created babel.config.js');
  }
  
  // Add webpack config if requested
  if (options.webpack) {
    packageJson.devDependencies['webpack'] = '^5.0.0';
    packageJson.devDependencies['@cmdr-dev/testy-webpack-loader'] = '^1.0.0';
    
    // Create webpack.config.js
    const webpackConfig = `module.exports = {
  module: {
    rules: [
      {
        test: /\\.(js|jsx|ts|tsx)$/,
        exclude: /node_modules/,
        use: [
          {
            loader: '@cmdr-dev/testy-webpack-loader',
            options: {
              disableInProduction: true
            }
          }
        ]
      }
    ]
  }
};`;
    
    writeFileSync('webpack.config.js', webpackConfig);
    console.log('✓ Created webpack.config.js');
  }
  
  // Add typescript config if requested
  if (options.typescript) {
    packageJson.devDependencies['typescript'] = '^4.0.0';
    packageJson.devDependencies['@types/cmdr-dev__testy'] = '^1.0.0';
    
    // Create tsconfig.json if it doesn't exist
    if (!existsSync('tsconfig.json')) {
      const tsConfig = {
        compilerOptions: {
          target: 'ES2020',
          module: 'ESNext',
          moduleResolution: 'node',
          strict: true,
          esModuleInterop: true,
          skipLibCheck: true,
          outDir: 'dist'
        },
        include: ['src/**/*']
      };
      
      writeFileSync('tsconfig.json', JSON.stringify(tsConfig, null, 2));
      console.log('✓ Created tsconfig.json');
    }
  }
  
  // Save updated package.json
  writeFileSync('package.json', JSON.stringify(packageJson, null, 2));
  console.log('✓ Updated package.json');
  
  console.log('\nInitialization complete!');
  console.log('\nNext steps:');
  console.log('1. Run npm install');
  console.log('2. Start using Testy in your code');
}
```

## Success Criteria

### 1. Babel Plugin
- Successfully transforms all verify expressions
- Handles verify chains correctly
- Preserves source maps for debugging
- Configurable with various options
- Works with different Babel versions

### 2. Extension System
- Flexible framework for custom verification types
- Runtime type detection for extensions
- Type-safe extension methods
- TypeScript integration for extensions
- Built-in extensions for common types

### 3. Build Tool Integration
- Works with Webpack, Rollup, ESBuild
- Supports TypeScript, Babel, ESM
- Preserves source maps
- Configurable with build tool options
- Production mode optimization

### 4. CLI Tool
- Easy-to-use command-line interface
- Transforms files without build tools
- Project initialization
- Configuration management
- Clear error reporting

### 5. Performance
- Fast transformation times
- Minimal runtime overhead
- Production build optimization
- Caching for improved performance
- Memory-efficient error reporting

## Phase 3 Completion Checklist

- [ ] Babel plugin for automatic transformation
- [ ] Extension system for custom verifications
- [ ] TypeScript type definitions for extensions
- [ ] Build tool integrations
- [ ] CLI tool for transformation and setup
- [ ] Performance optimizations
- [ ] Documentation for all components
- [ ] Test coverage for new components
- [ ] Examples for various environments
- [ ] Migration guide for manual to automated transformation
