# GraphFormatter Specification

`GraphFormatter` (`packages/runtime/src/layer6/graph-formatter.ts`, exported from `@cmdr-dev/testy-runtime`) implements the `Formatter` interface (`format(error: ValidationError): string`) and renders a failed validation as a tree of sub-expression values. It builds the tree from the TestyScript nodes in `error.failedTarget.testy.nodes` and the node values in `error.results`. Shared helpers live in `format-utils.ts` and `stack-trace-utils.ts`.

The formatter can be called explicitly, e.g. `GraphFormatter.format(validationError)`. `__testy_validate` also uses it automatically when it reports a failure (instance `reporter`, or mode `report-fast`) and the runtime setting `format.formatter` is `'graph'`, unless the instance has its own `formatter`. In the default `fail-fast` mode the error is thrown unformatted. For a simpler, uncolored numbered-steps report see `DefaultFormatter` (`default-formatter.ts`).

## Format Structure
```
FAILED: <message_template_resolved>
at <file_path>:<line>:<column>

testy(<expression_without_arrow>)  ❌
    └─ <child_expression> = <value> [❌]
           └─ <grandchild_expression> = <value> [❌]
    └─ <skipped_expression> (not evaluated)


with("<name>", expression):
 └─ <name> = <value>

DUMP:
<expanded_values>
```

- The first line is `FAILED: ` followed by the `.msg()` template with every `#{var}` replaced by its `with()` value (placeholders without a value stay as `#{var}`). Without `.msg()`, the error message (`Test validation failed`) is used.
- The second line is the call location, `at <file>:<line>:<column>`, taken from the error's stack trace, captured when `__testy_validate` created the `ValidationError` (the frame after `__testy_validate`, else the first non-internal frame). If no frame can be found it falls back to `at <unknown-file>:<line>:<column>` from `failedTarget.testy.loc`.
- The function name is always printed as `testy`, whatever the name of the instance (`assert`, a custom `createTesty()` instance, ...). For context arrows, the expression is shown without the `ctx =>` prefix, and the `ctx` node itself (an object-valued node whose expression is `ctx`) is not rendered: its children move up one level, and the context values appear in the `with(...)` section instead.
- `❌` is appended to the expression line when the root result is falsy.
- The root expression is not repeated in the tree: the tree starts with the root's children. A root without sub-expressions (e.g. `testy(ok)`) gets a single line `    └─ result = <value>`.
- An operand skipped by short-circuit evaluation (the right side of a decided `&&`, `||`, `??`, or the untaken branch of `?:`) has no entry in `error.results`. It is shown once as `└─ <expr> (not evaluated)` (the label in gray), without a value, without `❌` and without children.
- A `with(...)` section is printed for every entry in `error.context`. The second argument shows `expression` (or `<Constructor>()` for class instances, e.g. `Array()`), not the with expression's source code, and only the resulting value is shown, not a sub-tree.
- The `DUMP:` section is only printed when a value was too large to show in full on its line.

## Complete Examples

The examples below are actual output (colors stripped; file paths in the `at` line are illustrative).

### Example 1: Simple Comparison
```javascript
const age = 16;
testy(age >= 18).msg("Must be at least 18 years old");
```
**Output:**
```
FAILED: Must be at least 18 years old
at /src/validation/userValidation.js:42:8

testy(age >= 18)  ❌
    └─ age = 16
    └─ 18 = 18
```

### Example 2: Boolean Logic and Nested Members
```javascript
const user = { age: 20, status: "pending", verified: false };
testy(user.age >= 18 && user.status === "active" && user.verified)
    .msg("User must be adult, active, and verified");
```
**Output:**
```
FAILED: User must be adult, active, and verified
at /src/validation/checkUserAccess.js:15:4

testy(user.age >= 18 && user.status === "active" && user.verified)  ❌
    └─ user.age >= 18 && user.status === "active" = false ❌
           └─ user.age >= 18 = true
                  └─ user.age = 20
                         └─ user = {age: 20, status: "pending", verified: false}
                  └─ 18 = 18
           └─ user.status === "active" = false ❌
                  └─ user.status = "pending"
                         └─ user = {age: 20, status: "pending", verified: false}
                  └─ "active" = "active"
    └─ user.verified (not evaluated)
```

The left operand of the outer `&&` is already `false`, so `user.verified` is never evaluated (short-circuit evaluation, as in JavaScript).

### Example 3: Context Arrow with Message Template
```javascript
const user = { name: "Charlie", age: 17 };
const config = { minAge: 18 };

testy(ctx => ctx.userAge >= ctx.minAge)
    .msg("User #{userName} (age #{userAge}) must be at least #{minAge}")
    .with("userName", user.name)
    .with("userAge", user.age)
    .with("minAge", config.minAge);
```
**Output:**
```
FAILED: User Charlie (age 17) must be at least 18
at /src/validation/checkUserAccess.js:21:4

testy(ctx.userAge >= ctx.minAge)  ❌
    └─ ctx.userAge = 17
    └─ ctx.minAge = 18


with("userName", expression):
 └─ userName = "Charlie"

with("userAge", expression):
 └─ userAge = 17

with("minAge", expression):
 └─ minAge = 18
```

