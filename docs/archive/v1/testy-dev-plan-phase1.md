# Testy Development Plan - Phase 1: Core Foundation

## Overview

Phase 1 focuses on establishing the core foundation of the Testy library, including the basic verification chain, runtime type detection, and essential infrastructure.

## Phase 1 Focus Areas

## Key Objectives

1. **Core Verification Chain**: Implement the base verification functionality with runtime type detection for specialized chains.

2. **Zero-Cost Disable Mechanism**: Implement the NoOpChain for disabled verifications, ensuring no runtime overhead in production environments.

3. **Context Building**: Implement context building from `with()` expressions, storing values for use in verification and error reporting.

4. **Runtime Type Detection**: Establish runtime type detection to provide specialized methods based on actual value types.

5. **Test Infrastructure**: Set up testing infrastructure with a focus on progressive coverage improvement over time.

## Implementation Approach

### 1. Chain Evaluation Order

- Context built progressively from first to last `with()` expression
- Each `with()` expression can reference values from previously defined `with()` expressions
- Main `verify()` expression evaluated last, after all context is built

Example:
```typescript
verify(c > 10)          // Evaluated last
  .with('a', 5)         // Evaluated first
  .with('b', a * 2)     // Can reference 'a'
  .with('c', b + 1);    // Can reference 'b'
```

### 2. Runtime Type Detection and Chain Selection

- Base `VerifyChain` interface with core methods
- Runtime type detection to select appropriate chain:
  - `StringVerifyChain`: String operations (matches, includes, etc.)
  - `ArrayVerifyChain`: Array operations (length, includes, every, etc.)
  - `ObjectVerifyChain`: Object validations (hasProperty, hasProperties)
  - `PromiseVerifyChain`: Async operations (resolves, rejects, eventually)
- Factory function uses runtime type checks to return appropriate chain

### 3. Context Building and Error Reporting

- Store expressions for later evaluation
- Build context object from `with()` values
- Detailed error messages showing:
  - Main expression evaluation steps
  - `with()` expression evaluations
  - Context values at each step
- Template interpolation with context values

### 4. Zero-Cost Disable Mechanism

- `NoOpChain` implementation for disabled verifications
- No expression evaluation when disabled
- No runtime overhead in production
- Implements all chain methods as no-ops

### 5. Testing Strategy

- Comprehensive test suite for core functionality
- Runtime type detection behavior tests
- Context building and evaluation order tests
- Error reporting format validation
- NoOpChain behavior verification

## Deliverables

### 1. Core Package Structure

```
packages/core/
├── src/
│   ├── types.ts           // Core interfaces and types
│   ├── chain.ts           // Chain implementations
│   ├── no-op-chain.ts     // Zero-cost disable mechanism
│   ├── errors.ts          // Error handling
│   └── verify.ts          // Main verification function
├── package.json
└── tsconfig.json
```

### 2. Core Interfaces

```typescript
// Base verification chain - simplified approach
interface VerifyChain<T> {
  with(name: string, expression: any): VerifyChain<T>;
  msg(template: string): VerifyChain<T>;
  context(description: string): VerifyChain<T>;
  satisfies<R>(predicate: (value: T) => R | ValidationResult): VerifyChain<T>;
}

// Type-specific chains still exist but are applied at runtime
interface StringVerifyChain<T extends string> extends VerifyChain<T> {
  matches(pattern: RegExp): StringVerifyChain<T>;
  startsWith(prefix: string): StringVerifyChain<T>;
  endsWith(suffix: string): StringVerifyChain<T>;
  includes(substring: string): StringVerifyChain<T>;
  length(len: number): StringVerifyChain<T>;
}

// Similar interfaces for Array, Object, Promise chains
```

### 3. Test Infrastructure

```typescript
// Test cases covering:
- Basic verification functionality
- Runtime type detection behavior
- Context building and evaluation order
- Error reporting format
- NoOpChain behavior
```

## Success Criteria

### 1. Functionality
- All core verification methods working
- Runtime type detection functioning correctly
- Context building working with proper evaluation order
- Error messages providing clear, detailed information
- Zero-cost disable mechanism verified

### 2. Runtime Type Handling
- Correct chain selection based on runtime value type
- Proper method availability based on detected type
- Graceful fallback to base chain for unknown types
- Context value type preservation

### 3. Testing
- All test cases passing
- Core functionality covered
- Edge cases handled
- Error scenarios tested
- Performance verified

### 4. Documentation
- API documentation complete
- Usage examples provided
- Type detection behavior documented
- Error formats documented

## Implementation Details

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
// Base configuration and interfaces
export interface VerifyConfig {
  name: string;
  enabled: boolean;
  formatter?: Formatter;
  reporter?: Reporter;
}

