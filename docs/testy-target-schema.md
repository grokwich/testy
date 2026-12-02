# validation: Testy Target Schema

## Overview

The TestyTarget is the core data structure that represents a complete testy DSL. It combines the validation expression, message template, and associated expressions into a single structure. It is produced at build time by the target builder (Layer 4) and then serialized by the script generator (Layer 5) into the compact TestyScript format that is passed to `__testy_validate()` at runtime.

All types below are defined in `packages/core/src/layer1/types.ts` (`@cmdr-dev/testy-core`).

## Schema Definition

```typescript
interface TestyTarget {
  // Main validation expression
  validation: {
    code: string;              // Source code of expression (for a context arrow: the body only)
    loc: [number, number];     // [line, column]
    nodes: ExprNodes;          // Expression nodes (no evaluators)
    isContextArrow?: boolean;  // Whether this is a context arrow function
  };
  
  // Optional message template
  msg?: {
    template: string;          // Message with #{var} placeholders
    loc: [number, number];     // [line, column]
  };
  
  // Associated expressions
  with: Array<{
    name: string;             // Variable name in context
    code: string;             // Source code of expression
    loc: [number, number];    // [line, column]
    nodes: ExprNodes;         // Expression nodes (no evaluators)
    isContextArrow?: boolean; // Whether this is a context arrow function
  }>;

  // Optional expected error type
  throws?: {
    errorType: any;           // Expected error type (source text from the DSL, e.g. "TypeError")
    loc?: [number, number];   // [line, column]
  };
  
  // Runtime options
  enabled?: boolean;          // Whether validation is enabled
}

// Expression node structure
interface ExprNode {
  code: string;              // Source code for this node
  parent: number | null;     // Parent node ID or null for root
  loc?: [number, number];    // Source location as [start_index, length]; omitted for the root
  absLoc?: {                 // Absolute location in the parsed expression
    start: { line: number; column: number };
    end: { line: number; column: number };
  };
  nodeType: string;          // Type of the AST node
  meta: {                    // Node-specific metadata
    operator?: string;       // For binary/logical/unary expressions
    property?: string;       // For non-computed member expressions
    computed?: boolean;      // For member expressions
    arguments?: number[];    // For call expressions
    isMethodCall?: boolean;  // For method calls (obj.method())
    methodName?: string;     // Method name for non-computed method calls
    objectNodeId?: number;   // Object node ID for method calls
    pattern?: string;        // RegExp literal pattern
    flags?: string;          // RegExp literal flags
    value?: string;          // BigInt literal digits
    quasis?: Array<{ raw: string; cooked?: string | null }>; // Template literal string parts
    // Also declared: alternate, consequent, test, elements, properties, expressions
  };
  babelExpr?: any;           // Babel AST node (build time only)
}

// Node collection type
type ExprNodes = Record<number, ExprNode>;
```

ExprNodes carry no evaluator functions. Evaluators only exist in the TestyScript, where the script generator emits them as JavaScript arrow functions (see [Expression Node Generator](./testy-expression-node-generator.md)).

## TestyScript: Optimized Runtime Format

For runtime efficiency, TestyTarget is transformed into a more compact TestyScript format. This is the object literal passed to `__testy_validate()` in the transformed code; `ValidationError.failedTarget` is a TestyScript.

```typescript
interface TestyScript {
  // Main validation expression (renamed from 'validation' to 'testy')
  testy: {
    code: string;              // Source code of expression
    loc: [number, number];     // [line, column]
    nodes: TestyScriptNodes;   // Expression nodes in tuple format
  };
  
  // Associated expressions
  with: Array<{
    name: string;             // Variable name in context
    code: string;             // Source code of expression
    loc: [number, number];    // [line, column]
    nodes: TestyScriptNodes;  // Expression nodes in tuple format
  }>;
  
  // Optional message template
  msg?: {
    template: string;          // Message with #{var} placeholders
    loc: [number, number];     // [line, column]
  };

  // Optional expected error type
  throws?: {
    errorType: any;            // Emitted as a string literal, e.g. "TypeError"
    loc?: [number, number];
  };
  
  // Runtime options
  enabled?: boolean;          // Whether validation is enabled

  // The calling Testy instance (added by the Babel plugin when the callee is bound in scope)
  instance?: { config?: TestyConfig };  // live name / enabled / formatter / reporter
}

// Compact tuple representation of an expression node
// [parent, loc, eval]  (indices exported as PARENT = 0, LOC = 1, EVAL = 2)
type TestyScriptNode = [
  number | null,                      // Parent node ID or null for root
  [number, number] | null,            // Source location or null
  (ctx: any, res: Record<number, any>) => any  // Evaluator function
];

// Node collection type using tuple format
type TestyScriptNodes = Record<number, TestyScriptNode>;
```

