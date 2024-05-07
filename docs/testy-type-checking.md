# Testy: Type System and Runtime Type Detection

## Overview

This document describes the type system design for Testy, focusing on the runtime type detection approach and how it enables a flexible yet powerful API.

## Type Design Decisions

### The `any` Type Decision

Testy uses `any` as the input type for both `verify()` and `with()`:

```typescript
function verify(expression: any): VerifyChain<any>;

interface VerifyChain<T> {
  with(name: string, expression: any): VerifyChain<T>;
  // ...
}
```

#### Rationale

1. **Expression Decomposition**: The primary reason for using `any` is to support the `with()` pattern:
   ```typescript
   verify(userAge >= minAge)
     .with('userAge', user.profile.age)
     .with('minAge', config.minAge)
   ```
   TypeScript cannot statically type `userAge` and `minAge` in the verify expression since they're defined later in the chain.

2. **Runtime Type Detection**: Instead of compile-time generics, Testy uses runtime type detection to provide appropriate methods:
   ```typescript
   verify("hello").matches(/^h/);  // String methods available
   verify([1,2,3]).includes(2);    // Array methods available
   ```

3. **Simplified API**: Avoids complex generic type signatures that would make the API harder to use and understand.

4. **Progressive Enhancement**: The TypeScript plugin can add compile-time checking while the base API remains simple.

5. **Lazy Evaluation Support**: Using `any` allows both direct expressions and function expressions to be handled consistently:
   ```typescript
   verify(x > 0);  // Direct expression
   verify(() => x > 0);  // Function expression
   ```
   Both are automatically transformed into lazily evaluated functions, ensuring expressions aren't evaluated when verifications are disabled.

### Trade-offs

**Benefits:**
- Simple, consistent API
- Supports expression decomposition pattern
- No complex generic type signatures
- Works in both JavaScript and TypeScript
- Supports automatic lazy evaluation transformation

**Limitations:**
- No compile-time type checking without the plugin
- Potential for runtime type errors
- Less IDE support without the plugin

## VerifyChain Type System

### Base Interface

```typescript
interface VerifyChain<T> {
  // Core chain methods
  with(name: string, expression: any): VerifyChain<T>;
  msg(template: string): VerifyChain<T>;
  
  // Utility methods (available at any point)
  context(): Record<string, unknown>;
  throws(errorType?: Constructor<Error>): boolean;
  
  // Future advanced features
  timeout(ms: number): VerifyChain<T>;
  retry(options: RetryOptions): VerifyChain<T>;
  skip(condition: boolean, reason?: string): VerifyChain<T>;
  inspect(): VerifyChain<T>;
  debug(): VerifyChain<T>;
}
```

### Type-Specific Chains

While Testy maintains type-specific chain interfaces for future extensibility, the core interfaces are intentionally minimal:

```typescript
interface StringVerifyChain extends VerifyChain<string> {
    // Core chain methods
    with<V>(name: string, value: V): StringVerifyChain;
    msg(template: string): StringVerifyChain;
    
    // Utility methods
    context(): Record<string, unknown>;
    throws(errorType?: Constructor<Error>): boolean;
}

interface ArrayVerifyChain<T> extends VerifyChain<T[]> {
    // Core chain methods
    with<V>(name: string, value: V): ArrayVerifyChain<T>;
    msg(template: string): ArrayVerifyChain<T>;
    
    // Utility methods
    context(): Record<string, unknown>;
    throws(errorType?: Constructor<Error>): boolean;
}

interface ObjectVerifyChain<T extends object> extends VerifyChain<T> {
    // Core chain methods
    with<V>(name: string, value: V): ObjectVerifyChain<T>;
    msg(template: string): ObjectVerifyChain<T>;
    
    // Utility methods
    context(): Record<string, unknown>;
    throws(errorType?: Constructor<Error>): boolean;
}

interface PromiseVerifyChain<T> extends VerifyChain<Promise<T>> {
    // Core chain methods
    with<V>(name: string, value: V): PromiseVerifyChain<T>;
    msg(template: string): PromiseVerifyChain<T>;
    
    // Promise-specific methods (maintained as they provide unique functionality)
    resolves(): Promise<VerifyChain<T>>;
    rejects(): Promise<VerifyChain<Error>>;
    eventually(timeout?: number): Promise<VerifyChain<T>>;
    
    // Utility methods
    context(): Record<string, unknown>;
    throws(errorType?: Constructor<Error>): boolean;
    }
```

The design favors direct expressions in `verify()` over specialized chain methods:

```typescript
// Instead of specialized chain methods:
verify(email).matches(/^[^@]+@[^@]+$/);

// Prefer direct expressions with full tracing:
verify(/^[^@]+@[^@]+$/.test(email))
  .msg('Invalid email format')
  .with('email', email);

// Instead of array methods:
verify(users).includes(user);

// Prefer native array methods:
verify(users.includes(user))
  .msg('User not found')
  .with('users', users)
  .with('user', user);
```

