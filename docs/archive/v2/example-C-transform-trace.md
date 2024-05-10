# Example C: Transform Trace with Lazy Evaluation

## Overview

This document traces the transformation and execution of an example verification chain, showing how expressions are automatically converted to lazy functions and how they interact with the context building system.

## Original Code

```javascript
verify(attempts <= settings.maxRetries)
  .msg(`User has #{attempts} attempts (#{remaining} remaining) out of ${settings.maxRetries} allowed`)
  .with("attempts", user.profile.age)
  .with("remaining", settings.maxRetries - attempts)
```

## Initial Environment Values

```javascript
const settings = { maxRetries: 3 };
const user = {
  profile: { age: 4 }
};
const attempts = 4;  // Variable in current scope
```

## Transformation Process

The key aspect of Testy's transformation is that all expressions (both the main `verify()` expression and all `with()` expressions) are automatically converted to lazy functions. This ensures they're only evaluated when verification is enabled.

### Step 1: Transform Main Expression

The main expression `attempts <= settings.maxRetries` is transformed into a lazy function:

```javascript
// Original: attempts <= settings.maxRetries
// Transformed to a function:
(context) => {
  const _expr_left_1 = context.attempts;  // From with context
  const _expr_right_obj_1 = settings;
  const _expr_right_1 = _expr_right_obj_1.maxRetries;
  const _expr_bin_1 = _expr_left_1 <= _expr_right_1;
  return _expr_bin_1;
}
```

### Step 2: Transform With Expressions

Each `with()` expression is also transformed into a lazy function:

```javascript
// Original: user.profile.age
// Transformed to a function:
() => {
  const _expr_with_1_obj_1 = user;
  const _expr_with_1_obj_2 = _expr_with_1_obj_1.profile;
  const _expr_with_1_1 = _expr_with_1_obj_2.age;
  return _expr_with_1_1;
}

