# validation: Client API

## Core Factory Function

The `createTesty()` factory function is the primary way to create testy instances in Testy.

```typescript
import { createTesty } from '@cmdr-dev/testy';   // also exported by @cmdr-dev/testy-core

function createTesty(config?: Partial<TestyConfig>): TestyFunction;

interface TestyFunction {
  (expression: any): TestyDSL;
  config: TestyConfig;
}

interface TestyConfig {
  name: string;          // Name of this testy instance (defaults to "default" if empty)
  enabled: boolean;      // Whether validations are enabled (read live, see below)
  formatter?: Formatter; // Custom error formatter used on failure
  reporter?: Reporter;   // Custom error reporter called on failure
}

interface Formatter { format(error: ValidationError): string; }
interface Reporter  { report(formattedMessage: string, error: ValidationError): void; }
```

`createTesty()` registers the instance name with the configuration system (`registerInstance`). The `@cmdr-dev/testy` package also provides ready-made `assert` and `testy` instances.

`config.enabled` is read live on every check, never copied: it is `config.enabled ?? getInstanceConfig(name).enabled ?? true`, so without an explicit value the unified configuration decides per instance name, and environment changes made after import (`setTestyEnvironment()`, `initTesty()`, `TESTY_ENV`) take effect. The Babel plugin passes the calling instance to the runtime (`instance: <callee>` in the generated `TestyScript`) when the callee is bound in scope, so `__testy_validate` can apply its `enabled` flag, mode, `formatter` and `reporter` (see [Runtime Validation](./testy-target-validation.md)).

