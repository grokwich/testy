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

### Key Objectives

1. **Core Verification Chain**: Implement the base verification functionality with type-specific chains included in Phase 1 for a more complete foundation.

2. **Zero-Cost Disable Mechanism**: Implement the NoOpChain for disabled verifications, ensuring no runtime overhead in production environments.

3. **Context Building**: Implement context building from `with()` expressions, storing values for use in verification and error reporting.

4. **Type-Safe API**: Establish type-safe verification chains with specialized behavior for different types (string, array, object, promise).

5. **Test Infrastructure**: Set up testing infrastructure with a focus on progressive coverage improvement over time.

### Implementation Approach

1. **Chain Evaluation Order**:
   - Bottom-up evaluation from last to first in the chain
   - `with()` expressions evaluated in reverse order (last to first)
   - Each `with()` expression can reference previously evaluated values
   - Main `verify()` expression evaluated last, after all context is built
   
   Example:
   ```typescript
   verify(c > 10)          // Evaluated last
     .with('a', 5)         // Evaluated first
     .with('b', a * 2)     // Can reference 'a'
     .with('c', b + 1);    // Can reference 'b'
   ```

2. **Type-Specific Chain Implementation**:
   - Base `VerifyChain` interface with core methods
   - Specialized implementations for common types:
     - `StringVerifyChain`: String operations (matches, includes, etc.)
     - `ArrayVerifyChain`: Array operations (length, includes, every, etc.)
     - `ObjectVerifyChain`: Object validations (hasProperty, hasProperties)
     - `PromiseVerifyChain`: Async operations (resolves, rejects, eventually)
   - Factory function to create appropriate chain type based on value

3. **Context Building and Error Reporting**:
   - Store expressions for later evaluation
   - Build context object from `with()` values
   - Detailed error messages showing:
     - Main expression evaluation steps
     - `with()` expression evaluations
     - Context values at each step
   - Template interpolation with context values

4. **Zero-Cost Disable Mechanism**:
   - `NoOpChain` implementation for disabled verifications
   - No expression evaluation when disabled
   - No runtime overhead in production
   - Implements all chain methods as no-ops

5. **Testing Strategy**:
   - Comprehensive test suite for core functionality
   - Type-specific chain behavior tests
   - Context building and evaluation order tests
   - Error reporting format validation
   - NoOpChain behavior verification

### Phase 1 Deliverables

1. **Core Package Structure**:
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

2. **Core Interfaces**:
   ```typescript
   // Base verification chain
   interface VerifyChain<T> {
     with<K extends string, V>(name: K, expression: V | (() => V)): VerifyChain<T> & Record<K, V>;
     msg(template: string): VerifyChain<T>;
     context(description: string): VerifyChain<T>;
     satisfies<R>(predicate: (value: T) => R | ValidationResult): VerifyChain<T>;
   }

   // Type-specific chains
   interface StringVerifyChain<T extends string> extends VerifyChain<T> {
     matches(pattern: RegExp): StringVerifyChain<T>;
     startsWith(prefix: string): StringVerifyChain<T>;
     endsWith(suffix: string): StringVerifyChain<T>;
     includes(substring: string): StringVerifyChain<T>;
     length(len: number): StringVerifyChain<T>;
   }

   // Similar interfaces for Array, Object, Promise chains
   ```

3. **Test Infrastructure**:
   ```typescript
   // Test cases covering:
   - Basic verification functionality
   - Type-specific chain behavior
   - Context building and evaluation order
   - Error reporting format
   - NoOpChain behavior
   ```

### Success Criteria for Phase 1

1. **Functionality**:
   - All core verification methods working
   - Type-specific chains functioning correctly
   - Context building working with proper evaluation order
   - Error messages providing clear, detailed information
   - Zero-cost disable mechanism verified

2. **Type Safety**:
   - Full TypeScript type inference
   - Proper type checking for chain methods
   - Type-specific method availability
   - Context value type preservation

3. **Testing**:
   - All test cases passing
   - Core functionality covered
   - Edge cases handled
   - Error scenarios tested
   - Performance verified

4. **Documentation**:
   - API documentation complete
   - Usage examples provided
   - Type definitions documented
   - Error formats documented

### Implementation Notes

1. **Chain Evaluation Order**:
   - Evaluation follows a bottom-up approach, from last to first in the chain
   - `with()` expressions are evaluated in reverse order (last to first)
   - Each `with()` expression can reference values from previous `with()` expressions
   - Main `verify()` expression is evaluated last, after all context is built
   
   Example:
   ```typescript
   verify(c > 10)          // Evaluated last
     .with('a', 5)         // Evaluated first
     .with('b', a * 2)     // Can reference 'a'
     .with('c', b + 1);    // Can reference 'b'
   ```

2. **Error Reporting Structure**:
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

3. **Type Inference Strategy**:
   The primary mechanism for type inference is Type Augmentation with Declaration Merging, which provides seamless typing without explicit casts:

   ```typescript
   // Core type inference interface
   declare module '@cmdr-dev/testy' {
     interface TypedVerifyChain<T> {
       T extends string ? StringVerifyChain<T> :
       T extends any[] ? ArrayVerifyChain<T> :
       T extends Promise<infer U> ? PromiseVerifyChain<T, U> :
       T extends object ? ObjectVerifyChain<T> :
       VerifyChain<T>;
     }
   }

   // Example usage
   verify('hello')  // StringVerifyChain<string>
     .matches(/^h/) // Type-safe string methods
     .startsWith('h');

   verify([1, 2, 3])  // ArrayVerifyChain<number[]>
     .length(3)       // Type-safe array methods
     .contains(x => x > 1);

   // Extensions can augment TypedVerifyChain
   declare module '@cmdr-dev/testy' {
     interface TypedVerifyChain<T> {
       T extends Date ? DateVerifyChain<T> :
       T extends User ? UserVerifyChain<T> :
       T extends Response ? HttpResponseVerifyChain<T> :
       TypedVerifyChain<T>;
     }
   }

   // Type preservation in with() expressions
   interface User { age: number; }
   const user: User = { age: 25 };

   verify(age >= 18)
     .with('age', user.age)  // 'age' is inferred as number
     .msg('User age #{age} must be at least 18');  // age is known to be number in template
   ```

   Key features:
   - Declaration merging for seamless type extension
   - Automatic type detection and method availability
   - Full type inference without explicit casting
   - Type-safe context values in templates
   - Support for both built-in and extension types

