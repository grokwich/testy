# Testy: Chain Grammar and Formal Structure

## Overview

This document defines the formal grammar for Testy verification chains, explains the constraints, and provides examples of valid and invalid chain structures.

## Formal Grammar Definition

### Chain Grammar

The Testy verification chain follows this formal grammar:

```
verify_chain = verify() -> msg()? -> with()* -> (type_method | satisfies())*
```

Where:
- `verify()` - Must be the first call, takes any expression
- `msg()` - Optional, must immediately follow verify if present
- `with()` - Zero or more, used to define named values
- `type_method` - Type-specific methods like matches(), includes(), etc.
- `satisfies()` - General validation method

### Constraints

The verification chain must adhere to the following constraints:

1. **Single verify()**: Each chain must have exactly one verify() call at the start
2. **Optional msg()**: At most one msg() call, must come immediately after verify()
3. **Multiple with()**: Zero or more with() calls after msg() (or verify() if no msg())
4. **Validation methods**: Type-specific methods and satisfies() come at the end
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
  .satisfies(isValid => isValid)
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
- Must come before any type-specific methods or satisfies()
- Supports template variable reference with #{name} in msg()

### Type-Specific Methods

Methods available based on runtime type:
```typescript
// String methods
matches(pattern: RegExp): StringVerifyChain<T>
startsWith(prefix: string): StringVerifyChain<T>
endsWith(suffix: string): StringVerifyChain<T>
includes(substring: string): StringVerifyChain<T>

// Array methods
includes(item: any): ArrayVerifyChain<T>
length(len: number): ArrayVerifyChain<T>
every(predicate: (item: any) => boolean): ArrayVerifyChain<T>
```

- Available based on runtime type detection
- Must come after all with() calls
- Multiple type-specific methods can be chained

### satisfies()

Generic validation method for custom conditions:
```typescript
satisfies<R>(predicate: (value: T) => R | ValidationResult): VerifyChain<T>
```

- Used for custom validation logic
- Must come after all with() calls
- Can be used with any type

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
       verify() -> msg()? -> with()* -> (type_method | satisfies())*
       
- verify() must be the first call
- msg() must immediately follow verify() if present
- with() calls must come after msg() and before type methods
- Type-specific methods must come after with() calls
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