### Example 4: Method Call and DUMP Section
```javascript
const largeUser = {
  id: "123", name: "Eve", age: 16,
  permissions: ["read", "write", "delete_own", "create_draft"],
  metadata: { lastLogin: "2024-01-15T10:30:00Z", department: "Engineering",
              settings: { theme: "dark", notifications: true } },
  preferences: { language: "en", timezone: "UTC", dateFormat: "ISO" }
};
testy(largeUser.permissions.includes("admin"))
    .msg("User must have admin permission")
    .with("user", largeUser);
```
**Output:**
```
FAILED: User must have admin permission
at /src/auth/permissions.js:28:12

testy(largeUser.permissions.includes("admin"))  ❌
    └─ largeUser.permissions = ["read", "write", "delete_own", "create_draft"]
           └─ largeUser = {id: "123", name: "Eve", age: 16, ...}
    └─ "admin" = "admin"


with("user", expression):
 └─ user = {id: "123", name: "Eve", age: 16, ...}

DUMP:
largeUser = {
  id: "123",
  name: "Eve",
  age: 16,
  permissions: ["read","write","delete_own","create_draft"],
  metadata: {"lastLogin":"2024-01-15T10:30:00Z","department":"Engineering","settings":{"theme":"dark","notifications":true}},
  preferences: {"language":"en","timezone":"UTC","dateFormat":"ISO"},
}
user = {
  id: "123",
  name: "Eve",
  age: 16,
  permissions: ["read","write","delete_own","create_draft"],
  metadata: {"lastLogin":"2024-01-15T10:30:00Z","department":"Engineering","settings":{"theme":"dark","notifications":true}},
  preferences: {"language":"en","timezone":"UTC","dateFormat":"ISO"},
}
```

The method reference `largeUser.permissions.includes` is a function value, so it is not shown; its children are moved up one level.

## Planned Output (not yet implemented)

The following examples describe the target design for `.throws()` support. `throws()` is parsed by the Babel plugin, but neither `__testy_validate` nor the formatter handles expected exceptions yet, so this output is not produced today.

### Planned Example A: Expected Exception Not Thrown
```javascript
testy(parseInvalidJson(malformedData))
    .msg("Should throw SyntaxError for malformed JSON")
    .throws(SyntaxError)
```
**Output:**
```
FAILED: Should throw SyntaxError for malformed JSON
at /src/parsers/jsonParser.test.ts:67:12

testy(parseInvalidJson(malformedData))
 │
 └─ parseInvalidJson(malformedData) = {error: "Invalid format"} ❌
     └─ malformedData = '{"name": "test", "value":}'

Expected: SyntaxError to be thrown
Actual: No exception thrown, returned value instead
```

### Planned Example B: Wrong Exception Type Thrown
```javascript
testy(validateUser(invalidUser))
    .msg("Should throw ValidationError for invalid user")
    .throws(ValidationError)
```
**Output:**
```
FAILED: Should throw ValidationError for invalid user  
at /src/user/userValidator.test.ts:34:8

testy(validateUser(invalidUser))
 │
 └─ validateUser(invalidUser) = TypeError ❌
     └─ invalidUser = {name: null, email: "invalid"}

Expected: ValidationError to be thrown
Actual: TypeError thrown instead

DUMP:
TypeError: Cannot read property 'length' of null
  at validateUser (/src/user/userValidator.ts:15:23)
  at /src/user/userValidator.test.ts:34:16
  at /src/framework/testy.ts:127:8
```

### Planned Example C: Exception with Complex Stack Trace
```javascript
testy(processNestedData(complexInput))
    .msg("Processing should handle nested data")
    .throws(ProcessingError)
```
**Output:**
```
FAILED: Processing should handle nested data
at /src/data/processor.test.ts:89:4

testy(processNestedData(complexInput))
 │
 └─ processNestedData(complexInput) = CustomError ❌
     └─ complexInput = {nested: {deep: {data: [...]}}}

Expected: ProcessingError to be thrown
Actual: CustomError thrown instead

DUMP:
complexInput = {
  nested: {
    deep: {
      data: [
        {id: 1, value: "test"},
        {id: 2, value: "sample"},
        {id: 3, value: null}
      ],
      metadata: {
        version: "1.2.3",
        created: "2024-01-15T10:30:00Z"
      }
    }
  },
  config: {
    strict: true,
    validateNulls: false
  }
}

CustomError: Null value encountered in strict mode
  at validateUser (/src/data/validator.ts:45:11)
  at processItem (/src/data/processor.ts:78:9)
  at Array.forEach (/src/data/processor.ts:82:15)
  at processNestedData (/src/data/processor.ts:95:21)
  at /src/data/processor.test.ts:89:12
  at /src/framework/testy.ts:127:8
```

## Design Rules

Rules marked *(planned)* are part of the target design but are not implemented yet.