4. **NoOpChain Implementation**: When `config.enabled` is false, a NoOpChain instance is returned that implements all chain methods as no-ops. This ensures zero runtime cost as no expressions, parameters, or chained methods are evaluated.

5. **Testing Strategy**: While no immediate coverage goals are set, tests should:
   - Cover core verification functionality
   - Include type-specific chain behavior
   - Test context building and error reporting
   - Validate the zero-cost disable mechanism
   Progress toward full coverage will be tracked through metrics over time.

6. **Extension Support**: The extension registry mechanism is deferred to a later phase to maintain focus on core functionality.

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
  with<K extends string, V>(name: K, expression: V | (() => V)): VerifyChain<T> & Record<K, V>;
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

// Type inference helper with extension support
export type TypedVerifyChain<T> = 
  T extends string ? StringVerifyChain<T> :
  T extends any[] ? ArrayVerifyChain<T> :
  T extends Promise<infer U> ? PromiseVerifyChain<T, U> :
  T extends object ? ObjectVerifyChain<T> :
  VerifyChain<T>;

// Enable type augmentation through declaration merging
declare module '@cmdr-dev/testy' {
  interface TypedVerifyChain<T> {
    // Extensions will add their own conditional types here, e.g.:
    // T extends Date ? DateVerifyChain<T> :
    // T extends User ? UserVerifyChain<T> :
    // T extends Response ? HttpResponseVerifyChain<T> :
    // TypedVerifyChain<T>;
  }
}

// Example of how extensions augment TypedVerifyChain
declare module '@cmdr-dev/testy' {
  interface TypedVerifyChain<T> {
    T extends Date ? DateVerifyChain<T> :
    T extends User ? UserVerifyChain<T> :
    T extends Response ? HttpResponseVerifyChain<T> :
    TypedVerifyChain<T>;
  }
}

// Example of extension-specific chain interface
export interface DateVerifyChain<T extends Date> extends VerifyChain<T> {
  isBefore(date: Date): DateVerifyChain<T>;
  isAfter(date: Date): DateVerifyChain<T>;
  isBetween(start: Date, end: Date): DateVerifyChain<T>;
  isToday(): DateVerifyChain<T>;
  isSameDay(date: Date): DateVerifyChain<T>;
}

// Example of registering an extension
const dateExtension: VerifyExtension<Date> = {
  name: 'date',
  typeGuard: (value): value is Date => value instanceof Date,
  methods: {
    isBefore(this: VerifyChain<Date>, date: Date): VerifyChain<Date> {
      return this.satisfies(value => value < date);
    },
    isAfter(this: VerifyChain<Date>, date: Date): VerifyChain<Date> {
      return this.satisfies(value => value > date);
    },
    // ... other methods
  }
};

// Core function type
export type VerifyFunction = <T>(
  expression: T | (() => T)
) => TypedVerifyChain<T>;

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
  VerifyChain, ValidationResult, TypedVerifyChain,
  StringVerifyChain, ArrayVerifyChain, ObjectVerifyChain, PromiseVerifyChain
} from './types.js';

/**
 * Zero-cost implementation for disabled verifications.
 * When config.enabled is false, this chain is returned which implements
 * all methods as no-ops, ensuring no expressions or parameters are evaluated.
 */
export class NoOpChain<T> implements VerifyChain<T> {
  // Core chain methods
  with<K extends string, V>(name: K, expression: V | (() => V)): VerifyChain<T> & Record<K, V> {
    return this as any;
  }

  msg(template: string): VerifyChain<T> {
    return this;
  }

  context(description: string): VerifyChain<T> {
    return this;
  }

  satisfies<R>(predicate: (value: T) => R | ValidationResult): VerifyChain<T> {
    return this;
  }

  // String-specific methods
  matches(pattern: RegExp): StringVerifyChain<T> {
    return this as any;
  }

  startsWith(prefix: string): StringVerifyChain<T> {
    return this as any;
  }

  endsWith(suffix: string): StringVerifyChain<T> {
    return this as any;
  }

  includes(substring: string | any): StringVerifyChain<T> | ArrayVerifyChain<T> {
    return this as any;
  }

  length(len: number): StringVerifyChain<T> | ArrayVerifyChain<T> {
    return this as any;
  }

  // Array-specific methods
  contains(predicate: (item: any) => boolean): ArrayVerifyChain<T> {
    return this as any;
  }

  every(predicate: (item: any) => boolean): ArrayVerifyChain<T> {
    return this as any;
  }

  some(predicate: (item: any) => boolean): ArrayVerifyChain<T> {
    return this as any;
  }

  // Object-specific methods
  hasProperty(key: string | symbol, value?: any): ObjectVerifyChain<T> {
    return this as any;
  }

  hasProperties(props: Record<string, any>): ObjectVerifyChain<T> {
    return this as any;
  }

  // Promise-specific methods
  resolves(): VerifyChain<any> {
    return this;
  }

  rejects(): VerifyChain<Error> {
    return this;
  }

  eventually(timeout?: number): VerifyChain<any> {
    return this;
  }
}
```

### 6. Core Implementation

**packages/core/src/verify.ts**:
```typescript
import { 
  VerifyConfig, VerifyChain, VerifyFunction, TypedVerifyChain,
  StringVerifyChain, ArrayVerifyChain, ObjectVerifyChain, PromiseVerifyChain
} from './types.js';
import { 
  VerifyChainImpl, StringVerifyChainImpl, ArrayVerifyChainImpl,
  ObjectVerifyChainImpl, PromiseVerifyChainImpl
} from './chain.js';
import { NoOpChain } from './no-op-chain.js';
import { VerificationError } from './errors.js';

