# Example C: Evaluation Trace

## Initial State

The evaluation process begins with:
1. Runtime environment values
2. Transformed code from the transform phase
3. Complete metadata structure

### Runtime Environment Values
```javascript
const settings = { maxRetries: 3 };
const user = {
  loginAttempts: 4,
  name: "Alice"
};
```

### Transformed Code (Output of Transform Phase)
```javascript
_testy_verify(() => {
  // Transform first with expression: user.loginAttempts
  const _expr_with_1_obj_1 = user;
  const _expr_with_1_1 = _expr_with_1_obj_1.loginAttempts;

  // Build context after first with
  const _withContext_1 = {
    "attempts": _expr_with_1_1
  };

  // Transform second with expression: settings.maxRetries - attempts
  const _expr_with_2_left_obj_1 = settings;
  const _expr_with_2_left_1 = _expr_with_2_left_obj_1.maxRetries;
  const _expr_with_2_right_1 = _withContext_1.attempts;  // Reference from context
  const _expr_with_2_1 = _expr_with_2_left_1 - _expr_with_2_right_1;

  // Build context after second with
  const _withContext_2 = {
    ..._withContext_1,
    "remaining": _expr_with_2_1
  };

  // Transform main verify expression: attempts <= settings.maxRetries
  const _expr_left_1 = _withContext_2.attempts;  // Reference from context
  const _expr_right_obj_1 = settings;
  const _expr_right_1 = _expr_right_obj_1.maxRetries;
  const _expr_bin_1 = _expr_left_1 <= _expr_right_1;

  // Build results object
  const _results = {
    // Main expression values
    "part_0": _expr_left_1,                 // attempts
    "part_1": _expr_right_obj_1,            // settings
    "part_2": _expr_right_1,                // settings.maxRetries
    "part_3": _expr_bin_1,                  // attempts <= settings.maxRetries
    "result": _expr_bin_1,

    // First with expression values
    "with_attempts_0": _expr_with_1_obj_1,  // user
    "with_attempts_1": _expr_with_1_1,      // user.loginAttempts

    // Second with expression values
    "with_remaining_0": _expr_with_2_left_obj_1,  // settings
    "with_remaining_1": _expr_with_2_left_1,      // settings.maxRetries
    "with_remaining_2": _expr_with_2_right_1,     // attempts (from context)
    "with_remaining_3": _expr_with_2_1,           // settings.maxRetries - attempts

    // Final with context
    "with": _withContext_2
  };

  return _results;
}, metadata);
```

### Metadata Structure (Output of Transform Phase)
```javascript
const metadata = {
  source: "attempts <= settings.maxRetries",
  message: "User has #{attempts} attempts (#{remaining} remaining) out of ${settings.maxRetries} allowed",

  // Main expression tree
  tree: {
    id: "bin_1",
    code: "attempts <= settings.maxRetries",
    varName: "_expr_bin_1",
    type: "BinaryExpression",
    operator: "<=",
    left: {
      id: "left_1",
      code: "attempts",
      varName: "_expr_left_1",
      type: "Identifier",
      isReference: true,
      referenceTo: "with_1_1"
    },
    right: {
      id: "right_1",
      code: "settings.maxRetries",
      varName: "_expr_right_1",
      type: "MemberExpression",
      object: {
        id: "right_obj_1",
        code: "settings",
        varName: "_expr_right_obj_1",
        type: "Identifier"
      },
      property: "maxRetries"
    }
  },

  // Flattened parts for line-by-line reporting
  parts: [
    { code: "attempts", path: "part_0", varName: "_expr_left_1", parentId: "bin_1", isReference: true },
    { code: "settings", path: "part_1", varName: "_expr_right_obj_1", parentId: "right_1" },
    { code: "settings.maxRetries", path: "part_2", varName: "_expr_right_1", parentId: "bin_1" },
    { code: "attempts <= settings.maxRetries", path: "part_3", varName: "_expr_bin_1", parentId: null }
  ],

  // With expressions with their own trees
  withExpressions: {
    "attempts": {
      source: "user.loginAttempts",
      tree: {
        id: "with_1_1",
        code: "user.loginAttempts",
        varName: "_expr_with_1_1",
        type: "MemberExpression",
        object: {
          id: "with_1_obj_1",
          code: "user",
          varName: "_expr_with_1_obj_1",
          type: "Identifier"
        },
        property: "loginAttempts"
      },
      parts: [
        { code: "user", path: "with_attempts_0", varName: "_expr_with_1_obj_1", parentId: "with_1_1" },
        { code: "user.loginAttempts", path: "with_attempts_1", varName: "_expr_with_1_1", parentId: null }
      ]
    },
    "remaining": {
      source: "settings.maxRetries - attempts",
      tree: {
        id: "with_2_1",
        code: "settings.maxRetries - attempts",
        varName: "_expr_with_2_1",
        type: "BinaryExpression",
        operator: "-",
        left: {
          id: "with_2_left_1",
          code: "settings.maxRetries",
          varName: "_expr_with_2_left_1",
          type: "MemberExpression",
          object: {
            id: "with_2_left_obj_1",
            code: "settings",
            varName: "_expr_with_2_left_obj_1",
            type: "Identifier"
          },
          property: "maxRetries"
        },
        right: {
          id: "with_2_right_1",
          code: "attempts",
          varName: "_expr_with_2_right_1",
          type: "Identifier",
          isReference: true,
          referenceTo: "with_1_1"
        }
      },
      parts: [
        { code: "settings", path: "with_remaining_0", varName: "_expr_with_2_left_obj_1", parentId: "with_2_left_1" },
        { code: "settings.maxRetries", path: "with_remaining_1", varName: "_expr_with_2_left_1", parentId: "with_2_1" },
        { code: "attempts", path: "with_remaining_2", varName: "_expr_with_2_right_1", parentId: "with_2_1", isReference: true },
        { code: "settings.maxRetries - attempts", path: "with_remaining_3", varName: "_expr_with_2_1", parentId: null }
      ]
    }
  },

  // Track context building for proper ordering
  contextOrder: ["attempts", "remaining"]
};
```

