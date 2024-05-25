# GraphFormatter Specification

## Format Structure
```
FAILED: <message_template_resolved>
at /<file_path>/<function_name>.ts:<line>:<column>

<function_name>(<expression_without_arrow>)
 │
 └─ <expression_tree>

with("<name>", <expression>):
 └─ <with_expression_tree>

DUMP:
<expanded_truncated_values_and_stack_traces>
```

## Complete Examples

### Example 1: Simple Comparison
```javascript
testy(user.age >= 18)
```
**Output:**
```
FAILED: User must be at least 18 years old
at /src/validation/userValidation.ts:42:8

testy(user.age >= 18)
 │
 └─ user.age >= 18 = false ❌
     └─ user.age = 16
         └─ user = {id: "123", name: "Alice", age: 16}
```

### Example 2: Complex Boolean Logic with Context
```javascript
testy(ctx => user.age >= ctx.minAge && user.status === "active")
    .msg(`User ${user.name} (age #{age}) must be at least #{minAge}`)
    .with("minAge", CONFIG.MIN_AGE)
    .with("age", user.age)
```
**Output:**
```
FAILED: User Alice (age 16) must be at least 21
at /src/validation/checkUserAccess.ts:15:4

testy(user.age >= ctx.minAge && user.status === "active")
 │
 ├─ user.age >= ctx.minAge = false ❌
 │  ├─ user.age = 16
 │  │  └─ user = {id: "123", name: "Alice", age: 16, status: "pending"}
 │  └─ ctx.minAge = 21
 │
 ├─ user.status === "active" = false ❌
 │  └─ user.status = "pending"
 │
 └─ false && false = false ❌

with("minAge", CONFIG.MIN_AGE):
 └─ CONFIG.MIN_AGE = 21
     └─ CONFIG = {MIN_AGE: 21, MAX_AGE: 65, ...}

with("age", user.age):
 └─ user.age = 16
     └─ user = {id: "123", name: "Alice", age: 16, status: "pending"}
```

### Example 3: Function Call with Parameters
```javascript
testy(calculateScore(user.stats, multiplier * 2, config.bonuses) > threshold)
```
**Output:**
```
FAILED: Score must exceed threshold
at /src/game/scoring.ts:28:12

testy(calculateScore(user.stats, multiplier * 2, config.bonuses) > threshold)
 │
 └─ calculateScore(user.stats, multiplier * 2, config.bonuses) > threshold = false ❌
     ├─ calculateScore(user.stats, multiplier * 2, config.bonuses) = 85
     │  ├─ user.stats = {wins: 12, losses: 8, draws: 3}
     │  │  └─ user = {id: "456", stats: {wins: 12, losses: 8, draws: 3}, ...}
     │  ├─ multiplier * 2 = 4
     │  │  └─ multiplier = 2
     │  └─ config.bonuses = [5, 10, 15]
     │      └─ config = {bonuses: [5, 10, 15], theme: "dark", ...}
     └─ threshold = 100

DUMP:
user = {
  id: "456",
  name: "Bob",
  level: 12,
  stats: {
    wins: 12,
    losses: 8, 
    draws: 3,
    totalGames: 23,
    winRate: 0.52
  },
  achievements: ["first_win", "streak_5", "level_10"]
}

config = {
  bonuses: [5, 10, 15],
  theme: "dark",
  difficulty: "medium",
  timeLimit: 300,
  powerUps: {
    enabled: true,
    maxPerGame: 3
  }
}
```

### Example 4: Expected Exception Not Thrown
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

### Example 5: Wrong Exception Type Thrown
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

### Example 6: Exception with Complex Stack Trace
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

### Tree Structure
- Use `├─` for intermediate branches
- Use `└─` for final branches  
- Use `│` for continuation lines
- Indent consistently (3 spaces per level)
- Maximum tree depth: 8 levels (prevent excessive nesting)

### Value Display Rules
- **Omit redundant literals**: No `5 = 5` or `"admin" = "admin"`
- **Show computed expressions**: Break down complex calculations
- **Consistent decomposition**: Always show parent objects for member expressions
- **Truncate in tree**: Use `{...}`, `[...]` with `...` for large values
- **DUMP for details**: Expand truncated values with pretty-printing

### Exception Handling Display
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

### Color Scheme (Chalk)
- **Neutral**: Message text (no color)
- **🔴 Red**: Failures (❌, false, FAILED, error types)
- **🟢 Green**: Successes (✓, true, expected results)
- **🔵 Blue**: Function names (testy, validateUser)
- **🟡 Yellow**: Variable names (user.age, ctx.minAge)
- **⚫ Gray**: Tree characters (├─, │, └─)
- **🟠 Orange**: All values (numbers, strings, objects, arrays)

### DUMP Section Triggers
- **Large objects**: Objects with >3 properties or nested depth >2
- **Large arrays**: Arrays with >5 elements
- **Long strings**: Strings >50 characters
- **Exception stack traces**: Any thrown exception details
- **Complex expressions**: Function call results with large return values

### Value Formatting
- **Strings**: `"value"` (quoted)
- **Numbers**: `42` (unquoted)
- **Booleans**: `true`/`false`
- **null/undefined**: `null`/`undefined`
- **Objects**: `{key: "value", ...}` (truncated), full in DUMP
- **Arrays**: `[1, 2, 3, ...]` (truncated), full in DUMP
- **Functions**: `function name() {...}` or `() => {...}`
- **Dates**: `2024-01-15T10:30:00Z`
- **Errors**: `ErrorType: message`

### Stack Trace Sanitization
- **Include**: Project source files only
- **Exclude**: node_modules, framework internals
- **Format**: Relative paths from project root
- **Limit**: 10 most relevant frames
- **Highlight**: First project frame (where error originated)