// Factory function to create appropriate chain type
function createChain<T>(value: T, config: VerifyConfig): TypedVerifyChain<T> {
  if (typeof value === 'string') {
    return new StringVerifyChainImpl<string>(value, config) as TypedVerifyChain<T>;
  }
  
  if (Array.isArray(value)) {
    return new ArrayVerifyChainImpl<any[]>(value, config) as TypedVerifyChain<T>;
  }
  
  if (value instanceof Promise) {
    return new PromiseVerifyChainImpl<any, any>(value, config) as TypedVerifyChain<T>;
  }
  
  if (value !== null && typeof value === 'object') {
    return new ObjectVerifyChainImpl<object>(value, config) as TypedVerifyChain<T>;
  }
  
  return new VerifyChainImpl<T>(value, config) as TypedVerifyChain<T>;
}

export function createVerify(config: VerifyConfig): VerifyFunction {
  return function verify<T>(expression: T | (() => T)): TypedVerifyChain<T> {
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

**packages/core/src/context.test.ts**:
```typescript
import { describe, it, expect, vi } from 'vitest';
import { createVerify } from './verify.js';
import { VerificationError } from './errors.js';

describe('Context Building and Evaluation Order', () => {
  const verify = createVerify({ name: 'test', enabled: true });

  describe('Evaluation Order', () => {
    it('evaluates with() expressions in reverse order', () => {
      const order: string[] = [];
      
      verify(true)
        .with('a', () => {
          order.push('a');
          return 1;
        })
        .with('b', () => {
          order.push('b');
          return 2;
        })
        .with('c', () => {
          order.push('c');
          return 3;
        });
      
      expect(order).toEqual(['c', 'b', 'a']);
    });

    it('evaluates main expression after all with() expressions', () => {
      const order: string[] = [];
      
      verify(() => {
        order.push('main');
        return true;
      })
        .with('a', () => {
          order.push('a');
          return 1;
        })
        .with('b', () => {
          order.push('b');
          return 2;
        });
      
      expect(order).toEqual(['b', 'a', 'main']);
    });

    it('stops evaluation on first error', () => {
      const order: string[] = [];
      
      try {
        verify(true)
          .with('a', () => {
            order.push('a');
            return 1;
          })
          .with('b', () => {
            order.push('b');
            throw new Error('test error');
          })
          .with('c', () => {
            order.push('c');
            return 3;
          });
      } catch (error) {
        expect(error).toBeInstanceOf(VerificationError);
        expect(order).toEqual(['c', 'b']);
      }
    });
  });

  describe('Context Access', () => {
    it('allows with() expressions to reference previous values', () => {
      const chain = verify(true)
        .with('a', 1)
        .with('b', function() { return this.a * 2; })
        .with('c', function() { return this.b + 1; });
      
      expect(chain['a']).toBe(1);
      expect(chain['b']).toBe(2);
      expect(chain['c']).toBe(3);
    });

    it('provides access to all previous values', () => {
      const chain = verify(true)
        .with('x', 10)
        .with('y', 20)
        .with('sum', function() { return this.x + this.y; })
        .with('result', function() { return this.sum * 2; });
      
      expect(chain['x']).toBe(10);
      expect(chain['y']).toBe(20);
      expect(chain['sum']).toBe(30);
      expect(chain['result']).toBe(60);
    });

    it('isolates context between verifications', () => {
      const chain1 = verify(true)
        .with('x', 1)
        .with('y', function() { return this.x + 1; });
      
      const chain2 = verify(true)
        .with('x', 2)
        .with('y', function() { return this.x + 2; });
      
      expect(chain1['x']).toBe(1);
      expect(chain1['y']).toBe(2);
      expect(chain2['x']).toBe(2);
      expect(chain2['y']).toBe(4);
    });
  });

  describe('Error Handling', () => {
    it('includes with() values in error messages', () => {
      try {
        verify(false)
          .with('x', 1)
          .with('y', function() { return this.x * 2; })
          .msg('Failed with x=#{x} and y=#{y}');
        expect.fail('Should have thrown');
      } catch (error) {
        expect(error).toBeInstanceOf(VerificationError);
        expect(error.message).toBe('Failed with x=1 and y=2');
      }
    });

    it('includes error location in with() expressions', () => {
      try {
        verify(true)
          .with('a', 1)
          .with('b', () => { throw new Error('test error'); })
          .with('c', 3);
        expect.fail('Should have thrown');
      } catch (error) {
        expect(error).toBeInstanceOf(VerificationError);
        expect(error.message).toContain('with:b');
        expect(error.message).toContain('test error');
      }
    });

    it('preserves error context', () => {
      try {
        verify(false)
          .with('a', 1)
          .with('b', 2)
          .context('Test Context')
          .msg('Test message');
        expect.fail('Should have thrown');
      } catch (error) {
        expect(error).toBeInstanceOf(VerificationError);
        expect(error.options.withValues).toEqual({ a: 1, b: 2 });
        expect(error.options.context).toBe('Test Context');
        expect(error.options.message).toBe('Test message');
      }
    });
  });

  describe('Template Interpolation', () => {
    it('interpolates simple values', () => {
      try {
        verify(false)
          .with('name', 'test')
          .with('value', 42)
          .msg('Failed for #{name} with value #{value}');
        expect.fail('Should have thrown');
      } catch (error) {
        expect(error).toBeInstanceOf(VerificationError);
        expect(error.message).toBe('Failed for test with value 42');
      }
    });

    it('interpolates computed values', () => {
      try {
        verify(false)
          .with('x', 10)
          .with('y', function() { return this.x * 2; })
          .with('z', function() { return this.y + 5; })
          .msg('Values: x=#{x}, y=#{y}, z=#{z}');
        expect.fail('Should have thrown');
      } catch (error) {
        expect(error).toBeInstanceOf(VerificationError);
        expect(error.message).toBe('Values: x=10, y=20, z=25');
      }
    });

    it('handles missing values', () => {
      try {
        verify(false)
          .with('a', 1)
          .msg('Value #{a} and #{missing}');
        expect.fail('Should have thrown');
      } catch (error) {
        expect(error).toBeInstanceOf(VerificationError);
        expect(error.message).toBe('Value 1 and #{missing}');
      }
    });

    it('formats objects and arrays', () => {
      try {
        verify(false)
          .with('obj', { x: 1, y: 2 })
          .with('arr', [1, 2, 3])
          .msg('Object: #{obj}, Array: #{arr}');
        expect.fail('Should have thrown');
      } catch (error) {
        expect(error).toBeInstanceOf(VerificationError);
        expect(error.message).toBe('Object: {"x":1,"y":2}, Array: [1,2,3]');
      }
    });
  });
});
```

**packages/core/src/chain.test.ts**:
```typescript
import { describe, it, expect, vi } from 'vitest';
import { createVerify } from './verify.js';
import { VerificationError } from './errors.js';

describe('Chain Implementations', () => {
  const verify = createVerify({ name: 'test', enabled: true });

  describe('String Chain', () => {
    it('matches regex pattern', () => {
      expect(() => verify('hello').matches(/^h/)).not.toThrow();
      expect(() => verify('hello').matches(/^x/)).toThrow(VerificationError);
    });

    it('checks string start', () => {
      expect(() => verify('hello').startsWith('h')).not.toThrow();
      expect(() => verify('hello').startsWith('x')).toThrow(VerificationError);
    });

    it('checks string end', () => {
      expect(() => verify('hello').endsWith('o')).not.toThrow();
      expect(() => verify('hello').endsWith('x')).toThrow(VerificationError);
    });

    it('checks string includes', () => {
      expect(() => verify('hello').includes('ll')).not.toThrow();
      expect(() => verify('hello').includes('xx')).toThrow(VerificationError);
    });

    it('checks string length', () => {
      expect(() => verify('hello').length(5)).not.toThrow();
      expect(() => verify('hello').length(3)).toThrow(VerificationError);
    });

    it('chains multiple verifications', () => {
      expect(() => verify('hello')
        .startsWith('h')
        .endsWith('o')
        .length(5)
        .includes('ll')
      ).not.toThrow();
    });

    it('provides detailed error messages', () => {
      try {
        verify('hello').matches(/^x/);
        expect.fail('Should have thrown');
      } catch (error) {
        expect(error).toBeInstanceOf(VerificationError);
        expect(error.message).toContain('Expected string to match pattern');
      }
    });
  });

  describe('Array Chain', () => {
    it('checks array includes', () => {
      expect(() => verify([1, 2, 3]).includes(2)).not.toThrow();
      expect(() => verify([1, 2, 3]).includes(4)).toThrow(VerificationError);
    });

    it('checks array length', () => {
      expect(() => verify([1, 2, 3]).length(3)).not.toThrow();
      expect(() => verify([1, 2, 3]).length(4)).toThrow(VerificationError);
    });

    it('checks array contains', () => {
      expect(() => verify([1, 2, 3]).contains(x => x > 2)).not.toThrow();
      expect(() => verify([1, 2, 3]).contains(x => x > 3)).toThrow(VerificationError);
    });

    it('checks array every', () => {
      expect(() => verify([1, 2, 3]).every(x => x > 0)).not.toThrow();
      expect(() => verify([1, 2, 3]).every(x => x > 1)).toThrow(VerificationError);
    });

    it('checks array some', () => {
      expect(() => verify([1, 2, 3]).some(x => x > 2)).not.toThrow();
      expect(() => verify([1, 2, 3]).some(x => x > 3)).toThrow(VerificationError);
    });

    it('chains multiple verifications', () => {
      expect(() => verify([1, 2, 3])
        .length(3)
        .includes(2)
        .every(x => x > 0)
        .some(x => x > 2)
      ).not.toThrow();
    });

    it('provides detailed error messages', () => {
      try {
        verify([1, 2, 3]).every(x => x > 2);
        expect.fail('Should have thrown');
      } catch (error) {
        expect(error).toBeInstanceOf(VerificationError);
        expect(error.message).toContain('Expected every item in array to match predicate');
      }
    });
  });

  describe('Object Chain', () => {
    const obj = { a: 1, b: 2, c: { d: 3 } };

    it('checks object has property', () => {
      expect(() => verify(obj).hasProperty('a')).not.toThrow();
      expect(() => verify(obj).hasProperty('x')).toThrow(VerificationError);
    });

    it('checks object property value', () => {
      expect(() => verify(obj).hasProperty('a', 1)).not.toThrow();
      expect(() => verify(obj).hasProperty('a', 2)).toThrow(VerificationError);
    });

    it('checks multiple properties', () => {
      expect(() => verify(obj).hasProperties({ a: 1, b: 2 })).not.toThrow();
      expect(() => verify(obj).hasProperties({ a: 1, x: 2 })).toThrow(VerificationError);
    });

    it('chains multiple verifications', () => {
      expect(() => verify(obj)
        .hasProperty('a')
        .hasProperty('b', 2)
        .hasProperties({ c: { d: 3 } })
      ).not.toThrow();
    });

    it('provides detailed error messages', () => {
      try {
        verify(obj).hasProperty('x');
        expect.fail('Should have thrown');
      } catch (error) {
        expect(error).toBeInstanceOf(VerificationError);
        expect(error.message).toContain('Expected object to have property x');
      }
    });
  });

  describe('Promise Chain', () => {
    it('checks promise resolves', async () => {
      await expect(verify(Promise.resolve(5)).resolves()).resolves.not.toThrow();
      await expect(verify(Promise.reject(new Error('test'))).resolves()).rejects.toThrow();
    });

    it('checks promise rejects', async () => {
      await expect(verify(Promise.reject(new Error('test'))).rejects()).resolves.not.toThrow();
      await expect(verify(Promise.resolve(5)).rejects()).rejects.toThrow();
    });

    it('handles timeouts', async () => {
      await expect(verify(Promise.resolve(5)).eventually(100)).resolves.not.toThrow();
      await expect(verify(new Promise(resolve => setTimeout(resolve, 200))).eventually(100)).rejects.toThrow(/Timeout/);
    });

    it('chains with other verifications after resolution', async () => {
      const chain = await verify(Promise.resolve([1, 2, 3]))
        .resolves()
        .then(result => result
          .length(3)
          .includes(2)
          .every(x => x > 0)
        );
      
      expect(chain).toBeDefined();
    });

    it('provides detailed error messages', async () => {
      try {
        await verify(Promise.reject(new Error('test error'))).resolves();
        expect.fail('Should have thrown');
      } catch (error) {
        expect(error).toBeInstanceOf(VerificationError);
        expect(error.message).toContain('Expected promise to resolve');
        expect(error.message).toContain('test error');
      }
    });
  });

  describe('Context Building', () => {
    it('evaluates with() expressions in reverse order', () => {
      const order: string[] = [];
      
      verify(true)
        .with('a', () => {
          order.push('a');
          return 1;
        })
        .with('b', () => {
          order.push('b');
          return 2;
        })
        .with('c', () => {
          order.push('c');
          return 3;
        });
      
      expect(order).toEqual(['c', 'b', 'a']);
    });

    it('allows with() expressions to reference previous values', () => {
      const chain = verify(true)
        .with('a', 1)
        .with('b', function() { return this.a * 2; })
        .with('c', function() { return this.b + 1; });
      
      expect(chain['a']).toBe(1);
      expect(chain['b']).toBe(2);
      expect(chain['c']).toBe(3);
    });

    it('includes with() values in error messages', () => {
      try {
        verify(false)
          .with('x', 1)
          .with('y', function() { return this.x * 2; })
          .msg('Failed with x=#{x} and y=#{y}');
        expect.fail('Should have thrown');
      } catch (error) {
        expect(error).toBeInstanceOf(VerificationError);
        expect(error.message).toBe('Failed with x=1 and y=2');
      }
    });
  });
});
```

**packages/core/src/verify.test.ts**:
```typescript
import { describe, it, expect, vi } from 'vitest';
import { createVerify } from './verify.js';
import { NoOpChain } from './no-op-chain.js';
import { VerificationError } from './errors.js';

describe('Verify Function', () => {
  describe('Basic Functionality', () => {
    it('creates a verify function', () => {
      const verify = createVerify({ name: 'test', enabled: true });
      expect(typeof verify).toBe('function');
    });

    it('evaluates expressions immediately', () => {
      const verify = createVerify({ name: 'test', enabled: true });
      expect(() => verify(true)).not.toThrow();
      expect(() => verify(false)).toThrow(VerificationError);
    });

    it('evaluates function expressions', () => {
      const verify = createVerify({ name: 'test', enabled: true });
      const fn = vi.fn(() => true);
      verify(fn);
      expect(fn).toHaveBeenCalledTimes(1);
    });
  });

  describe('NoOpChain Behavior', () => {
    it('returns NoOpChain when disabled', () => {
      const verify = createVerify({ name: 'test', enabled: false });
      const result = verify(false);
      expect(result).toBeInstanceOf(NoOpChain);
    });

    it('does not evaluate expressions when disabled', () => {
      const verify = createVerify({ name: 'test', enabled: false });
      const fn = vi.fn(() => { throw new Error('Should not be called'); });
      verify(fn);
      expect(fn).not.toHaveBeenCalled();
    });

    it('does not evaluate with() expressions when disabled', () => {
      const verify = createVerify({ name: 'test', enabled: false });
      const fn = vi.fn(() => 42);
      verify(true).with('value', fn);
      expect(fn).not.toHaveBeenCalled();
    });

    it('chains all methods without evaluation when disabled', () => {
      const verify = createVerify({ name: 'test', enabled: false });
      const chain = verify('test')
        .with('x', () => { throw new Error('Should not be called'); })
        .msg('Error message')
        .context('Test context')
        .matches(/test/)
        .startsWith('t')
        .endsWith('t')
        .includes('es')
        .length(4);

      expect(chain).toBeInstanceOf(NoOpChain);
    });
  });

  describe('Type-Specific Chains', () => {
    const verify = createVerify({ name: 'test', enabled: true });

    describe('String Chain', () => {
      it('provides string-specific methods', () => {
        expect(() => verify('hello').matches(/^h/)).not.toThrow();
        expect(() => verify('hello').startsWith('h')).not.toThrow();
        expect(() => verify('hello').endsWith('o')).not.toThrow();
        expect(() => verify('hello').includes('ll')).not.toThrow();
        expect(() => verify('hello').length(5)).not.toThrow();

        expect(() => verify('hello').matches(/^x/)).toThrow();
        expect(() => verify('hello').startsWith('x')).toThrow();
        expect(() => verify('hello').endsWith('x')).toThrow();
        expect(() => verify('hello').includes('x')).toThrow();
        expect(() => verify('hello').length(3)).toThrow();
      });
    });

    describe('Array Chain', () => {
      it('provides array-specific methods', () => {
        expect(() => verify([1, 2, 3]).includes(2)).not.toThrow();
        expect(() => verify([1, 2, 3]).length(3)).not.toThrow();
        expect(() => verify([1, 2, 3]).contains(x => x > 1)).not.toThrow();
        expect(() => verify([1, 2, 3]).every(x => x > 0)).not.toThrow();
        expect(() => verify([1, 2, 3]).some(x => x > 2)).not.toThrow();

        expect(() => verify([1, 2, 3]).includes(4)).toThrow();
        expect(() => verify([1, 2, 3]).length(4)).toThrow();
        expect(() => verify([1, 2, 3]).contains(x => x > 3)).toThrow();
        expect(() => verify([1, 2, 3]).every(x => x > 1)).toThrow();
        expect(() => verify([1, 2, 3]).some(x => x > 3)).toThrow();
      });
    });

    describe('Object Chain', () => {
      it('provides object-specific methods', () => {
        const obj = { a: 1, b: 2 };
        expect(() => verify(obj).hasProperty('a')).not.toThrow();
        expect(() => verify(obj).hasProperty('a', 1)).not.toThrow();
        expect(() => verify(obj).hasProperties({ a: 1, b: 2 })).not.toThrow();

        expect(() => verify(obj).hasProperty('c')).toThrow();
        expect(() => verify(obj).hasProperty('a', 2)).toThrow();
        expect(() => verify(obj).hasProperties({ a: 1, c: 3 })).toThrow();
      });
    });

    describe('Promise Chain', () => {
      it('provides promise-specific methods', async () => {
        await expect(verify(Promise.resolve(5)).resolves()).resolves.not.toThrow();
        await expect(verify(Promise.reject(new Error('test'))).rejects()).resolves.not.toThrow();
        
        await expect(verify(Promise.reject(new Error('test'))).resolves()).rejects.toThrow();
        await expect(verify(Promise.resolve(5)).rejects()).rejects.toThrow();
        
        await expect(verify(Promise.resolve(5)).eventually()).resolves.not.toThrow();
        await expect(verify(new Promise(resolve => setTimeout(() => resolve(5), 50))).eventually(100)).resolves.not.toThrow();
        await expect(verify(new Promise(resolve => setTimeout(() => resolve(5), 100))).eventually(50)).rejects.toThrow(/Timeout/);
      });
    });
  });

  describe('Context Building', () => {
    const verify = createVerify({ name: 'test', enabled: true });

    it('builds context from with() expressions', () => {
      const chain = verify(true)
        .with('a', 1)
        .with('b', () => 2)
        .with('c', { value: 3 });

      expect(chain['a']).toBe(1);
      expect(chain['b']).toBe(2);
      expect(chain['c']).toEqual({ value: 3 });
    });

    it('interpolates context values in messages', () => {
      try {
        verify(false)
          .with('name', 'test')
          .with('value', 42)
          .msg('Failed for #{name} with value #{value}');
        expect.fail('Should have thrown');
      } catch (error) {
        expect(error).toBeInstanceOf(VerificationError);
        expect(error.options.message).toBe('Failed for test with value 42');
      }
    });

    it('preserves context in error objects', () => {
      try {
        verify(false)
          .with('a', 1)
          .with('b', 2)
          .context('Test Context')
          .msg('Test message');
        expect.fail('Should have thrown');
      } catch (error) {
        expect(error).toBeInstanceOf(VerificationError);
        expect(error.options.withValues).toEqual({ a: 1, b: 2 });
        expect(error.options.context).toBe('Test Context');
        expect(error.options.message).toBe('Test message');
      }
    });
  });
});
```

## Phase 2: Fluent API and Method Chaining (Week 2-3)

### 1. Chain Implementation

**packages/core/src/chain.ts**:
```typescript
import { 
  VerifyChain, VerifyConfig, ChainEvaluationResult,
  StringVerifyChain, ArrayVerifyChain, ObjectVerifyChain, PromiseVerifyChain,
  TypedVerifyChain, ValidationResult
} from './types.js';
import { VerificationError } from './errors.js';

// Base chain implementation
export class VerifyChainImpl<T> implements VerifyChain<T> {
  protected _value: T;
  protected _config: VerifyConfig;
  protected _message?: string;
  protected _context?: string;
  protected _withExpressions: Array<{
    name: string;
    expression: () => any;
    result?: any;
    error?: Error;
    values: Record<string, any>;
  }> = [];

  constructor(value: T, config: VerifyConfig) {
    this._value = value;
    this._config = config;
  }

  msg(template: string): VerifyChain<T> {
    this._message = template;
    return this;
  }

  with<K extends string, V>(name: K, expression: V | (() => V)): VerifyChain<T> & Record<K, V> {
    // Store the expression for later evaluation
    this._withExpressions.unshift({
      name,
      expression: typeof expression === 'function' 
        ? expression as () => V
        : () => expression,
      values: {}
    });
    
    // Return this with the property added
    const chain = this as any;
    Object.defineProperty(chain, name, {
      get: () => {
        // Find the expression result
        const expr = this._withExpressions.find(e => e.name === name);
        return expr?.result;
      }
    });
    
    return chain;
  }

  context(description: string): VerifyChain<T> {
    this._context = description;
    return this;
  }

  satisfies<R>(predicate: (value: T) => R | ValidationResult): VerifyChain<T> {
    // Evaluate the chain first
    const evaluation = this.evaluate();
    
    // Then evaluate the predicate
    const result = predicate(this._value);
    const isValid = typeof result === 'object' && 'valid' in result 
      ? result.valid 
      : Boolean(result);
    
    if (!isValid) {
      throw new VerificationError({
        config: this._config,
        value: this._value,
        message: this._formatError(
          typeof result === 'object' && 'message' in result 
            ? result.message 
            : this._interpolateTemplate(this._message),
          'main',
          evaluation
        ),
        context: this._context,
        withValues: evaluation.context
      });
    }
    
    return this;
  }

  protected evaluate(): ChainEvaluationResult {
    const context: Record<string, any> = {};
    const withResults = [];
    
    // Evaluate with() expressions in reverse order (last to first)
    for (const expr of this._withExpressions) {
      try {
        // Expression can use previously evaluated values
        expr.result = expr.expression.call(context);
        context[expr.name] = expr.result;
        
        withResults.push({
          name: expr.name,
          values: expr.values,
          result: expr.result
        });
      } catch (error) {
        expr.error = error as Error;
        withResults.push({
          name: expr.name,
          values: expr.values,
          error
        });
        throw new VerificationError({
          config: this._config,
          value: undefined,
          message: this._formatError(error as Error, `with:${expr.name}`),
          context: this._context,
          withValues: context
        });
      }
    }
    
    // Evaluate main expression
    const mainResult = {
      values: {},
      result: this._value,
    };
    
    return {
      main: mainResult,
      withResults,
      context,
      verifyResult: Boolean(this._value)
    };
  }

  protected _interpolateTemplate(template?: string): string {
    if (!template) return 'Verification failed';
    
    const evaluation = this.evaluate();
    return template.replace(/#\{([^}]+)\}/g, (_, key) => {
      return String(evaluation.context[key] ?? `#\{${key}\}`);
    });
  }

  protected _formatError(error: Error | string, location: string, evaluation?: ChainEvaluationResult): string {
    const lines: string[] = [];
    const message = typeof error === 'string' ? error : error.message;
    
    lines.push(`FAILED: ${message}`);
    if (this._context) {
      lines.push(`Context: ${this._context}`);
    }
    
    if (evaluation) {
      // Show main expression evaluation
      lines.push('\nverify() expression:');
      Object.entries(evaluation.main.values).forEach(([id, value], index) => {
        lines.push(`${index + 1}. ${id} → ${this._formatValue(value)}`);
      });
      
      // Show with() expression evaluations
      evaluation.withResults.forEach(withResult => {
        lines.push(`\nwith("${withResult.name}") expression:`);
        Object.entries(withResult.values).forEach(([id, value], index) => {
          lines.push(`${index + 1}. ${id} → ${this._formatValue(value)}`);
        });
      });
      
      // Show final context
      lines.push('\nContext values:');
      Object.entries(evaluation.context).forEach(([key, value]) => {
        lines.push(`- ${key}: ${this._formatValue(value)}`);
      });
    }
    
    return lines.join('\n');
  }

  protected _formatValue(value: unknown): string {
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
}