// Base verification chain
export interface VerifyChain<T> {
  msg(template: string): VerifyChain<T>;
  with(name: string, expression: any): VerifyChain<T>;
  context(description: string): VerifyChain<T>;
  satisfies<R>(predicate: (value: T) => R | ValidationResult): VerifyChain<T>;
}

// Extension interface for type-safe extensions
export interface VerifyExtension<T> {
  name: string;
  typeGuard?: (value: unknown) => value is T;
  methods: Record<string, (this: VerifyChain<T>, ...args: any[]) => VerifyChain<T>>;
}

// Built-in type-specific chains
export interface StringVerifyChain<T extends string> extends VerifyChain<T> {
  // String-specific methods
  matches(pattern: RegExp): StringVerifyChain<T>;
  startsWith(prefix: string): StringVerifyChain<T>;
  endsWith(suffix: string): StringVerifyChain<T>;
  includes(substring: string): StringVerifyChain<T>;
  length(len: number): StringVerifyChain<T>;
}

export interface ArrayVerifyChain<T extends any[]> extends VerifyChain<T> {
  // Array-specific methods
  includes(item: any): ArrayVerifyChain<T>;
  length(len: number): ArrayVerifyChain<T>;
  contains(predicate: (item: any) => boolean): ArrayVerifyChain<T>;
  every(predicate: (item: any) => boolean): ArrayVerifyChain<T>;
  some(predicate: (item: any) => boolean): ArrayVerifyChain<T>;
}

export interface ObjectVerifyChain<T extends object> extends VerifyChain<T> {
  // Object-specific methods
  hasProperty(key: string | symbol, value?: any): ObjectVerifyChain<T>;
  hasProperties(props: Record<string, any>): ObjectVerifyChain<T>;
}

export interface PromiseVerifyChain<T extends Promise<U>, U> extends VerifyChain<T> {
  resolves(): Promise<VerifyChain<U>>;
  rejects(): Promise<VerifyChain<e>>;
  eventually(timeout?: number): Promise<VerifyChain<U>>;
}

// Core function type - simplified
export type VerifyFunction = (expression: any) => VerifyChain<any>;

// Validation result interface
export interface ValidationResult {
  valid: boolean;
  message?: string;
}

// Error handling interfaces
export interface VerificationResult {
  success: boolean;
  value: unknown;
  message?: string;
  context?: string;
  withValues?: Record<string, unknown>;
}

export interface Formatter {
  format(error: VerificationError): string;
}

export interface Reporter {
  report(error: VerificationError): void;
}

// Chain evaluation result interface
export interface ChainEvaluationResult {
  main: {
    values: Record<string, any>;
    result: any;
    error?: Error;
  };
  withResults: Array<{
    name: string;
    values: Record<string, any>;
    result: any;
    error?: Error;
  }>;
  context: Record<string, any>;
  verifyResult: boolean;
}
```

### 5. NoOpChain Implementation

**packages/core/src/no-op-chain.ts**:
```typescript
import {
  VerifyChain, ValidationResult
} from './types.js';

/**
 * Zero-cost implementation for disabled verifications.
 * When config.enabled is false, this chain is returned which implements
 * all methods as no-ops, ensuring no expressions or parameters are evaluated.
 */
export class NoOpChain implements VerifyChain<any> {
  // Core chain methods
  with(name: string, expression: any): VerifyChain<any> {
    return this;
  }

  msg(template: string): VerifyChain<any> {
    return this;
  }

  context(description: string): VerifyChain<any> {
    return this;
  }

  satisfies<R>(predicate: (value: any) => R | ValidationResult): VerifyChain<any> {
    return this;
  }

  // String-specific methods
  matches(pattern: RegExp): VerifyChain<any> {
    return this;
  }

  startsWith(prefix: string): VerifyChain<any> {
    return this;
  }

  endsWith(suffix: string): VerifyChain<any> {
    return this;
  }

  includes(substring: string | any): VerifyChain<any> {
    return this;
  }

  length(len: number): VerifyChain<any> {
    return this;
  }

  // Array-specific methods
  contains(predicate: (item: any) => boolean): VerifyChain<any> {
    return this;
  }

  every(predicate: (item: any) => boolean): VerifyChain<any> {
    return this;
  }

  some(predicate: (item: any) => boolean): VerifyChain<any> {
    return this;
  }

  // Object-specific methods
  hasProperty(key: string | symbol, value?: any): VerifyChain<any> {
    return this;
  }

  hasProperties(props: Record<string, any>): VerifyChain<any> {
    return this;
  }

  // Promise-specific methods
  resolves(): Promise<VerifyChain<any>> {
    return Promise.resolve(this);
  }

