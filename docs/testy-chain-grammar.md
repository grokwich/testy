# Testy: Chain Grammar and Formal Structure

## Overview

This document defines the formal grammar for Testy verification chains, explains the constraints, and provides examples of valid and invalid chain structures.

## Formal Grammar Definition

### Chain Grammar

The Testy verification chain follows this formal grammar:

```
verify_chain = verify() -> msg()? -> with()* -> type_method*
utility_methods = context() | throws()  // Available at any point
```

Where:
- `verify()` - Must be the first call, takes any expression
- `msg()` - Optional, must immediately follow verify if present
- `with()` - Zero or more, used to define named values
- `type_method` - Type-specific methods defined by each VerifyChain subtype
- `utility_methods` - Helper methods available at any point in the chain:
  - `context()` - Get current verification context
  - `throws()` - Test for expected errors

### Constraints

The verification chain must adhere to the following constraints:

1. **Single verify()**: Each chain must have exactly one verify() call at the start
2. **Optional msg()**: At most one msg() call, must come immediately after verify()
3. **Multiple with()**: Zero or more with() calls after msg() (or verify() if no msg())
4. **Type-specific methods**: Come after with() calls
5. **No interleaving**: Methods must appear in the specified order

These constraints ensure consistent structure for error reporting, transformation, and IDE support.

## Valid Chain Examples

```typescript
// Minimal chain
verify(value > 0)

// With message
verify(value > 0)
  .msg('Value must be positive')

// With named values
verify(userAge >= minAge)
  .with('userAge', user.age)
  .with('minAge', 18)

// With type-specific methods
verify(email)
  .with('email', user.email)
  .matches(/^[^@]+@[^@]+$/)

// Full chain with all components
verify(userAge >= minAge)
  .msg('Age verification failed')
  .with('userAge', user.profile.age)
  .with('minAge', config.minAge)
```

## Invalid Chain Examples

```typescript
// ❌ INVALID: msg() after with()
verify(value > 0)
  .with('value', computeValue())
  .msg('Invalid')  // Error: msg() must come before with()

// ❌ INVALID: with() after type methods
verify(text)
  .matches(/pattern/)
  .with('text', userInput)  // Error: with() must come before type methods

// ❌ INVALID: multiple msg() calls
verify(value > 0)
  .msg('First message')
  .msg('Second message')  // Error: Only one msg() allowed

// ❌ INVALID: missing verify()
with('value', 5)
  .msg('Missing verify')  // Error: Must start with verify()
```

## Chain Method Descriptions

### verify()

The starting point of any chain:
```typescript
verify(expression: any): VerifyChain<any>
```

- Takes any expression to verify
- Must be the first call in the chain
- Automatically converted to lazy evaluation during transformation

### msg()

Sets a custom error message:
```typescript
msg(template: string): VerifyChain<T>
```

- Optional, can be omitted
- Must immediately follow verify() if present
- Supports template strings with both closure variables and with() variables

### with()

Defines named values for decomposed expressions:
```typescript
with(name: string, expression: any): VerifyChain<T>
```

- Zero or more calls allowed
- Must come after msg() (or directly after verify() if no msg())
- Must come before any type-specific methods
- Supports template variable reference with #{name} in msg()

### Type-Specific Chains

While Testy maintains type-specific chain interfaces for type safety and future extensibility, the recommended approach is to use direct expressions in `verify()`. This provides better tracing and error reporting:

```typescript
// Instead of type-specific methods:
verify(email).matches(/^[^@]+@[^@]+$/);

// Prefer direct expressions:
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

The expression transformation system provides detailed tracing of all operations, making direct expressions more powerful than specialized chain methods.

### context()

Get the current verification context:
```typescript
context(): Record<string, unknown>
```

- Returns all named values defined by with() calls
- Useful for debugging or custom error handling
- Available at any point in the chain

### throws()

Test for expected verification errors:
```typescript
throws(errorType?: Constructor<Error>): boolean
```

- Returns true if verification throws an error
- Optionally checks for specific error type
- Useful for testing error conditions
- Example:
  ```typescript
  // Test that validation fails
  verify(() => validateEmail("invalid"))
    .throws()  // Returns true if verification throws
    .msg('Expected email validation to fail');

  // Test for specific error type
  verify(() => riskyOperation())
    .throws(ValidationError)  // Checks error is instance of ValidationError
    .msg('Expected ValidationError');
  ```

## Grammar Implementation

The chain grammar is enforced at multiple levels:

1. **Babel Transformation**: Validates chain structure during transformation
2. **Runtime Library**: Enforces correct method order
3. **TypeScript Plugin**: Provides IDE validation and diagnostics
4. **Documentation**: Clear examples of valid and invalid patterns

## Chain Error Reporting

When chain grammar is violated, clear error messages are provided:

```
Error: Invalid verification chain structure:
       verify() -> msg()? -> with()* -> type_method*
       utility_methods = context() | throws()  // Available at any point
       
- verify() must be the first call
- msg() must immediately follow verify() if present
- with() calls must come after msg() and before type methods
- Type-specific methods must come after with() calls
- Utility methods (context, throws) can be called at any point
```

Example error messages with context, evaluation steps, and advanced features:

```
FAILED: User age validation failed
Location: src/user/validation.ts:42:10

verify(user.age >= minAge):
1. user.age → 15
2. minAge → 18
3. 15 >= 18 → false ✗

Context (from with() calls):
- user: { id: 1, name: "John", age: 15 }
- minAge: 18

Evaluation Steps:
1. user.age → 15
2. minAge → 18
3. 15 >= 18 → false

Advanced Features:
- Retry: Attempt 2 of 3 (500ms delay)
- Timeout: 5000ms remaining
- Skip: false (enabled)
- Debug: enabled (showing detailed steps)

Test for expected errors:
verify(() => validateAge(15))
  .throws(ValidationError)  // Expects ValidationError but got TypeError
  .msg('Expected age validation to fail')
  .retry({ attempts: 3, delay: 500 })
  .timeout(5000)
  .debug()
```

Example with inspection and debugging:
```
verify(asyncOperation())
  .timeout(1000)
  .retry({ attempts: 3, delay: 100 })
  .inspect()  // Shows current verification state
  .debug()    // Enables detailed logging

Debug Output:
- Attempt 1: Failed (100ms) - Network timeout
- Attempt 2: Failed (150ms) - Server error
- Attempt 3: Success (80ms)
- Total time: 330ms
- Final result: true
```

## Templates and Named Values

The `with()` method provides named values that can be referenced in templates:

```typescript
verify(user.age >= minAge)
  .with("userAge", user.profile.age)
  .with("minAge", CONFIG.MIN_USER_AGE)
  .msg("User #{userAge} is under required age of #{minAge}")
```

Template syntax:
- `${var}` - JavaScript template literals (closure variables)
- `#{var}` - Values from the verification context (from with() calls)

## Related Documentation

- [Testy Developer Guide](./testy-developer-guide.md)
- [Testy Type System](./testy-type-system.md)
- [Testy TypeScript Plugin](./testy-typescript-plugin.md)
- [Babel Transformation](./testy-babel-transformation.md)
