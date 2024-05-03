# Testy: Unified Development Plan

## Project Overview

Testy is a TypeScript assertion library providing detailed error reporting through AST transformation, developed as a monorepo using pnpm and Turborepo. The library combines Power Assert capabilities with a fluent API and type-safe extensions.

## Technical Stack

- **Language**: TypeScript (strict mode)
- **Module System**: ESM (`"type": "module"`)
- **Package Manager**: pnpm (with workspaces)
- **Build Tool**: Turborepo
- **Testing**: Vitest
- **Target**: ES2022

## Project Structure

```
testy/
├── packages/
│   ├── core/              # @cmdr-dev/testy-core
│   ├── matchers/          # @cmdr-dev/testy-matchers  
│   ├── babel-plugin/      # @cmdr-dev/testy-babel-plugin
│   ├── runtime/           # @cmdr-dev/testy-runtime
│   ├── cli/               # @cmdr-dev/testy-cli
│   └── testy/             # @cmdr-dev/testy (main package)
├── package.json           # Root package.json
├── pnpm-workspace.yaml    # pnpm workspace configuration
├── turbo.json            # Turborepo configuration
├── tsconfig.base.json    # Shared TypeScript config
└── README.md
```

## Phase 1: Core Foundation (Week 1)

### 1. Project Setup

```bash
# Initialize project
mkdir testy && cd testy
pnpm init

# Configure pnpm workspace
cat > pnpm-workspace.yaml << EOF
packages:
  - 'packages/*'
EOF

# Set up Turborepo
pnpm add -D turbo
```

**turbo.json**:
```json
{
  "$schema": "https://turbo.build/schema.json",
  "pipeline": {
    "build": {
      "dependsOn": ["^build"],
      "outputs": ["dist/**"]
    },
    "test": {
      "dependsOn": ["build"],
      "outputs": []
    },
    "lint": {
      "outputs": []
    }
  }
}
```

**Root package.json**:
```json
{
  "name": "testy",
  "private": true,
  "type": "module",
  "scripts": {
    "build": "turbo run build",
    "test": "turbo run test",
    "lint": "turbo run lint",
    "clean": "turbo run clean"
  },
  "devDependencies": {
    "turbo": "latest",
    "typescript": "^5.0.0"
  }
}
```

### 2. TypeScript Configuration

**tsconfig.base.json**:
```json
{
  "compilerOptions": {
    "target": "ES2022",
    "module": "NodeNext",
    "moduleResolution": "NodeNext",
    "strict": true,
    "esModuleInterop": true,
    "skipLibCheck": true,
    "declaration": true,
    "declarationMap": true,
    "sourceMap": true,
    "outDir": "dist",
    "rootDir": "src",
    "composite": true
  }
}
```

### 3. Core Package Setup

```bash
# Create core package
mkdir -p packages/core/src
cd packages/core
pnpm init
```

**packages/core/package.json**:
```json
{
  "name": "@cmdr-dev/testy-core",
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
    "test": "vitest",
    "clean": "rm -rf dist"
  },
  "devDependencies": {
    "typescript": "^5.0.0",
    "vitest": "^0.34.0"
  }
}
```

### 4. Core Types and Interfaces

**packages/core/src/types.ts**:
```typescript
export interface VerifyConfig {
  name: string;
  enabled: boolean;
  formatter?: Formatter;
  reporter?: Reporter;
}

export interface VerifyChain<T> {
  msg(template: string): VerifyChain<T>;
  with<K extends string, V>(name: K, value: V): VerifyChain<T> & Record<K, V>;
  context(description: string): VerifyChain<T>;
  satisfies<R>(predicate: (value: T) => R | {valid: boolean, message?: string}): VerifyChain<T>;
}

export interface VerificationResult {
  success: boolean;
  value: unknown;
  message?: string;
  context?: string;
  withValues?: Record<string, unknown>;
}

export type VerifyFunction = <T>(
  expression: T | (() => T)
) => VerifyChain<T>;

export interface Formatter {
  format(error: VerificationError): string;
}

export interface Reporter {
  report(error: VerificationError): void;
}
```

### 5. Core Implementation

**packages/core/src/verify.ts**:
```typescript
import { VerifyConfig, VerifyChain, VerifyFunction } from './types.js';
import { VerifyChainImpl } from './chain.js';
import { VerificationError } from './errors.js';

export function createVerify(config: VerifyConfig): VerifyFunction {
  return function verify<T>(expression: T | (() => T)): VerifyChain<T> {
    if (!config.enabled) {
      return new NoOpChain<T>();
    }

    const value = typeof expression === 'function' ? expression() : expression;
    
    if (!value) {
      throw new VerificationError({
        config,
        value,
        message: 'Verification failed'
      });
    }

    return new VerifyChainImpl<T>(value, config);
  };
}

// Named instances
export const assert = createVerify({ name: 'assert', enabled: true });
export const expect = createVerify({ name: 'expect', enabled: true });
export const testy = createVerify({ 
  name: 'testy', 
  enabled: process.env.NODE_ENV !== 'production' 
});
```