// String-specific chain implementation
export class StringVerifyChainImpl<T extends string> extends VerifyChainImpl<T> implements StringVerifyChain<T> {
  matches(pattern: RegExp): StringVerifyChain<T> {
    if (!pattern.test(this._value)) {
      throw new VerificationError({
        config: this._config,
        value: this._value,
        message: this._formatError(
          `Expected string to match pattern ${pattern}`,
          'main',
          this.evaluate()
        ),
        context: this._context,
        withValues: this.evaluate().context
      });
    }
    return this;
  }

  startsWith(prefix: string): StringVerifyChain<T> {
    if (!this._value.startsWith(prefix)) {
      throw new VerificationError({
        config: this._config,
        value: this._value,
        message: this._formatError(
          `Expected string to start with "${prefix}"`,
          'main',
          this.evaluate()
        ),
        context: this._context,
        withValues: this.evaluate().context
      });
    }
    return this;
  }

  endsWith(suffix: string): StringVerifyChain<T> {
    if (!this._value.endsWith(suffix)) {
      throw new VerificationError({
        config: this._config,
        value: this._value,
        message: this._formatError(
          `Expected string to end with "${suffix}"`,
          'main',
          this.evaluate()
        ),
        context: this._context,
        withValues: this.evaluate().context
      });
    }
    return this;
  }