## Overview

This document traces the runtime evaluation of Example B, showing how with() expressions are evaluated in order and how context is built progressively.

## Initial State

Assume these values exist in the runtime environment:
```javascript
const settings = { maxRetries: 3 };
const user = {
  loginAttempts: 4,
  name: "Alice"
};
```

## Evaluation Process

### Step 1: Execute _testy_verify

The `_testy_verify` function receives:
1. A function with transformed code
2. Metadata with dependency information

```javascript
_testy_verify(() => { /* transformed code */ }, metadata);
```

### Step 2: Execute First with() Expression

Transform and evaluate `user.loginAttempts`:

```javascript
// user
const _expr_with_1_obj_1 = user;
// = { loginAttempts: 4, name: "Alice" }

// user.loginAttempts
const _expr_with_1_1 = _expr_with_1_obj_1.loginAttempts;
// = 4

// Build context after first with
const _withContext_1 = {
  "attempts": _expr_with_1_1
};
// = { attempts: 4 }
```

### Step 3: Execute Second with() Expression

Transform and evaluate `settings.maxRetries - attempts`:

```javascript
// settings
const _expr_with_2_left_obj_1 = settings;
// = { maxRetries: 3 }

// settings.maxRetries
const _expr_with_2_left_1 = _expr_with_2_left_obj_1.maxRetries;
// = 3

// attempts (from context)
const _expr_with_2_right_1 = _withContext_1.attempts;
// = 4

// settings.maxRetries - attempts
const _expr_with_2_1 = _expr_with_2_left_1 - _expr_with_2_right_1;
// = 3 - 4
// = -1

// Build context after second with
const _withContext_2 = {
  ..._withContext_1,
  "remaining": _expr_with_2_1
};
// = { attempts: 4, remaining: -1 }
```

### Step 4: Execute Main verify() Expression

Transform and evaluate `attempts <= settings.maxRetries`:

```javascript
// attempts (from context)
const _expr_left_1 = _withContext_2.attempts;
// = 4

// settings
const _expr_right_obj_1 = settings;
// = { maxRetries: 3 }

// settings.maxRetries
const _expr_right_1 = _expr_right_obj_1.maxRetries;
// = 3

// attempts <= settings.maxRetries
const _expr_bin_1 = _expr_left_1 <= _expr_right_1;
// = 4 <= 3
// = false
```

### Step 5: Build Results Object

```javascript
const _results = {
  // Main expression values
  "part_0": _expr_left_1,                 // 4
  "part_1": _expr_right_obj_1,            // { maxRetries: 3 }
  "part_2": _expr_right_1,                // 3
  "part_3": _expr_bin_1,                  // false
  "result": _expr_bin_1,                  // false

  // First with expression values
  "with_attempts_0": _expr_with_1_obj_1,  // { loginAttempts: 4, name: "Alice" }
  "with_attempts_1": _expr_with_1_1,      // 4

  // Second with expression values
  "with_remaining_0": _expr_with_2_left_obj_1,  // { maxRetries: 3 }
  "with_remaining_1": _expr_with_2_left_1,      // 3
  "with_remaining_2": _expr_with_2_right_1,     // 4
  "with_remaining_3": _expr_with_2_1,           // -1

  // Final with context
  "with": _withContext_2                        // { attempts: 4, remaining: -1 }
};
```