### 6. Error Classes

**packages/core/src/errors.ts**:
```typescript
import { VerifyConfig } from './types.js';

export class VerificationError extends Error {
  constructor(public options: {
    config: VerifyConfig;
    value: unknown;
    message?: string;
    context?: string;
    withValues?: Record<string, unknown>;
  }) {
    super(options.message || 'Verification failed');
    this.name = 'VerificationError';
  }
}
```

### 7. Test Infrastructure

**packages/core/vitest.config.ts**:
```typescript
import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    include: ['src/**/*.test.ts'],
    globals: true
  }
});
```

**packages/core/src/verify.test.ts**:
```typescript
import { describe, it, expect } from 'vitest';
import { createVerify } from './verify.js';

describe('createVerify', () => {
  it('creates a verify function', () => {
    const verify = createVerify({ name: 'test', enabled: true });
    expect(typeof verify).toBe('function');
  });
});
```

## Phase 2: Fluent API and Method Chaining (Week 2-3)

### 1. Chain Implementation

**packages/core/src/chain.ts**:
```typescript
import { VerifyChain, VerifyConfig } from './types.js';
import { VerificationError } from './errors.js';

export class VerifyChainImpl<T> implements VerifyChain<T> {
  private state: {
    value: T;
    config: VerifyConfig;
    message?: string;
    context?: string;
    withValues: Record<string, unknown>;
  };

  constructor(value: T, config: VerifyConfig) {
    this.state = {
      value,
      config,
      withValues: {}
    };
  }

  msg(template: string): VerifyChain<T> {
    this.state.message = this.interpolateTemplate(template);
    return this;
  }

  with<K extends string, V>(name: K, value: V): VerifyChain<T> & Record<K, V> {
    this.state.withValues[name] = value;
    return this as any;
  }

  context(description: string): VerifyChain<T> {
    this.state.context = description;
    return this;
  }

  satisfies<R>(predicate: (value: T) => R | {valid: boolean, message?: string}): VerifyChain<T> {
    const result = predicate(this.state.value);
    const isValid = typeof result === 'object' && 'valid' in result ? result.valid : Boolean(result);
    
    if (!isValid) {
      throw new VerificationError({
        ...this.state,
        message: typeof result === 'object' && 'message' in result ? result.message : this.state.message
      });
    }
    
    return this;
  }

  private interpolateTemplate(template: string): string {
    return template.replace(/#\{([^}]+)\}/g, (_, key) => {
      return String(this.state.withValues[key] ?? `#\{${key}\}`);
    });
  }
}
```

### 2. Type-Specific Chains

**packages/core/src/typed-verify.ts**:
```typescript
import { VerifyChain } from './types.js';

export interface StringVerifyChain<T extends string> extends VerifyChain<T> {
  matches(pattern: RegExp): StringVerifyChain<T>;
  startsWith(prefix: string): StringVerifyChain<T>;
  endsWith(suffix: string): StringVerifyChain<T>;
  includes(substring: string): StringVerifyChain<T>;
  length(len: number): StringVerifyChain<T>;
}

export interface ArrayVerifyChain<T extends any[]> extends VerifyChain<T> {
  includes(item: any): ArrayVerifyChain<T>;
  length(len: number): ArrayVerifyChain<T>;
  contains(predicate: (item: any) => boolean): ArrayVerifyChain<T>;
  every(predicate: (item: any) => boolean): ArrayVerifyChain<T>;
  some(predicate: (item: any) => boolean): ArrayVerifyChain<T>;
}

export interface ObjectVerifyChain<T extends object> extends VerifyChain<T> {
  hasProperty(key: string | symbol, value?: any): ObjectVerifyChain<T>;
  hasProperties(props: Record<string, any>): ObjectVerifyChain<T>;
}

export interface PromiseVerifyChain<T extends Promise<U>, U> extends VerifyChain<T> {
  resolves(): VerifyChain<U>;
  rejects(): VerifyChain<Error>;
  eventually(timeout?: number): VerifyChain<U>;
}

export type TypedVerifyChain<T> = 
  T extends string ? StringVerifyChain<T> :
  T extends any[] ? ArrayVerifyChain<T> :
  T extends Promise<infer U> ? PromiseVerifyChain<T, U> :
  T extends object ? ObjectVerifyChain<T> :
  VerifyChain<T>;
```

### 3. Extension Methods

**packages/core/src/extensions.ts**:
```typescript
import { VerifyChain } from './types.js';

export interface VerifyExtension<T> {
  name: string;
  methods: Record<string, (this: VerifyChain<T>, ...args: any[]) => VerifyChain<T>>;
}