  includes(substring: string): StringVerifyChain<T> {
    if (!this._value.includes(substring)) {
      throw new VerificationError({
        config: this._config,
        value: this._value,
        message: this._formatError(
          `Expected string to include "${substring}"`,
          'main',
          this.evaluate()
        ),
        context: this._context,
        withValues: this.evaluate().context
      });
    }
    return this;
  }

  length(len: number): StringVerifyChain<T> {
    if (this._value.length !== len) {
      throw new VerificationError({
        config: this._config,
        value: this._value,
        message: this._formatError(
          `Expected string to have length ${len}, got ${this._value.length}`,
          'main',
          this.evaluate()
        ),
        context: this._context,
        withValues: this.evaluate().context
      });
    }
    return this;
  }
}

// Array-specific chain implementation
export class ArrayVerifyChainImpl<T extends any[]> extends VerifyChainImpl<T> implements ArrayVerifyChain<T> {
  includes(item: any): ArrayVerifyChain<T> {
    if (!this._value.includes(item)) {
      throw new VerificationError({
        config: this._config,
        value: this._value,
        message: this._formatError(
          `Expected array to include ${this._formatValue(item)}`,
          'main',
          this.evaluate()
        ),
        context: this._context,
        withValues: this.evaluate().context
      });
    }
    return this;
  }

