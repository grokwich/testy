# Example C: Transform Trace

## Initial State

The transformer begins with:
1. Raw source code to transform
2. Empty metadata structure
3. Empty context for tracking with() values

### Input Code
```typescript
const settings = { maxRetries: 3 };

verify(attempts <= settings.maxRetries)
  .with("attempts", user.loginAttempts)
  .with("remaining", settings.maxRetries - attempts)
  .msg(`User has #{attempts} attempts (#{remaining} remaining) out of ${settings.maxRetries} allowed`)
```

### Initial Metadata Structure
```javascript
const metadata = {
  source: null,          // Will be filled with main expression
  message: null,         // Will be filled with msg template
  tree: null,           // Will contain expression tree
  parts: [],            // Will contain flattened nodes
  withExpressions: {},  // Will contain with expression trees
  contextOrder: []      // Will track with() evaluation order
};
```

### Initial Transform Context
```javascript
const transformContext = {
  withVariables: new Map(),     // Maps with names to variable names
  uniqueIdCounter: 0,          // For generating unique IDs
  currentContext: {},          // Tracks available with variables
  declarations: [],            // Accumulates all declarations
  activeWithIndex: 0           // Tracks which with() we're processing
};
```

## Original Code

```typescript
const settings = { maxRetries: 3 };

verify(attempts <= settings.maxRetries)
  .with("attempts", user.loginAttempts)
  .with("remaining", settings.maxRetries - attempts)
  .msg(`User has #{attempts} attempts (#{remaining} remaining) out of ${settings.maxRetries} allowed`)
```

## Key Features

1. Two `with()` calls where the second references the first
2. Closure access (`settings.maxRetries` used in multiple places)
3. Cross-referencing between with() expressions
4. Mixed templating (`#{}` for with values, `${}` for closure values)

## AST Structure Before Transformation

```
CallExpression [msg]
├── MemberExpression [.msg]
│   ├── CallExpression [with(remaining)]
│   │   ├── MemberExpression [.with]
│   │   │   ├── CallExpression [with(attempts)]
│   │   │   │   ├── MemberExpression [.with]
│   │   │   │   │   ├── CallExpression [verify]
│   │   │   │   │   │   ├── Identifier [verify]
│   │   │   │   │   │   └── BinaryExpression [<=]
│   │   │   │   │   │       ├── Identifier [attempts]
│   │   │   │   │   │       └── MemberExpression [settings.maxRetries]
│   │   │   │   │   │           ├── Identifier [settings]
│   │   │   │   │   │           └── Identifier [maxRetries]
│   │   │   │   │   └── Identifier [with]
│   │   │   │   ├── StringLiteral ["attempts"]
│   │   │   │   └── MemberExpression [user.loginAttempts]
│   │   │   │       ├── Identifier [user]
│   │   │   │       └── Identifier [loginAttempts]
│   │   │   └── Identifier [with]
│   │   ├── StringLiteral ["remaining"]
│   │   └── BinaryExpression [-]
│   │       ├── MemberExpression [settings.maxRetries]
│   │       │   ├── Identifier [settings]
│   │       │   └── Identifier [maxRetries]
│   │       └── Identifier [attempts]
│   └── Identifier [msg]
└── TemplateLiteral ["User has #{attempts} attempts..."]
```

## Transform Process

### Step 1: Chain Detection

The transformer identifies a verify chain with:
- Base call: `verify(attempts <= settings.maxRetries)`
- First with: `.with("attempts", user.loginAttempts)`
- Second with: `.with("remaining", settings.maxRetries - attempts)`
- Message: `.msg(...)`

### Step 2: Transform First with() Expression

Transform `user.loginAttempts`:

```javascript
const withExpr1Result = {
  declarations: [
    // user
    t.variableDeclaration("const", [
      t.variableDeclarator(
        t.identifier("_expr_with_1_obj_1"),
        t.identifier("user")
      )
    ]),

    // user.loginAttempts
    t.variableDeclaration("const", [
      t.variableDeclarator(
        t.identifier("_expr_with_1_1"),
        t.memberExpression(
          t.identifier("_expr_with_1_obj_1"),
          t.identifier("loginAttempts")
        )
      )
    ])
  ],
  reference: t.identifier("_expr_with_1_1"),
  meta: {
    id: "with_1_1",
    code: "user.loginAttempts",
    varName: "_expr_with_1_1",
    object: {
      id: "with_1_obj_1",
      code: "user",
      varName: "_expr_with_1_obj_1"
    }
  }
};
```

### Step 3: Transform Second with() Expression

Transform `settings.maxRetries - attempts` (using context from first with):