The TestyScript has no `isContextArrow` field: context-arrow handling is baked into the generated evaluators. `nodeType`, `meta`, `absLoc` and `babelExpr` are also dropped. The generator emits the properties in the order `testy`, `with`, `msg`, `throws`, `enabled`, omitting absent optional ones; the plugin then appends `instance: <callee>` (e.g. `instance: assert`, or `instance: obj.testy` for a member callee) when the callee identifier (or the object of a member callee) is bound in scope.

## Schema Components

### 1. Testy Target

The main validation expression (`testy(userAge > minAge)`):

```typescript
{
  validation: {
    code: "userAge > minAge",
    loc: [1, 6],
    isContextArrow: false,
    nodes: {
      1: {
        code: "userAge > minAge",
        parent: null,
        nodeType: "BinaryExpression",
        meta: { operator: ">" }
      },
      2: {
        code: "userAge",
        parent: 1,
        loc: [0, 7],
        nodeType: "Identifier",
        meta: {}
      },
      3: {
        code: "minAge",
        parent: 1,
        loc: [10, 6],
        nodeType: "Identifier",
        meta: {}
      }
    }
  }
}
```

Node IDs start at 1 and are assigned top-down: the root gets the lowest ID and children follow in source order.

### 2. TestyScript Format

The same validation in the optimized TestyScript format:

```typescript
{
  testy: {
    code: "userAge > minAge",
    loc: [1, 6],
    nodes: {
      1: [null, null, (ctx, res) => res[2] > res[3]],
      2: [1, [0, 7], (ctx, res) => userAge],
      3: [1, [10, 6], (ctx, res) => minAge]
    }
  }
}
```

### 3. Message Template

Optional error message template:

```typescript
{
  msg: {
    template: "User age #{age} must be at least #{required}",
    loc: [2, 7]
  }
}
```

### 4. With Expressions

Associated expressions that provide context values. Node IDs continue from the validation expression:

```typescript
{
  with: [
    {
      name: "age",
      code: "user.profile.age",
      loc: [3, 15],
      isContextArrow: false,
      nodes: {
        4: {
          code: "user.profile.age",
          parent: null,
          nodeType: "MemberExpression",
          meta: { computed: false, property: "age" }
        },
        5: {
          code: "user.profile",
          parent: 4,
          loc: [0, 12],
          nodeType: "MemberExpression",
          meta: { computed: false, property: "profile" }
        },
        6: {
          code: "user",
          parent: 5,
          loc: [0, 4],
          nodeType: "Identifier",
          meta: {}
        }
      }
    }
  ]
}
```

## Expression Node Structure

### 1. Node Properties

- `code`: Source code for debugging and error reporting
- `parent`: Parent node ID for evaluation order (`null` for the root)
- `nodeType`: Type of the AST node (e.g., "BinaryExpression", "Identifier")
- `meta`: Node-specific metadata based on node type
- `loc`: Optional source location as [start_index, length] relative to the expression (omitted for the root)
- `absLoc`, `babelExpr`: Build-time helpers, not emitted into the TestyScript
- Evaluator (`eval`): only in the TestyScript tuple, at index `EVAL` (2)

### 2. Node Types

1. **Leaf Nodes**
   ```typescript
   {
     code: "x",
     parent: 1,
     loc: [0, 1],
     nodeType: "Identifier",
     meta: {}
   }
   // TestyScript: [1, [0, 1], (ctx, res) => x]
   ```

2. **Member Access Nodes**
   ```typescript
   {
     code: "user.profile",
     parent: 1,
     loc: [0, 12],
     nodeType: "MemberExpression",
     meta: { computed: false, property: "profile" }
   }
   // TestyScript: [1, [0, 12], (ctx, res) => res[3].profile]
   ```

3. **Operation Nodes**
   ```typescript
   {
     code: "x > 5",
     parent: null,
     nodeType: "BinaryExpression",
     meta: { operator: ">" }
   }
   // TestyScript: [null, null, (ctx, res) => res[2] > res[3]]
   ```

## Source Locations