  length(len: number): ArrayVerifyChain<T> {
    if (this._value.length !== len) {
      throw new VerificationError({
        config: this._config,
        value: this._value,
        message: this._formatError(
          `Expected array to have length ${len}, got ${this._value.length}`,
          'main',
          this.evaluate()
        ),
        context: this._context,
        withValues: this.evaluate().context
      });
    }
    return this;
  }

  contains(predicate: (item: any) => boolean): ArrayVerifyChain<T> {
    if (!this._value.some(predicate)) {
      throw new VerificationError({
        config: this._config,
        value: this._value,
        message: this._formatError(
          'Expected array to contain matching item',
          'main',
          this.evaluate()
        ),
        context: this._context,
        withValues: this.evaluate().context
      });
    }
    return this;
  }

  every(predicate: (item: any) => boolean): ArrayVerifyChain<T> {
    if (!this._value.every(predicate)) {
      throw new VerificationError({
        config: this._config,
        value: this._value,
        message: this._formatError(
          'Expected every item in array to match predicate',
          'main',
          this.evaluate()
        ),
        context: this._context,
        withValues: this.evaluate().context
      });
    }
    return this;
  }

  some(predicate: (item: any) => boolean): ArrayVerifyChain<T> {
    if (!this._value.some(predicate)) {
      throw new VerificationError({
        config: this._config,
        value: this._value,
        message: this._formatError(
          'Expected some item in array to match predicate',
          'main',
          this.evaluate()
        ),
        context: this._context,
        withValues: this.evaluate().context
      });
    }
    return this;
  }
}