For the Babel plugin to transform calls, the instance must be recognizable at build time from the imports and declarations of the same file: a variable assigned the result of `createTesty(...)` imported (`import` or `require`) from `@cmdr-dev/testy` or `@cmdr-dev/testy-core` (or a subpath of either), `assert`/`testy` imported from one of those packages, or a name imported from a module matching the `babel.directImports` / `babel.clientFactories` patterns exactly (no substring matching) (see [Configuration Guide](./testy-developer-config.md#babel-plugin-configuration)). Only plain identifier callees are recognized (`assert(...)`, not `lib.assert(...)`).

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

// Use the instance - with context arrow function (ctx holds the with() values)
assert(ctx => ctx.user.age >= 18)
  .msg('User must be at least 18 years old')
  .with('user', user)
  .with('age', ctx => ctx.user.age);
```

### Auto-Creation Feature

> Note: Future Enhancement
> 
> Testy will automatically create an implicit `assert()` testy function if one has not been 
> explicitly created by the first call. This ensures there's always a default testy assert() instance available.

### Configuration Options

- **name**: Identifier for this testy instance; also the name whose `mode` is looked up with `getInstanceConfig(name)` at runtime
- **enabled**: Whether validations are active (optional; defaults to the instance configuration, then `true`). An instance whose configured mode is `disabled` or `erased` is skipped even with `enabled: true`
- **formatter** (optional): Custom error message formatter; used instead of the `format.formatter` setting when a failure is reported
- **reporter** (optional): Custom error reporting handler; when set, a failure is formatted and passed to `reporter.report(formattedMessage, error)` and `__testy_validate` returns `false` instead of throwing (unless the reporter throws)

## Testy DSL

The testy DSL provides a fluent interface for building validations. Each testy DSL builder method returns the DSL itself, supporting method chaining. The Babel plugin replaces the whole chain with a single `__testy_validate(...)` call (the whole statement when the chain is a statement of its own; otherwise only the chain, whose value is then the boolean returned by `__testy_validate`). A malformed chain fails the build with a `[testy] ...` error and a code frame.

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
- `testy(<expression> | ctx => <expression>)` is required, must come first and takes exactly one argument
  - Can be a regular expression or a context arrow function with a single parameter named 'ctx'
- `msg(<template>)` is optional but must come immediately after testy if used; the template must be a string literal
- `with(<name>, <value> | ctx => <value>)` can be used multiple times after msg
  - Value can be a regular expression or a context arrow function with a single parameter named 'ctx'
- `throws(<type>)` is optional and must come last if used

> Note: the order above is the documented contract; the current parser collects `msg`/`with`/`throws` from the chain without enforcing their order. Arrow functions with a block body are not supported.

### Method Details

#### testy(expression | ctx => expression)
Entry point that accepts the testy expression in one of two forms:

1. Regular expression (when no context is needed):
```typescript
assert(user.age >= minAge);
```

2. Context arrow function (when context is needed):
```typescript
assert(ctx => ctx.user.age >= ctx.minAge)
  .with('user', user)
  .with('minAge', minAge);
```

The context arrow function must:
- Have a single parameter named 'ctx'
- Use the ctx parameter to access context values
- Return a boolean expression

At runtime, `ctx` is the validation context: the values defined by `with()` (evaluated in declaration order, so a later `with()` can use an earlier one) plus any context object passed to `__testy_validate`. The generated call passes no outer context, so in transformed code `ctx.<name>` resolves only names defined via `with()` (an undefined name is `undefined`, and reading a property of it fails evaluation, see [Error Messages](#error-messages)). `ctx` itself is an ordinary value, so `ctx[key]`, `ok && ctx` or method calls on context values (`ctx.allowed.has(role)`, with `this` bound) work as in plain JavaScript. Bare identifiers inside a context arrow are read from the lexical scope, not from `ctx`.

#### msg(template)
Sets a custom error message template with variable interpolation:
```typescript
assert(user.age >= minAge)
  .msg('User age #{age} must be at least #{required}');
```

Template variables:
- Use `#{variableName}` syntax for interpolation; the name must be a plain identifier (e.g. `#{age}`, not `#{user.age}`), otherwise a `DslSyntaxError` is raised during transformation
- Variables must be defined with `with()` calls; the transformation reports a `ContextError` ("Message template variable not found") otherwise
- At runtime, a placeholder whose variable is not in the context is left as-is (`#{variableName}`)

#### with(name, value | ctx => value)
Defines context variables accessible in templates and expressions in one of two forms:

1. Regular value (when no context is needed):
```typescript
assert(user.age >= minAge)
  .msg('User age #{age} must be at least #{required}')
  .with('age', user.profile.age)
  .with('required', config.minAge);
```

2. Context arrow function (when context is needed; it sees the `with()` values declared before it):
```typescript
assert(ctx => ctx.user.age >= ctx.minAge)
  .msg('User age #{age} must be at least #{required}')
  .with('user', user)
  .with('minAge', minAge)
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

> **Planned / not yet implemented**: `throws()` is parsed and carried into the generated `TestyScript` (`throws.errorType`), but `__testy_validate` does not check it yet.

### TestyDSL Examples

1. **Basic Validation (Regular Expression)**
   ```typescript
   assert(x > 5);
   ```

2. **Basic Validation (Context Arrow Function)**
   ```typescript
   assert(ctx => ctx.x > 5)
     .with('x', x);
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
     .with('value', value)
     .with('minimum', minimum)
     .with('actual', ctx => ctx.value)
     .with('min', ctx => ctx.minimum);
   ```

6. **Mixed Context Approach**
   ```typescript
   assert(ctx => ctx.user.age >= 18)
     .msg('User #{name} (age #{age}) must be at least #{required} years old')
     .with('user', user)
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
     .with('user', user)
     .with('config', config)
     .with('name', ctx => ctx.user.profile.name)
     .with('age', ctx => ctx.user.profile.age)
     .with('required', ctx => ctx.config.minAge);
   ```

### Error Messages

When a validation fails in the default `fail-fast` mode (and the instance has no `reporter`), `__testy_validate` throws a `ValidationError` without printing anything:
- `message`: the `msg()` template with interpolated `with()` values (or `"Test validation failed"` without `msg()`)
- `failedTarget`: the `TestyScript` that failed (expression code, nodes, with clauses)
- `context`: the evaluated `with()` values
- `results`: per-node evaluation results (node ID -> value)

The runtime formatters turn this into a readable report. `DefaultFormatter.format(error)` (plain text) produces output like:
```
FAILED: User age 16 must be at least 18
at <source location>

testy(user.age >= minAge):
1. user.age >= minAge → false ✗
2. user.age → 16
3. user → {age: 16}
4. minAge → 18

with("age", user.age):
1. user.age → 16
2. user → {age: 16}

with("required", minAge):
1. minAge → 18
```

`GraphFormatter.format(error)` renders the same information as a (colored) tree. See [Graph Formatter](./testy-graph-formatter.md). In `fail-fast` mode you call a formatter yourself (e.g. in a `catch` block). When a failure is reported instead (an instance `reporter`, or mode `report-fast`), the runtime picks the formatter automatically: the instance `formatter`, else `GraphFormatter` if the runtime setting `format.formatter` is `'graph'`, else `DefaultFormatter`.

Operands skipped by short-circuit evaluation (`&&`, `||`, `??`, `?:`) are not evaluated, are absent from `results`, and are shown as `(not evaluated)` by both formatters.

If evaluating a node throws (e.g. reading a property of `undefined`, in the main expression or in a `with()` value), `__testy_validate` throws a `NodeEvaluationError` ("Failed to evaluate node <id>", the original error as `cause`; exported by `@cmdr-dev/testy-core`) instead of a `ValidationError`, whatever the mode or reporter.

## See Also

- [Runtime Validation](./testy-target-validation.md)
- [Testy Target Schema](./testy-target-schema.md)