Expression-level source locations (`validation.loc`, `msg.loc`, `with[i].loc`, `throws.loc`) use [line, column] tuples taken from the Babel AST of the source file: the line is 1-based, the column 0-based, pointing at the start of the corresponding DSL argument (the testy() argument, the msg() string, the with() value):

```typescript
type SourceLocation = [number, number];  // [line, column]

// Example: testy(x > 5) on line 1
loc: [1, 6]  // Line 1, column 6 (the "x")
```

Node-level `loc` values are `[start_index, length]` offsets within the expression's `code`.

## Runtime Options

Optional configuration flags:

```typescript
{
  enabled: false  // Validation is skipped by __testy_validate
}
```

`enabled` is part of the schema and honored by the runtime, but the current DSL parser never sets it, so transformed code does not contain it.

`instance` is set by the plugin to the calling Testy instance. `__testy_validate` reads its live `config`: it skips the check when `config.enabled` is false or `getInstanceConfig(config.name).mode` is `'disabled'` / `'erased'`, and on failure uses `config.reporter` / `config.formatter` (see [Runtime Validation](./testy-target-validation.md)). Without `instance`, the global `runtime.mode` applies.

## Complete Examples

The examples show real output for a file that starts with the `testy()` call. TestyTarget nodes also carry `absLoc` and `babelExpr`, omitted here. The TestyScripts are shown as generated for an unbound callee (e.g. with the plugin option `includeImports: false`); when `testy` is imported, the plugin appends `instance: testy`.

### Example 1: Regular Expression

Source:

```typescript
testy(userAge > minAge)
  .msg("User age #{age} must be at least #{required}")
  .with("age", user.profile.age)
  .with("required", config.minAge);
```

#### TestyTarget Format

```typescript
const testyTarget: TestyTarget = {
  validation: {
    code: "userAge > minAge",
    loc: [1, 6],
    isContextArrow: false,
    nodes: {
      1: {
        code: "userAge > minAge",
        parent: null,
        nodeType: "BinaryExpression",
        meta: { operator: ">" }
      },
      2: {
        code: "userAge",
        parent: 1,
        loc: [0, 7],
        nodeType: "Identifier",
        meta: {}
      },
      3: {
        code: "minAge",
        parent: 1,
        loc: [10, 6],
        nodeType: "Identifier",
        meta: {}
      }
    }
  },
  
  msg: {
    template: "User age #{age} must be at least #{required}",
    loc: [2, 7]
  },
  
  with: [
    {
      name: "age",
      code: "user.profile.age",
      loc: [3, 15],
      isContextArrow: false,
      nodes: {
        4: {
          code: "user.profile.age",
          parent: null,
          nodeType: "MemberExpression",
          meta: { computed: false, property: "age" }
        },
        5: {
          code: "user.profile",
          parent: 4,
          loc: [0, 12],
          nodeType: "MemberExpression",
          meta: { computed: false, property: "profile" }
        },
        6: {
          code: "user",
          parent: 5,
          loc: [0, 4],
          nodeType: "Identifier",
          meta: {}
        }
      }
    },
    {
      name: "required",
      code: "config.minAge",
      loc: [4, 20],
      isContextArrow: false,
      nodes: {
        7: {
          code: "config.minAge",
          parent: null,
          nodeType: "MemberExpression",
          meta: { computed: false, property: "minAge" }
        },
        8: {
          code: "config",
          parent: 7,
          loc: [0, 6],
          nodeType: "Identifier",
          meta: {}
        }
      }
    }
  ]
};
```

#### TestyScript Format (Optimized)

```typescript
const testyScript: TestyScript = {
  testy: {
    code: "userAge > minAge",
    loc: [1, 6],
    nodes: {
      1: [null, null, (ctx, res) => res[2] > res[3]],
      2: [1, [0, 7], (ctx, res) => userAge],
      3: [1, [10, 6], (ctx, res) => minAge]
    }
  },
  
  with: [
    {
      name: "age",
      code: "user.profile.age",
      loc: [3, 15],
      nodes: {
        4: [null, null, (ctx, res) => res[5].age],
        5: [4, [0, 12], (ctx, res) => res[6].profile],
        6: [5, [0, 4], (ctx, res) => user]
      }
    },
    {
      name: "required",
      code: "config.minAge",
      loc: [4, 20],
      nodes: {
        7: [null, null, (ctx, res) => res[8].minAge],
        8: [7, [0, 6], (ctx, res) => config]
      }
    }
  ],

  msg: {
    template: "User age #{age} must be at least #{required}",
    loc: [2, 7]
  }
};
```