  rejects(): Promise<VerifyChain<e>> {
    return Promise.resolve(this);
  }

  eventually(timeout?: number): Promise<VerifyChain<any>> {
    return Promise.resolve(this);
  }
}
```

### 6. Core Implementation

**packages/core/src/verify.ts**:
```typescript
import {
  VerifyConfig, VerifyChain, VerifyFunction
} from './types.js';
import {
  VerifyChainImpl, StringVerifyChainImpl, ArrayVerifyChainImpl,
  ObjectVerifyChainImpl, PromiseVerifyChainImpl
} from './chain.js';
import { NoOpChain } from './no-op-chain.js';
import { VerificationError } from './errors.js';

// Factory function to create appropriate chain type based on runtime value
function createChain(value: any, config: VerifyConfig): VerifyChain<any> {
  if (typeof value === 'string') {
    return new StringVerifyChainImpl<string>(value, config);
  }

  if (Array.isArray(value)) {
    return new ArrayVerifyChainImpl<any[]>(value, config);
  }

  if (value instanceof Promise) {
    return new PromiseVerifyChainImpl<Promise<any>, any>(value, config);
  }

  if (value !== null && typeof value === 'object') {
    return new ObjectVerifyChainImpl<object>(value, config);
  }

  return new VerifyChainImpl<any>(value, config);
}

export function createVerify(config: VerifyConfig): VerifyFunction {
  return function verify(expression: any): VerifyChain<any> {
    if (!config.enabled) {
      return new NoOpChain();
    }

    const value = typeof expression === 'function' ? expression() : expression;

    if (!value) {
      throw new VerificationError({
        config,
        value,
        message: 'Verification failed'
      });
    }

    return createChain(value, config);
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

### 7. Error Classes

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

### 8. Test Infrastructure

**packages/core/vitest.config.ts**:
```typescript
import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    include: ['src/**/*.test.ts'],
    globals: true,
    coverage: {
      provider: 'v8',
      reporter: ['text', 'json', 'html'],
      include: ['src/**/*.ts'],
      exclude: ['src/**/*.test.ts', 'src/**/*.spec.ts'],
      branches: 90,
      functions: 90,
      lines: 90,
      statements: 90
    }
  }
});
```

## Implementation Notes

### 1. Chain Evaluation Order

- Evaluation follows a sequential approach
- `with()` expressions are evaluated in order (first to last)
- Each `with()` expression can reference values from previously evaluated `with()` expressions
- Main `verify()` expression is evaluated last, after all context is built

### 2. Error Reporting Structure

Each verification chain produces detailed error reports that include:
- Main expression evaluation steps
- `with()` expression evaluations
- Context values at each step

Example error report:
```
FAILED: Value exceeds threshold
Location: src/validation.ts:42

verify(value > threshold):
1. value → 15
2. threshold → 10
3. 15 > 10 → true

with("value", user.settings.maxValue):
1. user → { settings: { maxValue: 15 } }
2. user.settings → { maxValue: 15 }
3. user.settings.maxValue → 15

with("threshold", config.limits.upper):
1. config → { limits: { upper: 10 } }
2. config.limits → { upper: 10 }
3. config.limits.upper → 10

Context:
- value: 15
- threshold: 10
```

### 3. Runtime Type Detection Strategy

The primary mechanism is runtime type inspection to select the appropriate chain:

```typescript
// Factory function with runtime type detection
function createChain(value: any, config: VerifyConfig): VerifyChain<any> {
  if (typeof value === 'string') {
    return new StringVerifyChainImpl<string>(value, config);
  }

  if (Array.isArray(value)) {
    return new ArrayVerifyChainImpl<any[]>(value, config);
  }

  if (value instanceof Promise) {
    return new PromiseVerifyChainImpl<Promise<any>, any>(value, config);
  }

  if (value !== null && typeof value === 'object') {
    return new ObjectVerifyChainImpl<object>(value, config);
  }

  return new VerifyChainImpl<any>(value, config);
}
```

Key features:
- Runtime type checks determine available methods
- Consistent API regardless of initial type
- Extension support through runtime detection
- Type-safe context values in templates
- Support for both built-in and extension types

### 4. NoOpChain Implementation

When `config.enabled` is false, a NoOpChain instance is returned that implements all chain methods as no-ops. This ensures zero runtime cost as no expressions, parameters, or chained methods are evaluated.

### 5. Testing Strategy

While no immediate coverage goals are set, tests should:
- Cover core verification functionality
- Include runtime type detection behavior
- Test context building and error reporting
- Validate the zero-cost disable mechanism

Progress toward full coverage will be tracked through metrics over time.

### 6. Extension Support

The extension registry mechanism is deferred to a later phase to maintain focus on core functionality.
