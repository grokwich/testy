# validation: Client API

## Core Factory Function

The `createTesty()` factory function is the primary way to create testy instances in Testy.

```typescript
function createTesty(config: TestyConfig): typeof testy;

interface TestyConfig {
  name: string;          // Name of this testy instance
  enabled: boolean;      // Whether validations are enabled
  formatter?: Formatter; // Custom error formatter
  reporter?: Reporter;   // Custom error reporter
}
```

### Basic Usage

```typescript
// Create a named testy instance
const assert = createTesty({ 
  name: 'assert', 
  enabled: true 
});

// Use the instance - regular expression (no context needed)
assert(user.age >= 18)
  .msg('User must be at least 18 years old')
  .with('age', user.age);

// Use the instance - with context arrow function
assert(ctx => ctx.user.age >= 18)
  .msg('User must be at least 18 years old')
  .with('age', ctx => ctx.user.age);
```

### Auto-Creation Feature

> Note: Future Enhancement
> 
> Testy will automatically create an implicit `assert()` testy function if one has not been 
> explicitly created by the first call. This ensures there's always a default testy assert() instance available.

### Configuration Options

- **name**: Identifier for this testy instance
- **enabled**: Whether validations are active
- **formatter** (optional): Custom error message formatter
- **reporter** (optional): Custom error reporting handler

## Testy DSL

The testy DSL provides a fluent interface for building validations. Each testy DSL builder method results it self, supporting method chaining:

### TestyDSL Methods

```typescript
interface TestyDSL {
  // Set custom error message template
  msg(template: string): TestyDSL;
  
  // Define context variables - can use regular values or context arrow functions
  with(name: string, value: any | ((ctx: any) => any)): TestyDSL;
  
  // Specify expected error type
  throws(errorType: any): TestyDSL;
}
```

### TestyDSL Grammar

Testy method chains must follow this grammar:

```
testy_dsl = testy(<expression> | ctx => <expression>) -> msg(<template>)? -> with(<name>, <value> | ctx => <value>)* -> throws(<type>)?
```

Where:
- `testy(<expression> | ctx => <expression>)` is required and must come first
  - Can be a regular expression or a context arrow function with a single parameter named 'ctx'
- `msg(<template>)` is optional but must come immediately after testy if used
- `with(<name>, <value> | ctx => <value>)` can be used multiple times after msg
  - Value can be a regular expression or a context arrow function with a single parameter named 'ctx'
- `throws(<type>)` is optional and must come last if used

### Method Details

#### testy(expression | ctx => expression)
Entry point that accepts the testy expression in one of two forms:

1. Regular expression (when no context is needed):
```typescript
assert(user.age >= minAge);
```

2. Context arrow function (when context is needed):
```typescript
assert(ctx => ctx.user.age >= ctx.minAge);
```

The context arrow function must:
- Have a single parameter named 'ctx'
- Use the ctx parameter to access context values
- Return a boolean expression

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

#### with(name, value | ctx => value)
Defines context variables accessible in templates and expressions in one of two forms:

1. Regular value (when no context is needed):
```typescript
assert(user.age >= minAge)
  .msg('User age #{age} must be at least #{required}')
  .with('age', user.profile.age)
  .with('required', config.minAge);
```

2. Context arrow function (when context is needed):
```typescript
assert(ctx => ctx.user.age >= ctx.minAge)
  .msg('User age #{age} must be at least #{required}')
  .with('age', ctx => ctx.user.age)
  .with('required', ctx => ctx.minAge);
```

The context arrow function must:
- Have a single parameter named 'ctx'
- Use the ctx parameter to access context values
- Return the value to be used in the template

#### throws(errorType)
Specifies an expected error type (primarily for testing):
```typescript
assert(divideByZero)
  .throws(DivisionError);
```

### TestyDSL Examples

1. **Basic Validation (Regular Expression)**
   ```typescript
   assert(x > 5);
   ```

2. **Basic Validation (Context Arrow Function)**
   ```typescript
   assert(ctx => ctx.x > 5);
   ```

3. **Custom Message**
   ```typescript
   assert(x > 5)
     .msg('Value must be greater than 5');
   ```

4. **With Context Variables (Regular Values)**
   ```typescript
   assert(value >= minimum)
     .msg('Value #{actual} must be at least #{min}')
     .with('actual', value)
     .with('min', minimum);
   ```

5. **With Context Variables (Context Arrow Functions)**
   ```typescript
   assert(ctx => ctx.value >= ctx.minimum)
     .msg('Value #{actual} must be at least #{min}')
     .with('actual', ctx => ctx.value)
     .with('min', ctx => ctx.minimum);
   ```

6. **Mixed Context Approach**
   ```typescript
   assert(ctx => ctx.user.age >= 18)
     .msg('User #{name} (age #{age}) must be at least #{required} years old')
     .with('name', ctx => ctx.user.name)
     .with('age', ctx => ctx.user.age)
     .with('required', 18);  // Regular value
   ```

7. **Testing for Errors**
   ```typescript
   assert(validateEmail('invalid'))
     .msg('Should throw for invalid email')
     .throws(ValidationError);
   ```

8. **Complex Example with Regular Values**
   ```typescript
   assert(user.profile.age >= config.minAge)
     .msg('User #{name} (age #{age}) must be at least #{required} years old')
     .with('name', user.profile.name)
     .with('age', user.profile.age)
     .with('required', config.minAge);
   ```

9. **Complex Example with Context Arrow Functions**
   ```typescript
   assert(ctx => ctx.user.profile.age >= ctx.config.minAge)
     .msg('User #{name} (age #{age}) must be at least #{required} years old')
     .with('name', ctx => ctx.user.profile.name)
     .with('age', ctx => ctx.user.profile.age)
     .with('required', ctx => ctx.config.minAge);
   ```

### Error Messages

When a validation fails, the error message includes:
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

- [Runtime Validation](./testy-target-validation.md)
- [Testy Target Schema](./testy-target-schema.md)