const extensions: Map<string, VerifyExtension<any>> = new Map();

export function registerExtension<T>(extension: VerifyExtension<T>): void {
  extensions.set(extension.name, extension);
}

export function getExtensions(): Map<string, VerifyExtension<any>> {
  return extensions;
}
```

## Phase 3: AST Transformation and Babel Plugin (Week 4-6)

### 1. Babel Plugin Package Setup

```bash
mkdir -p packages/babel-plugin/src
cd packages/babel-plugin
pnpm init
```

**packages/babel-plugin/package.json**:
```json
{
  "name": "@cmdr-dev/testy-babel-plugin",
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
    "@babel/core": "^7.0.0",
    "@babel/types": "^7.0.0"
  },
  "devDependencies": {
    "typescript": "^5.0.0",
    "vitest": "^0.34.0"
  }
}
```

### 2. Plugin Implementation

**packages/babel-plugin/src/index.ts**:
```typescript
import type { NodePath, PluginObj } from '@babel/core';
import type { CallExpression } from '@babel/types';
import { transformExpression } from './transform.js';
import { isVerifyFunction } from './utils.js';

export default function testyBabelPlugin(babel: any): PluginObj {
  const { types: t } = babel;
  
  return {
    visitor: {
      CallExpression(path: NodePath<CallExpression>) {
        if (isVerifyFunction(path.node.callee)) {
          const expr = path.node.arguments[0];
          
          // Transform the expression
          const result = transformExpression(expr, t);
          
          // Create function that returns results
          const resultsFn = t.arrowFunctionExpression(
            [],
            t.blockStatement([
              ...result.declarations,
              createResultsObject(result, t),
              t.returnStatement(t.identifier("_results"))
            ])
          );
          
          // Create metadata object
          const metadata = t.objectExpression([
            t.objectProperty(
              t.identifier("source"),
              t.stringLiteral(getSourceFromNode(expr))
            ),
            createPartsProperty(result.meta, t)
          ]);
          
          // Replace with instrumented call
          path.replaceWith(
            t.callExpression(
              t.identifier("_testy_verify"),
              [resultsFn, metadata]
            )
          );
        }
      }
    }
  };
}
```

### 3. Transform Implementation

**packages/babel-plugin/src/transform.ts**:
```typescript
import type { Node } from '@babel/types';
import { generateUniqueId } from './utils.js';

export interface TransformResult {
  declarations: any[];
  reference: any;
  meta: TransformMeta;
}

export interface TransformMeta {
  id: string;
  code: string;
  varName: string;
  children?: TransformMeta[];
}

export function transformExpression(node: Node, t: any, prefix = "_expr"): TransformResult {
  switch (node.type) {
    case 'NumericLiteral':
    case 'StringLiteral':
    case 'BooleanLiteral': {
      const literalId = generateUniqueId();
      const varName = `${prefix}_${literalId}`;
      
      return {
        declarations: [
          t.variableDeclaration("const", [
            t.variableDeclarator(
              t.identifier(varName),
              node
            )
          ])
        ],
        reference: t.identifier(varName),
        meta: {
          id: literalId,
          code: getSourceFromNode(node),
          varName
        }
      };
    }
    
    case 'BinaryExpression': {
      const left = transformExpression(node.left, t, `${prefix}_left`);
      const right = transformExpression(node.right, t, `${prefix}_right`);
      
      const binaryId = generateUniqueId();
      const binaryVarName = `${prefix}_${binaryId}`;
      
      const binaryDecl = t.variableDeclaration("const", [
        t.variableDeclarator(
          t.identifier(binaryVarName),
          t.binaryExpression(
            node.operator,
            left.reference,
            right.reference
          )
        )
      ]);
      
      return {
        declarations: [
          ...left.declarations,
          ...right.declarations,
          binaryDecl
        ],
        reference: t.identifier(binaryVarName),
        meta: {
          id: binaryId,
          code: getSourceFromNode(node),
          varName: binaryVarName,
          children: [left.meta, right.meta]
        }
      };
    }
    
    // ... other node types
    
    default:
      throw new Error(`Unsupported node type: ${node.type}`);
  }
}
```

## Phase 4: Runtime Implementation (Week 7)

### 1. Runtime Package Setup

```bash
mkdir -p packages/runtime/src
cd packages/runtime
pnpm init
```

**packages/runtime/package.json**:
```json
{
  "name": "@cmdr-dev/testy-runtime",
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
    "@cmdr-dev/testy-core": "workspace:*"
  }
}
```

### 2. Runtime Verification Function

**packages/runtime/src/verify.ts**:
```typescript
import { VerificationError } from '@cmdr-dev/testy-core';
import { formatError } from './formatter.js';

export interface VerifyMetadata {
  source: string;
  parts: Array<{
    code: string;
    path: string;
  }>;
}