// Object-specific chain implementation
export class ObjectVerifyChainImpl<T extends object> extends VerifyChainImpl<T> implements ObjectVerifyChain<T> {
  hasProperty(key: string | symbol, value?: any): ObjectVerifyChain<T> {
    const hasKey = key in this._value;
    
    if (!hasKey) {
      throw new VerificationError({
        config: this._config,
        value: this._value,
        message: this._formatError(
          `Expected object to have property ${String(key)}`,
          'main',
          this.evaluate()
        ),
        context: this._context,
        withValues: this.evaluate().context
      });
    }
    
    if (value !== undefined && (this._value as any)[key] !== value) {
      throw new VerificationError({
        config: this._config,
        value: this._value,
        message: this._formatError(
          `Expected property ${String(key)} to equal ${this._formatValue(value)}`,
          'main',
          this.evaluate()
        ),
        context: this._context,
        withValues: this.evaluate().context
      });
    }
    
    return this;
  }

  hasProperties(props: Record<string, any>): ObjectVerifyChain<T> {
    for (const [key, value] of Object.entries(props)) {
      this.hasProperty(key, value);
    }
    return this;
  }
}

// Promise-specific chain implementation
export class PromiseVerifyChainImpl<T extends Promise<U>, U> extends VerifyChainImpl<T> implements PromiseVerifyChain<T, U> {
  async resolves(): Promise<VerifyChain<U>> {
    try {
      const value = await this._value;
      return new VerifyChainImpl<U>(value, this._config);
    } catch (error) {
      throw new VerificationError({
        config: this._config,
        value: this._value,
        message: this._formatError(
          `Expected promise to resolve, but it rejected with: ${error}`,
          'main',
          this.evaluate()
        ),
        context: this._context,
        withValues: this.evaluate().context
      });
    }
  }