## Runtime Type Inference

### Detection Mechanism

Testy performs runtime type detection to select the appropriate chain implementation:

```typescript
function verify(expression: any): VerifyChain<any> {
  // First handle lazy vs direct expressions
  const getValue = () => {
    // If expression is a function, call it to get the value
    if (typeof expression === 'function') {
      return expression();
    }
    // Otherwise, use the expression directly
    return expression;
  };

  // Only evaluate when verification is enabled
  if (!config.enabled) {
    return new NoOpChain<any>();
  }

  // Return type-specific chain based on runtime type
  const value = getValue();

  if (typeof value === 'string') {
    return new StringVerifyChainImpl<string>(getValue, config);
  }

  if (Array.isArray(value)) {
    return new ArrayVerifyChainImpl<any[]>(getValue, config);
  }

  if (value instanceof Promise) {
    return new PromiseVerifyChainImpl<Promise<any>, any>(getValue, config);
  }

  if (value !== null && typeof value === 'object') {
    return new ObjectVerifyChainImpl<object>(getValue, config);
  }

  return new VerifyChainImpl<any>(getValue, config);
}
```

### Implementation Details

1. **Type Detection Order**: More specific types are checked first (string, array) before general types (object)
2. **Promise Handling**: Promise detection uses `instanceof` to ensure proper async handling
3. **Function Values**: Functions are executed if passed directly to verify()
4. **Null Safety**: Explicit null check prevents treating null as an object
5. **Lazy Evaluation**: Value getter functions are passed to implementation classes, not the actual values

### Chain Implementation

Each type-specific chain implements both base methods and type-specific methods:

```typescript
class StringVerifyChainImpl<T extends string> extends VerifyChainImpl<T>
  implements StringVerifyChain<T> {

  matches(pattern: RegExp): StringVerifyChain<T> {
    if (!this._config.enabled) {
      return this;
    }

    const value = this._getValue();
    if (!pattern.test(value)) {
      throw new VerificationError({
        config: this._config,
        value: value,
        message: `Expected string to match pattern ${pattern}`
      });
    }
    return this;
  }

  // ... other string methods
}
```

## Lazy Evaluation and Type Safety

The type system is designed with consideration for lazy evaluation. Both patterns are supported:

```typescript
// Direct expression
verify(x > 5);

// Explicit function expression
verify(() => x > 5);
```

During transformation, the Babel plugin automatically converts all expressions to lazily evaluated functions:

```typescript
// Transformed to:
_testy_verify(() => {
  // Expression evaluation code
  // ...
  return { /* results */ };
}, metadata);
```

This ensures:

1. **Consistent Behavior**: Both direct and function expressions behave the same way
2. **Zero-Cost Disabling**: When verifications are disabled, none of the expressions execute
3. **Safety with Side Effects**: Expressions containing side effects won't run when disabled

From a type system perspective, this means:

1. The `verify()` function accepts both value expressions and function expressions
2. The `with()` method behaves the same way
3. The type checking system treats both forms equivalently

This approach allows developers to use whichever pattern they prefer based on readability or coding style, while ensuring consistent runtime behavior.

## Type Safety Considerations for Users

With the runtime type detection approach, TypeScript users should be aware:

1. **No Compile-Time Type Checking**: The `verify()` function accepts `any`, so TypeScript won't catch type mismatches at compile time
2. **Runtime Type Detection**: Methods are available based on the actual runtime value type
3. **Type Assertions for IDE Support**: You can use type assertions if you want IDE autocomplete:
   ```typescript
   const chain = verify(myString) as StringVerifyChain<string>;
   chain.matches(/pattern/); // IDE will show string-specific methods
   ```
4. **Extension Type Guards**: Custom extensions rely on runtime type guards to apply methods

## Future Considerations

### Potential Enhancements

1. **Type Inference**: Infer types of with() expressions for better checking
2. **Type Guards**: Custom type guard integration
3. **Extension Types**: Support for custom chain extensions
4. **Async Type Handling**: Better Promise type inference

### API Evolution

As the library evolves, the type system may be enhanced with:

1. **Generic Type Parameters**: Optional type parameters for verify()
2. **Custom Type Extensions**: Support for domain-specific types
3. **Conditional Types**: More advanced TypeScript features for better inference
4. **Type Predicates**: Enhanced type narrowing for complex use cases

## Related Documentation

- [Testy TypeScript Plugin](./testy-typescript-plugin.md)
- [Testy Architecture](./testy-architecture.md)
- [Developer Guide](./testy-developer-guide.md)
- [Extension System](./testy-extending.md)
