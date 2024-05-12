# Testy: Client API

## Core Factory Function

The `createVerify()` factory function is the primary way to create verification instances in Testy.

```typescript
function createVerify(config: VerifyConfig): typeof verify;

interface VerifyConfig {
  name: string;          // Name of this verification instance
  enabled: boolean;      // Whether verifications are enabled
  formatter?: Formatter; // Custom error formatter
  reporter?: Reporter;   // Custom error reporter
}
```

### Basic Usage

```typescript
// Create a named verification instance
const assert = createVerify({ 
  name: 'assert', 
  enabled: true 
});

// Use the instance
assert(user.age >= 18)
  .msg('User must be at least 18 years old')
  .with('age', user.age);
```

### Auto-Creation Feature

> Note: Future Enhancement
> 
> Testy will automatically create an implicit `assert()` function if one has not been 
> explicitly created by the first call to any verification function. This ensures 
> there's always a default verification instance available.

### Configuration Options

- **name**: Identifier for this verification instance
- **enabled**: Whether verifications are active
- **formatter** (optional): Custom error message formatter
- **reporter** (optional): Custom error reporting handler

## Verification Chain API

The verification chain provides a fluent interface for building verifications. Each verification instance returns a chain that supports the following methods:

### Chain Methods

```typescript
interface VerifyChain {
  // Set custom error message template
  msg(template: string): VerifyChain;
  
  // Define context variables
  with(name: string, value: any): VerifyChain;
  
  // Specify expected error type
  throws(errorType: any): VerifyChain;
}
```

### Chain Grammar

Verification chains must follow this grammar:

```
verify_chain = verify(<expression>) -> msg(<template>)? -> with(<name>, <value>)* -> throws(<type>)?
```

Where:
- `verify(<expression>)` is required and must come first
- `msg(<template>)` is optional but must come immediately after verify if used
- `with(<name>, <value>)` can be used multiple times after msg
- `throws(<type>)` is optional and must come last if used

### Method Details

#### verify(expression)
Entry point that accepts the verification expression:
```typescript
assert(user.age >= minAge);
```

#### msg(template)
Sets a custom error message template with variable interpolation:
```typescript
assert(user.age >= minAge)
  .msg('User age #{age} must be at least #{required}');
```

Template variables:
- Use `#{variableName}` syntax for interpolation
- Variables must be defined with `with()` calls
- Undefined variables show as `<variableName>`

#### with(name, value)
Defines context variables accessible in templates and expressions:
```typescript
assert(user.age >= minAge)
  .msg('User age #{age} must be at least #{required}')
  .with('age', user.profile.age)
  .with('required', config.minAge);
```

#### throws(errorType)
Specifies an expected error type (primarily for testing):
```typescript
assert(divideByZero)
  .throws(DivisionError);
```

### Chain Examples

1. **Basic Verification**
   ```typescript
   assert(x > 5);
   ```

2. **Custom Message**
   ```typescript
   assert(x > 5)
     .msg('Value must be greater than 5');
   ```

3. **With Context Variables**
   ```typescript
   assert(value >= minimum)
     .msg('Value #{actual} must be at least #{min}')
     .with('actual', value)
     .with('min', minimum);
   ```

4. **Testing for Errors**
   ```typescript
   assert(validateEmail('invalid'))
     .msg('Should throw for invalid email')
     .throws(ValidationError);
   ```

5. **Complex Example**
   ```typescript
   assert(user.profile.age >= config.minAge)
     .msg('User #{name} (age #{age}) must be at least #{required} years old')
     .with('name', user.profile.name)
     .with('age', user.profile.age)
     .with('required', config.minAge);
   ```

### Error Messages

When a verification fails, the error message includes:
- User-provided template with interpolated values
- Expression that failed
- Evaluation steps that led to failure
- Context values at time of failure

Example error:
```
FAILED: User age must be at least 18
at /src/user/validate.ts:42:8
Expression: user.age >= minAge
Steps:
1. user.age → 16
2. minAge → 18
3. 16 >= 18 → false
Context:
- age: 16
- minAge: 18
```

## See Also

- [Runtime Verification](./testy-runtime-verification.md)
- [Verify Expression Schema](./testy-verify-expr-schema.md)
