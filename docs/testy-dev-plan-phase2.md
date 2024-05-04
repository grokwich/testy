# Testy Development Plan - Phase 2: Fluent API and Method Chaining

## Overview

Phase 2 focuses on implementing the fluent API with method chaining capabilities, building on the core foundation established in Phase 1.

## Timeline

Weeks 2-3

## Key Objectives

1. **Chain Implementation**: Build the complete chain implementation with all core methods
2. **Type-Specific Chains**: Implement specialized chains for different runtime types
3. **Extension Framework**: Create the basic extension mechanism
4. **Error Formatting**: Implement detailed error formatting and reporting

## Implementation Details

### 1. Chain Implementation

**packages/core/src/chain.ts**:
```typescript
import {
  VerifyChain, VerifyConfig, ChainEvaluationResult,
  StringVerifyChain, ArrayVerifyChain, ObjectVerifyChain, PromiseVerifyChain,
  ValidationResult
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

  with(name: string, expression: any): VerifyChain<T> {
    // Store the expression for later evaluation
    this._withExpressions.unshift({
      name,
      expression: typeof expression === 'function'
        ? expression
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

  async rejects(): Promise<VerifyChain<e>> {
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
      return new VerifyChainImpl<e>(error as Error, this._config);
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
```

### 2. Type-Specific Chains

Type-specific chains are now applied at runtime based on value detection, rather than through TypeScript generics. The runtime type detection happens in the factory function created in Phase 1.

### 3. Extension Methods

**packages/core/src/extensions.ts**:
```typescript
import { VerifyChain, VerifyExtension } from './types.js';

const extensions: Map<string, VerifyExtension<any>> = new Map();

export function registerExtension<T>(extension: VerifyExtension<T>): void {
  extensions.set(extension.name, extension);
}

export function getExtensions(): Map<string, VerifyExtension<any>> {
  return extensions;
}

export function getExtensionsForValue(value: unknown): VerifyExtension<any>[] {
  const matching: VerifyExtension<any>[] = [];

  for (const extension of extensions.values()) {
    if (extension.typeGuard && extension.typeGuard(value)) {
      matching.push(extension);
    }
  }

  return matching;
}
```

## Key Implementation Points

### 1. Method Chaining

All methods return the chain instance (or appropriate chain type) to enable fluent chaining:

```typescript
verify(value)
  .with('context', contextValue)
  .satisfies(predicate)
  .msg('Verification failed: #{context}');
```

### 2. Evaluation Order

The chain evaluates in the following order:
1. `with()` expressions (in reverse order)
2. Main `verify()` expression
3. Any verification methods (`satisfies()`, type-specific methods)

### 3. Error Formatting

Errors include:
- The main error message
- Context information
- Step-by-step evaluation of expressions
- Context values from `with()` expressions

### 4. Type-Specific Methods

Methods are available based on runtime type detection:
- String: `matches()`, `startsWith()`, `endsWith()`, `includes()`, `length()`
- Array: `includes()`, `length()`, `contains()`, `every()`, `some()`
- Object: `hasProperty()`, `hasProperties()`
- Promise: `resolves()`, `rejects()`, `eventually()`

## Testing

### Chain Implementation Tests

```typescript
describe('Chain Implementation', () => {
  describe('Basic Chaining', () => {
    it('chains multiple methods', () => {
      verify('hello')
        .startsWith('h')
        .endsWith('o')
        .length(5)
        .msg('String validation failed');
    });

    it('evaluates with() expressions in correct order', () => {
      const order: string[] = [];

      verify(true)
        .with('a', () => { order.push('a'); return 1; })
        .with('b', () => { order.push('b'); return 2; })
        .with('c', () => { order.push('c'); return 3; });

      expect(order).toEqual(['c', 'b', 'a']);
    });
  });

  describe('Error Formatting', () => {
    it('includes context in error messages', () => {
      try {
        verify(false)
          .with('user', { name: 'John' })
          .msg('User #{user.name} verification failed');
        fail('Should have thrown');
      } catch (error) {
        expect(error.message).toContain('User John verification failed');
      }
    });
  });
});
```

## Success Criteria

1. **Complete Chain Implementation**
   - All core chain methods working correctly
   - Type-specific methods functioning with runtime detection
   - Error formatting producing clear, detailed messages

2. **Method Chaining**
   - All methods properly return chain instances
   - Methods can be chained in any order
   - Type-specific methods only available for appropriate types

3. **Extension Framework**
   - Extension registration mechanism working
   - Extensions properly detected based on value type
   - Extension methods integrated into chain

4. **Testing**
   - Comprehensive test coverage for all chain methods
   - Type-specific behavior tests
   - Error formatting validation
   - Extension integration tests

## Dependencies

This phase builds directly on Phase 1's core foundation:
- Uses the types and interfaces defined in Phase 1
- Extends the basic chain structure
- Implements the runtime type detection strategy

## Next Steps

After Phase 2, the project will move on to:
- Phase 3: AST Transformation and Babel Plugin
- Phase 4: Runtime Implementation and beyond