### Example 2: Context Arrow Function

Source:

```typescript
testy(ctx => ctx.userAge > ctx.minAge)
  .msg("User age #{age} must be at least #{required}")
  .with("age", ctx => ctx.user.profile.age)
  .with("required", 18);
```

For context arrows, `code` holds only the arrow body. The `ctx` parameter is an ordinary `Identifier` node (evaluated to the context object), so `ctx.userAge` is a member node whose object child is a `ctx` node.

#### TestyTarget Format

```typescript
const testyTarget: TestyTarget = {
  validation: {
    code: "ctx.userAge > ctx.minAge",
    loc: [1, 6],
    isContextArrow: true,
    nodes: {
      1: {
        code: "ctx.userAge > ctx.minAge",
        parent: null,
        nodeType: "BinaryExpression",
        meta: { operator: ">" }
      },
      2: {
        code: "ctx.userAge",
        parent: 1,
        loc: [0, 11],
        nodeType: "MemberExpression",
        meta: { computed: false, property: "userAge" }
      },
      3: {
        code: "ctx",
        parent: 2,
        loc: [0, 3],
        nodeType: "Identifier",
        meta: {}
      },
      4: {
        code: "ctx.minAge",
        parent: 1,
        loc: [14, 10],
        nodeType: "MemberExpression",
        meta: { computed: false, property: "minAge" }
      },
      5: {
        code: "ctx",
        parent: 4,
        loc: [14, 3],
        nodeType: "Identifier",
        meta: {}
      }
    }
  },
  
  msg: {
    template: "User age #{age} must be at least #{required}",
    loc: [2, 7]
  },
  
  with: [
    {
      name: "age",
      code: "ctx.user.profile.age",
      loc: [3, 15],
      isContextArrow: true,
      nodes: {
        6: {
          code: "ctx.user.profile.age",
          parent: null,
          nodeType: "MemberExpression",
          meta: { computed: false, property: "age" }
        },
        7: {
          code: "ctx.user.profile",
          parent: 6,
          loc: [0, 16],
          nodeType: "MemberExpression",
          meta: { computed: false, property: "profile" }
        },
        8: {
          code: "ctx.user",
          parent: 7,
          loc: [0, 8],
          nodeType: "MemberExpression",
          meta: { computed: false, property: "user" }
        },
        9: {
          code: "ctx",
          parent: 8,
          loc: [0, 3],
          nodeType: "Identifier",
          meta: {}
        }
      }
    },
    {
      name: "required",
      code: "18",
      loc: [4, 20],
      isContextArrow: false,
      nodes: {
        10: {
          code: "18",
          parent: null,
          nodeType: "NumericLiteral",
          meta: {}
        }
      }
    }
  ]
};
```

#### TestyScript Format (Optimized)

```typescript
const testyScript: TestyScript = {
  testy: {
    code: "ctx.userAge > ctx.minAge",
    loc: [1, 6],
    nodes: {
      1: [null, null, (ctx, res) => res[2] > res[4]],
      2: [1, [0, 11], (ctx, res) => res[3].userAge],
      3: [2, [0, 3], (ctx, res) => ctx],
      4: [1, [14, 10], (ctx, res) => res[5].minAge],
      5: [4, [14, 3], (ctx, res) => ctx]
    }
  },
  
  with: [
    {
      name: "age",
      code: "ctx.user.profile.age",
      loc: [3, 15],
      nodes: {
        // The ctx node returns the context object; the chain is walked via res[...]
        6: [null, null, (ctx, res) => res[7].age],
        7: [6, [0, 16], (ctx, res) => res[8].profile],
        8: [7, [0, 8], (ctx, res) => res[9].user],
        9: [8, [0, 3], (ctx, res) => ctx]
      }
    },
    {
      name: "required",
      code: "18",
      loc: [4, 20],
      nodes: {
        10: [null, null, (ctx, res) => 18]
      }
    }
  ],

  msg: {
    template: "User age #{age} must be at least #{required}",
    loc: [2, 7]
  }
};
```

## See Also

- [Transformation Architecture](./testy-transformation-architecture.md)
- [TestyDSL Parser](./testy-dsl-parser.md)
- [Expression Node Generator](./testy-expression-node-generator.md)
- [Testy Target Builder](./testy-target-builder.md)
- [Testy Target Schema Examples](./testy-target-schema-examples.md)
- [Runtime Expression Verification](./testy-target-validation.md)