// Original: settings.maxRetries - attempts
// Transformed to a function that uses context:
(context) => {
  const _expr_with_2_left_obj_1 = settings;
  const _expr_with_2_left_1 = _expr_with_2_left_obj_1.maxRetries;
  const _expr_with_2_right_1 = context.attempts;  // Reference from context
  const _expr_with_2_1 = _expr_with_2_left_1 - _expr_with_2_right_1;
  return _expr_with_2_1;
}
```

### Step 3: Combined Transformation

The entire chain is transformed into a single call to the runtime function:

```javascript
_testy_verify(() => {
  // Execute first with expression (only when verification is enabled)
  const _expr_with_1_obj_1 = user;
  const _expr_with_1_obj_2 = _expr_with_1_obj_1.profile;
  const _expr_with_1_1 = _expr_with_1_obj_2.age;

  // Build context after first with
  const _withContext_1 = {
    "attempts": _expr_with_1_1
  };

  // Execute second with expression using context
  const _expr_with_2_left_obj_1 = settings;
  const _expr_with_2_left_1 = _expr_with_2_left_obj_1.maxRetries;
  const _expr_with_2_right_1 = _withContext_1.attempts;  // Reference from context
  const _expr_with_2_1 = _expr_with_2_left_1 - _expr_with_2_right_1;

  // Build context after second with
  const _withContext_2 = {
    ..._withContext_1,
    "remaining": _expr_with_2_1
  };

  // Execute main verify expression
  const _expr_left_1 = _withContext_2.attempts;  // From with context, overrides scope variable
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
    "with_attempts_1": _expr_with_1_obj_2,  // user.profile
    "with_attempts_2": _expr_with_1_1,      // user.profile.age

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

## Metadata Structure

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
      referenceTo: "with_1_1"  // References attempts from with context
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
    { code: "attempts", path: "part_0", varName: "_expr_left_1", parentId: "bin_1" },
    { code: "settings", path: "part_1", varName: "_expr_right_obj_1", parentId: "right_1" },
    { code: "settings.maxRetries", path: "part_2", varName: "_expr_right_1", parentId: "bin_1" },
    { code: "attempts <= settings.maxRetries", path: "part_3", varName: "_expr_bin_1", parentId: null }
  ],

  // With expressions with their own trees
  withExpressions: {
    "attempts": {
      source: "user.profile.age",
      tree: {
        id: "with_1_1",
        code: "user.profile.age",
        varName: "_expr_with_1_1",
        type: "MemberExpression",
        object: {
          id: "with_1_obj_2",
          code: "user.profile",
          varName: "_expr_with_1_obj_2",
          type: "MemberExpression",
          object: {
            id: "with_1_obj_1",
            code: "user",
            varName: "_expr_with_1_obj_1",
            type: "Identifier"
          },
          property: "profile"
        },
        property: "age"
      },
      parts: [
        { code: "user", path: "with_attempts_0", varName: "_expr_with_1_obj_1", parentId: "with_1_obj_2" },
        { code: "user.profile", path: "with_attempts_1", varName: "_expr_with_1_obj_2", parentId: "with_1_1" },
        { code: "user.profile.age", path: "with_attempts_2", varName: "_expr_with_1_1", parentId: null }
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

## Execution Process

### Step 1: Decide Whether to Execute

The `_testy_verify` function first checks if verifications are enabled:

```javascript
function _testy_verify(fn, metadata) {
  // If verification is disabled, nothing happens
  if (!config.enabled) {
    return;
  }
  
  // If enabled, execute the function
  try {
    const results = fn();
    
    if (!results.result) {
      throw new VerificationError({
        config: { name: 'verify', enabled: true },
        value: results.result,
        message: formatError(results, metadata),
        context: results.context,
        metadata
      });
    }
  } catch (error) {
    // Handle errors...
  }
}
```

If verification is disabled, the function returns immediately without executing any expression.

### Step 2: Execute With Expressions

When verification is enabled, the first with expression is evaluated:

```javascript
// user
const _expr_with_1_obj_1 = user;
// = { profile: { age: 4 } }

// user.profile
const _expr_with_1_obj_2 = _expr_with_1_obj_1.profile;
// = { age: 4 }

// user.profile.age
const _expr_with_1_1 = _expr_with_1_obj_2.age;
// = 4

// Build context after first with
const _withContext_1 = {
  "attempts": _expr_with_1_1
};
// = { attempts: 4 }
```

Then the second with expression:

```javascript
// settings
const _expr_with_2_left_obj_1 = settings;
// = { maxRetries: 3 }

// settings.maxRetries
const _expr_with_2_left_1 = _expr_with_2_left_obj_1.maxRetries;
// = 3

// attempts (from context, not from original scope)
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

### Step 3: Execute Main Expression

Finally, evaluate the main expression:

```javascript
// attempts (from with context, overrides scope variable)
const _expr_left_1 = _withContext_2.attempts;
// = 4 (from user.profile.age via with context)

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

### Step 4: Build Results

The results object captures all intermediate values:

```javascript
const _results = {
  // Main expression values
  "part_0": _expr_left_1,                 // 4 (from scope)
  "part_1": _expr_right_obj_1,            // { maxRetries: 3 }
  "part_2": _expr_right_1,                // 3
  "part_3": _expr_bin_1,                  // false
  "result": _expr_bin_1,                  // false

  // First with expression values
  "with_attempts_0": _expr_with_1_obj_1,  // { profile: { age: 4 } }
  "with_attempts_1": _expr_with_1_obj_2,  // { age: 4 }
  "with_attempts_2": _expr_with_1_1,      // 4

  // Second with expression values
  "with_remaining_0": _expr_with_2_left_obj_1,  // { maxRetries: 3 }
  "with_remaining_1": _expr_with_2_left_1,      // 3
  "with_remaining_2": _expr_with_2_right_1,     // 4 (from with context)
  "with_remaining_3": _expr_with_2_1,           // -1

  // Final with context
  "with": _withContext_2                        // { attempts: 4, remaining: -1 }
};
```

### Step 5: Process Result

Since the result is `false`, an error is thrown:

```javascript
throw new VerificationError({
  config: { name: 'verify', enabled: true },
  value: false,
  message: formatError(results, metadata)
});
```

## Error Output

```
FAILED: Verification failed
verify(attempts <= settings.maxRetries):
1. attempts → 4
2. settings → {maxRetries: 3}
3. settings.maxRetries → 3
4. attempts <= settings.maxRetries → false ✗

with("attempts", user.profile.age):
1. user → {profile: {age: 4}}
2. user.profile → {age: 4}
3. user.profile.age → 4

with("remaining", settings.maxRetries - attempts):
1. settings → {maxRetries: 3}
2. settings.maxRetries → 3
3. attempts → 4
4. settings.maxRetries - attempts → -1

Message: User has 4 attempts (-1 remaining) out of 3 allowed
```

## Key Lazy Evaluation Features

1. **Zero-Cost Disabling**: When `config.enabled` is false, none of the expressions are ever evaluated
2. **Single Evaluation**: Each part of the expression is evaluated exactly once in the correct order
3. **Side Effect Safety**: Expressions with side effects won't execute when verifications are disabled
4. **Consistent Behavior**: Both direct expressions and function expressions are treated identically

## Important Scoping Notes

This example demonstrates key scoping behavior:

1. The `attempts` in `verify(attempts <= settings.maxRetries)` is resolved from the with() context (value: 4 from user.profile.age)
2. The `attempts` in `.with("attempts", user.profile.age)` creates a named value in the with() context
3. The `attempts` in `.with("remaining", settings.maxRetries - attempts)` references the with() context value
4. The message template `#{attempts}` references the with() context value

This scoping behavior ensures that:
- Variables defined in with() override variables in the closure scope
- with() expressions are evaluated in order (top to bottom)
- verify() expression is evaluated last, using the complete context
- Cross-references between with() expressions work correctly