export function _testy_verify(fn: () => any, metadata: VerifyMetadata): void {
  try {
    const results = fn();
    
    if (!results.result) {
      throw new VerificationError({
        config: { name: 'verify', enabled: true },
        value: results.result,
        message: formatError(results, metadata)
      });
    }
  } catch (error) {
    if (error instanceof VerificationError) {
      throw error;
    }
    
    throw new VerificationError({
      config: { name: 'verify', enabled: true },
      value: undefined,
      message: `Runtime error: ${error.message}`
    });
  }
}
```

### 3. Error Formatter

**packages/runtime/src/formatter.ts**:
```typescript
export function formatError(results: any, metadata: VerifyMetadata): string {
  const lines: string[] = [];
  
  lines.push(`FAILED: Verification failed`);
  lines.push(`verify(${metadata.source}):`);
  
  metadata.parts.forEach((part, index) => {
    const value = results[part.path];
    const isError = part.path === 'result' && !value;
    
    lines.push(`${index + 1}. ${part.code} → ${formatValue(value)}${isError ? ' ✗' : ''}`);
  });
  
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
```

## Phase 5: CLI Implementation (Week 8)

### 1. CLI Package Setup

```bash
mkdir -p packages/cli/src
cd packages/cli
pnpm init
```

**packages/cli/package.json**:
```json
{
  "name": "@cmdr-dev/testy-cli",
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
    "@cmdr-dev/testy-babel-plugin": "workspace:*",
    "commander": "^10.0.0",
    "glob": "^10.0.0"
  }
}
```

### 2. CLI Implementation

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
  .action(transform);

program
  .command('init')
  .description('Initialize Testy in your project')
  .action(init);

program.parse();
```

**packages/cli/src/commands/transform.ts**:
```typescript
import { glob } from 'glob';
import * as babel from '@babel/core';
import * as fs from 'fs';
import * as path from 'path';
import testyBabelPlugin from '@cmdr-dev/testy-babel-plugin';

export async function transform(pattern: string, options: any) {
  const files = await glob(pattern);
  
  console.log(`Found ${files.length} files to transform`);
  
  for (const file of files) {
    try {
      const source = fs.readFileSync(file, 'utf8');
      
      const result = babel.transformSync(source, {
        plugins: [testyBabelPlugin],
        filename: file,
        sourceMaps: true
      });
      
      if (!result || !result.code) {
        console.error(`Error transforming ${file}: No output generated`);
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
      
      if (result.map) {
        fs.writeFileSync(`${outputFile}.map`, JSON.stringify(result.map));
      }
      
      if (options.verbose) {
        console.log(`Transformed: ${file}`);
      }
    } catch (error) {
      console.error(`Error processing ${file}:`, error);
    }
  }
  
  console.log(`Successfully transformed ${files.length} files`);
}
```

## Phase 6: Main Package Assembly (Week 9-10)

### 1. Main Package Setup

```bash
mkdir -p packages/testy/src
cd packages/testy
pnpm init
```

**packages/testy/package.json**:
```json
{
  "name": "@cmdr-dev/testy",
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
    "@cmdr-dev/testy-core": "workspace:*",
    "@cmdr-dev/testy-matchers": "workspace:*",
    "@cmdr-dev/testy-runtime": "workspace:*"
  },
  "peerDependencies": {
    "@cmdr-dev/testy-babel-plugin": "workspace:*"
  }
}
```

### 2. Main Entry Point

**packages/testy/src/index.ts**:
```typescript
export * from '@cmdr-dev/testy-core';
export * from '@cmdr-dev/testy-matchers';

// Re-export runtime for direct import if needed
export { _testy_verify } from '@cmdr-dev/testy-runtime';

// Re-export primary functions
export {
  verify,
  assert,
  expect,
  testy,
  createVerify
} from '@cmdr-dev/testy-core';
```

## Development Workflow

### 1. Common Commands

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
pnpm --filter @cmdr-dev/testy-core test
```

### 2. Publishing Process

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

## Key Implementation Considerations

### 1. ESM Configuration
- All imports must use `.js` extensions
- Use `"type": "module"` in package.json
- Configure TypeScript for NodeNext module resolution

### 2. pnpm Workspace Protocol
- Use `workspace:*` for internal dependencies
- Configure pnpm-workspace.yaml correctly
- Ensure correct dependency graph

### 3. Turborepo Pipeline
- Define correct task dependencies
- Configure outputs for caching
- Use parallel execution where possible

### 4. Type Safety
- Enable strict TypeScript checking
- Provide comprehensive type definitions
- Use declaration maps for better IDE support

### 5. Error Handling
- Create custom error classes
- Provide detailed error messages
- Include stack traces and context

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

This unified plan provides a complete roadmap for implementing Testy, with specific milestones, code examples, and technical details for each phase of development.