### Step 6: Verification Check

```javascript
function _testy_verify(fn, metadata) {
  try {
    const results = fn();

    if (!results.result) {  // false triggers error
      throw new VerificationError({
        config: { name: 'verify', enabled: true },
        value: results.result,
        message: formatError(results, metadata)
      });
    }
  } catch (error) {
    // Handle errors...
  }
}
```

### Step 7: Format Error Message

```javascript
function formatError(results, metadata) {
  const lines = [];

  lines.push(`FAILED: Verification failed`);
  lines.push(`verify(${metadata.source}):`);

  // Format main expression
  metadata.parts.forEach((part, index) => {
    const value = results[part.path];
    const isError = part.path === 'part_3' && !value;

    lines.push(`${index + 1}. ${part.code} → ${formatValue(value)}${isError ? ' ✗' : ''}`);
  });

  // Format with expressions in order
  metadata.contextOrder.forEach(name => {
    const withExpr = metadata.withExpressions[name];
    lines.push(`\nwith("${name}", ${withExpr.source}):`);

    withExpr.parts.forEach((part, index) => {
      const value = results[part.path];
      lines.push(`${index + 1}. ${part.code} → ${formatValue(value)}`);
    });
  });

  // Process message template
  const message = interpolateMessage(metadata.message, results.with);
  lines.push(`\nMessage: ${message}`);

  return lines.join('\n');
}
```

### Step 8: Message Template Interpolation

```javascript
function interpolateMessage(template, withValues) {
  // template = "User has #{attempts} attempts (#{remaining} remaining) out of ${settings.maxRetries} allowed"
  // withValues = { attempts: 4, remaining: -1 }

  let message = template;

  // Replace #{attempts} with value from context
  message = message.replace(/#{attempts}/g, withValues.attempts);
  // = "User has 4 attempts (#{remaining} remaining) out of ${settings.maxRetries} allowed"

  // Replace #{remaining} with value from context
  message = message.replace(/#{remaining}/g, withValues.remaining);
  // = "User has 4 attempts (-1 remaining) out of ${settings.maxRetries} allowed"

  // Note: ${settings.maxRetries} is a JavaScript template literal
  // It would be evaluated in the original scope if we had access
  // For this example, let's show it uninterpolated

  return message;
}
```

## Final Error Output

```
FAILED: Verification failed
verify(attempts <= settings.maxRetries):
1. attempts → 4
2. settings → {maxRetries: 3}
3. settings.maxRetries → 3
4. attempts <= settings.maxRetries → false ✗

with("attempts", user.loginAttempts):
1. user → {loginAttempts: 4, name: "Alice"}
2. user.loginAttempts → 4

with("remaining", settings.maxRetries - attempts):
1. settings → {maxRetries: 3}
2. settings.maxRetries → 3
3. attempts → 4
4. settings.maxRetries - attempts → -1

Message: User has 4 attempts (-1 remaining) out of ${settings.maxRetries} allowed
```

## Dependency Graph Visualization (Future Enhancement)

```
attempts <= settings.maxRetries → false ✗
├─ attempts → 4 (from with context)
└─ settings.maxRetries → 3
   └─ settings → {maxRetries: 3}

with("attempts"):
user.loginAttempts → 4
└─ user → {loginAttempts: 4, name: "Alice"}

with("remaining"):
settings.maxRetries - attempts → -1
├─ settings.maxRetries → 3
│  └─ settings → {maxRetries: 3}
└─ attempts → 4 (from previous with)
```

## Key Evaluation Features

1. **Sequential Evaluation**: Each with() is evaluated in order
2. **Progressive Context**: Later expressions can access earlier with() values
3. **Reference Resolution**: Identifiers are resolved from context or environment
4. **Cross-referencing**: The "remaining" calculation uses "attempts" from the first with()
5. **Mixed Variable Access**: Both closure variables and with-defined variables work correctly

## Error Object Structure

```javascript
{
  name: 'VerificationError',
  config: { name: 'verify', enabled: true },
  value: false,
  message: '...formatted error text...',
  metadata: {
    source: "attempts <= settings.maxRetries",
    tree: { /* full dependency tree */ },
    contextOrder: ["attempts", "remaining"],
    withExpressions: { /* with expression trees */ }
  },
  results: {
    /* all computed values */
    with: { attempts: 4, remaining: -1 }
  }
}
```

This structure provides all the information needed for:
- Current line-by-line error reporting
- Future dependency graph visualization
- Understanding the evaluation order
- Debugging complex verification failures