```javascript
const withExpr2Result = {
  declarations: [
    // settings
    t.variableDeclaration("const", [
      t.variableDeclarator(
        t.identifier("_expr_with_2_left_obj_1"),
        t.identifier("settings")
      )
    ]),

    // settings.maxRetries
    t.variableDeclaration("const", [
      t.variableDeclarator(
        t.identifier("_expr_with_2_left_1"),
        t.memberExpression(
          t.identifier("_expr_with_2_left_obj_1"),
          t.identifier("maxRetries")
        )
      )
    ]),

    // attempts (from context)
    t.variableDeclaration("const", [
      t.variableDeclarator(
        t.identifier("_expr_with_2_right_1"),
        t.identifier("_expr_with_1_1")  // References the first with() result
      )
    ]),

    // settings.maxRetries - attempts
    t.variableDeclaration("const", [
      t.variableDeclarator(
        t.identifier("_expr_with_2_1"),
        t.binaryExpression(
          "-",
          t.identifier("_expr_with_2_left_1"),
          t.identifier("_expr_with_2_right_1")
        )
      )
    ])
  ],
  reference: t.identifier("_expr_with_2_1"),
  meta: {
    id: "with_2_1",
    code: "settings.maxRetries - attempts",
    varName: "_expr_with_2_1",
    left: {
      id: "with_2_left_1",
      code: "settings.maxRetries",
      varName: "_expr_with_2_left_1",
      object: {
        id: "with_2_left_obj_1",
        code: "settings",
        varName: "_expr_with_2_left_obj_1"
      }
    },
    right: {
      id: "with_2_right_1",
      code: "attempts",
      varName: "_expr_with_2_right_1",
      isReference: true,
      referenceTo: "with_1_1"
    }
  }
};
```

### Step 4: Transform Main verify() Expression

Transform `attempts <= settings.maxRetries` (using context from with calls):

```javascript
const mainExprResult = {
  declarations: [
    // attempts (from context)
    t.variableDeclaration("const", [
      t.variableDeclarator(
        t.identifier("_expr_left_1"),
        t.identifier("_expr_with_1_1")  // References the first with() result
      )
    ]),

    // settings
    t.variableDeclaration("const", [
      t.variableDeclarator(
        t.identifier("_expr_right_obj_1"),
        t.identifier("settings")
      )
    ]),

    // settings.maxRetries
    t.variableDeclaration("const", [
      t.variableDeclarator(
        t.identifier("_expr_right_1"),
        t.memberExpression(
          t.identifier("_expr_right_obj_1"),
          t.identifier("maxRetries")
        )
      )
    ]),

    // attempts <= settings.maxRetries
    t.variableDeclaration("const", [
      t.variableDeclarator(
        t.identifier("_expr_bin_1"),
        t.binaryExpression(
          "<=",
          t.identifier("_expr_left_1"),
          t.identifier("_expr_right_1")
        )
      )
    ])
  ],
  reference: t.identifier("_expr_bin_1"),
  meta: {
    id: "bin_1",
    code: "attempts <= settings.maxRetries",
    varName: "_expr_bin_1",
    left: {
      id: "left_1",
      code: "attempts",
      varName: "_expr_left_1",
      isReference: true,
      referenceTo: "with_1_1"
    },
    right: {
      id: "right_1",
      code: "settings.maxRetries",
      varName: "_expr_right_1",
      object: {
        id: "right_obj_1",
        code: "settings",
        varName: "_expr_right_obj_1"
      }
    }
  }
};
```

### Step 5: Build Complete Metadata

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

### Step 6: Final Transformed Code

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

## Key Transformation Features

1. **Progressive Context Building**: Each with() adds to the context, making values available to subsequent expressions
2. **Reference Tracking**: The transformation knows which identifiers are references to with() values
3. **Cross-referencing**: Later with() expressions can access values from earlier ones
4. **Closure Preservation**: External variables (like `settings`) are properly accessed
5. **Dependency Graph**: Full metadata structure supports future visualization

## Dependency Visualization

```
Main Expression:
attempts <= settings.maxRetries [_expr_bin_1]
├── attempts [_expr_left_1] -> references with_1_1
└── settings.maxRetries [_expr_right_1]
    └── settings [_expr_right_obj_1]

First with("attempts"):
user.loginAttempts [_expr_with_1_1]
└── user [_expr_with_1_obj_1]

Second with("remaining"):
settings.maxRetries - attempts [_expr_with_2_1]
├── settings.maxRetries [_expr_with_2_left_1]
│   └── settings [_expr_with_2_left_obj_1]
└── attempts [_expr_with_2_right_1] -> references with_1_1
```

The transformation maintains all the information needed for both linear error reporting and future dependency graph visualization.