  async rejects(): Promise<VerifyChain<Error>> {
    try {
      await this._value;
      throw new VerificationError({
        config: this._config,
        value: this._value,
        message: this._formatError(
          'Expected promise to reject, but it resolved',
          'main',
          this.evaluate()
        ),
        context: this._context,
        withValues: this.evaluate().context
      });
    } catch (error) {
      if (error instanceof VerificationError) {
        throw error;
      }
      return new VerifyChainImpl<Error>(error as Error, this._config);
    }
  }

  async eventually(timeout = 5000): Promise<VerifyChain<U>> {
    const timeoutPromise = new Promise<never>((_, reject) => {
      setTimeout(() => reject(new Error(`Timeout of ${timeout}ms exceeded`)), timeout);
    });
    
    try {
      const value = await Promise.race([this._value, timeoutPromise]);
      return new VerifyChainImpl<U>(value as U, this._config);
    } catch (error) {
      throw new VerificationError({
        config: this._config,
        value: this._value,
        message: this._formatError(
          `Promise failed: ${error}`,
          'main',
          this.evaluate()
        ),
        context: this._context,
        withValues: this.evaluate().context
      });
    }
  }
}

// Factory function to create appropriate chain type
export function createChain<T>(value: T, config: VerifyConfig): TypedVerifyChain<T> {
  if (typeof value === 'string') {
    return new StringVerifyChainImpl<string>(value, config) as TypedVerifyChain<T>;
  }
  
  if (Array.isArray(value)) {
    return new ArrayVerifyChainImpl<any[]>(value, config) as TypedVerifyChain<T>;
  }
  
  if (value instanceof Promise) {
    return new PromiseVerifyChainImpl<any, any>(value, config) as TypedVerifyChain<T>;
  }
  
  if (value !== null && typeof value === 'object') {
    return new ObjectVerifyChainImpl<object>(value, config) as TypedVerifyChain<T>;
  }
  
  return new VerifyChainImpl<T>(value, config) as TypedVerifyChain<T>;
}
  private state: {
    value: T;
    config: VerifyConfig;
    message?: string;
    context?: string;
    withExpressions: Array<{
      name: string;
      expression: () => any;
      result?: any;
      error?: Error;
      values: Record<string, any>;
    }>;
  };

  constructor(value: T, config: VerifyConfig) {
    this.state = {
      value,
      config,
      withExpressions: []
    };
  }

  msg(template: string): VerifyChain<T> {
    this.state.message = template;
    return this;
  }

  with<K extends string, V>(name: K, expression: V | (() => V)): VerifyChain<T> & Record<K, V> {
    // Store the expression for later evaluation
    this.state.withExpressions.unshift({
      name,
      expression: typeof expression === 'function' 
        ? expression as () => V
        : () => expression,
      values: {}
    });
    
    // Return this with the property added
    const chain = this as any;
    Object.defineProperty(chain, name, {
      get: () => {
        // Find the expression result
        const expr = this.state.withExpressions.find(e => e.name === name);
        return expr?.result;
      }
    });
    
    return chain;
  }

  context(description: string): VerifyChain<T> {
    this.state.context = description;
    return this;
  }

  evaluate(): ChainEvaluationResult {
    const context: Record<string, any> = {};
    const withResults = [];
    
    // Evaluate with() expressions in reverse order (last to first)
    for (const expr of this.state.withExpressions) {
      try {
        // Expression can use previously evaluated values
        expr.result = expr.expression.call(context);
        context[expr.name] = expr.result;
        
        withResults.push({
          name: expr.name,
          values: expr.values,
          result: expr.result
        });
      } catch (error) {
        expr.error = error as Error;
        withResults.push({
          name: expr.name,
          values: expr.values,
          error
        });
        throw new VerificationError({
          config: this.state.config,
          value: undefined,
          message: this._formatError(error as Error, `with:${expr.name}`),
          context: this.state.context,
          withValues: context
        });
      }
    }
    
    // Evaluate main expression
    const mainResult = {
      values: {},
      result: this.state.value,
    };
    
    return {
      main: mainResult,
      withResults,
      context,
      verifyResult: Boolean(this.state.value)
    };
  }

  satisfies<R>(predicate: (value: T) => R | ValidationResult): VerifyChain<T> {
    // Evaluate the chain first
    const evaluation = this.evaluate();
    
    // Then evaluate the predicate
    const result = predicate(this.state.value);
    const isValid = typeof result === 'object' && 'valid' in result 
      ? result.valid 
      : Boolean(result);
    
    if (!isValid) {
      throw new VerificationError({
        config: this.state.config,
        value: this.state.value,
        message: this._formatError(
          typeof result === 'object' && 'message' in result 
            ? result.message 
            : this._interpolateTemplate(this.state.message),
          'main',
          evaluation
        ),
        context: this.state.context,
        withValues: evaluation.context
      });
    }
    
    return this;
  }

  private _interpolateTemplate(template?: string): string {
    if (!template) return 'Verification failed';
    
    const evaluation = this.evaluate();
    return template.replace(/#\{([^}]+)\}/g, (_, key) => {
      return String(evaluation.context[key] ?? `#\{${key}\}`);
    });
  }

  private _formatError(error: Error | string, location: string, evaluation?: ChainEvaluationResult): string {
    const lines: string[] = [];
    const message = typeof error === 'string' ? error : error.message;
    
    lines.push(`FAILED: ${message}`);
    if (this.state.context) {
      lines.push(`Context: ${this.state.context}`);
    }
    
    if (evaluation) {
      // Show main expression evaluation
      lines.push('\nverify() expression:');
      Object.entries(evaluation.main.values).forEach(([id, value], index) => {
        lines.push(`${index + 1}. ${id} → ${this._formatValue(value)}`);
      });
      
      // Show with() expression evaluations
      evaluation.withResults.forEach(withResult => {
        lines.push(`\nwith("${withResult.name}") expression:`);
        Object.entries(withResult.values).forEach(([id, value], index) => {
          lines.push(`${index + 1}. ${id} → ${this._formatValue(value)}`);
        });
      });
      
      // Show final context
      lines.push('\nContext values:');
      Object.entries(evaluation.context).forEach(([key, value]) => {
        lines.push(`- ${key}: ${this._formatValue(value)}`);
      });
    }
    
    return lines.join('\n');
  }

  private _formatValue(value: unknown): string {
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