### Tree Structure
- Use `└─` for every branch (gray). *(planned: `├─` for intermediate branches and `│` continuation lines)*
- The root's children are indented 4 spaces; every further level adds 7 spaces
- Nodes whose value is a function (e.g. the `obj.method` callee of a method call) are skipped and their children are moved up one level
- Nodes that were not evaluated (short-circuited operands) are shown as `└─ <expr> (not evaluated)`, without children
- *(planned)* Maximum tree depth: 8 levels (prevent excessive nesting)

### Value Display Rules
- **Show computed expressions**: Every evaluated sub-expression node is shown with its value (`expr = value`); skipped operands are shown as `(not evaluated)`
- **Failure marks**: `❌` follows every tree value that is falsy (`false`, `null`, `undefined`, `0`, `""`); `with()` values are never marked
- **Consistent decomposition**: Member expressions show their parent objects as children
- **Truncate in tree**: Use `{...}`, `[...]` with `...` for large values
- **DUMP for details**: Expand truncated values in the DUMP section
- *(planned)* **Omit redundant literals**: No `18 = 18` or `"admin" = "admin"` (the `DefaultFormatter` already omits literal steps; the `GraphFormatter` still shows them)
- *(planned)* Show `with()` expressions as written and render them as sub-trees

### Exception Handling Display *(planned)*
- **Lazy evaluation**: All expressions are automatically lazy via Testy transformation - no arrow functions needed
- **Display as written**: Tree shows expressions exactly as developer wrote them
- **Expected vs Actual**: Clear comparison of exception types
- **Stack traces**: Sanitized, project-relative paths only
- **Filter stack frames**: Remove framework/library internal calls
- **Limit stack depth**: Maximum 10 frames in DUMP section

### DSL Method Order
- **msg() first**: Message template always immediately follows the validation expression
- **with() after msg()**: Context variables defined after message
- **throws() last**: Exception expectation comes after message and context

(This is the recommended order; the Babel plugin accepts the chain methods in any order.)

### Color Scheme (Chalk)
Colors are applied through the `colors` helper exported from `@cmdr-dev/testy-shared` (`packages/shared/src/color-utils.ts`), which wraps chalk and honors the `format.colors` runtime setting (`boolean | 'auto'`, default `'auto'`):

- `'auto'`: colors only when the output stream supports them (chalk's detection; respects `NO_COLOR` / `FORCE_COLOR`)
- `true`: always emit ANSI colors, even when the output is not a TTY
- `false`: never emit colors

Set it with, e.g., `overrideTestyConfig({ format: { colors: false } })`.

Current usage in `GraphFormatter`:
- **Neutral**: Message text, expressions, `with(...)` headers, `DUMP:` section (no color)
- **🔴 Red**: `FAILED: ` prefix and `❌` marks
- **🔵 Blue**: Function name (`testy`)
- **🟡 Yellow**: All values (tree values, `with()` values) and resolved `#{var}` values in the header
- **⚫ Gray**: Tree connectors (`└─`)
- *(planned)* **🟢 Green**: Successes (✓, true, expected results) — `colors.green` exists but is unused
- *(planned)* Yellow for variable names and a separate (orange) color for values

### DUMP Section Triggers
- **Large objects**: Objects with >3 properties or nested depth >2
- **Large arrays**: Arrays with >5 elements, or containing objects or strings >20 characters
- **Long strings**: Strings >50 characters (shown truncated to 47 characters plus `...` in the tree)
- *(planned)* **Exception stack traces**: Any thrown exception details
- *(planned)* **Complex expressions**: Function call results with large return values

A dumped tree value is named after the last segment of its expression (`user.profile` → `profile`); a dumped `with()` value is named after the with name. Objects are printed one property per line (`  key: value,`), with nested objects and arrays as JSON; arrays one item per line. Array items and property values are formatted the same way: strings quoted, BigInts as `5n`, objects and arrays as JSON (BigInts nested inside them as the string `"5n"`; circular or otherwise unserializable objects fall back to the one-line format), anything else with `String()`.

### Value Formatting
- **Strings**: `"value"` (quoted)
- **Numbers**: `42` (unquoted)
- **Booleans**: `true`/`false`
- **null/undefined**: `null`/`undefined`
- **Objects**: `{key: "value", ...}` (first 3 properties), full in DUMP
- **Arrays**: `[1, 2, 3, 4, 5, ...]` (first 5 elements), full in DUMP
- **Functions**: `[Function]` *(planned: `function name() {...}` or `() => {...}`)*
- *(planned)* **Dates**: `2024-01-15T10:30:00Z`
- *(planned)* **Errors**: `ErrorType: message`

### Stack Trace Sanitization *(planned)*
- **Include**: Project source files only
- **Exclude**: node_modules, framework internals
- **Format**: Relative paths from project root
- **Limit**: 10 most relevant frames
- **Highlight**: First project frame (where error originated)

Today only the single `at <file>:<line>:<column>` location line is produced (absolute path).
