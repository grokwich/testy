# validation: Testy Target Schema

## Overview

The TestyTarget is the core data structure that represents a complete testy DSL. It combines the validation expression, message template, and associated expressions into a single, optimized structure for runtime evaluation.

## Schema Definition

```typescript
interface TestyTarget {
  // Main validation expression
  validation: {
    code: string;              // Source code of expression
    loc: [number, number];     // [line, column]
    nodes: ExprNodes;          // Expression nodes with evaluators
    isContextArrow: boolean;   // Whether this is a context arrow function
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
    nodes: ExprNodes;         // Expression nodes with evaluators
    isContextArrow: boolean;  // Whether this is a context arrow function
  }>;
  
  // Runtime options
  enabled?: boolean;          // Whether validation is enabled
}

// Expression node structure
interface ExprNode {
  code: string;              // Source code for this node
  parent: number | null;     // Parent node ID or null for root
  eval: (ctx: any, res: any) => any;  // Node evaluator function
  
  // Enhanced node metadata (added in recent optimizations)
  loc?: [number, number];    // Source location as [start_index, length]
  nodeType: string;          // Type of the AST node
  meta: {                    // Node-specific metadata
    operator?: string;       // For binary/logical expressions
    property?: string;       // For member expressions
    // Additional metadata based on node type
  };
}

// Node collection type
type ExprNodes = Record<number, ExprNode>;
```

## TestyScript: Optimized Runtime Format

For runtime efficiency, TestyTarget is transformed into a more compact TestyScript format:

```typescript
interface TestyScript {
  // Main validation expression (renamed from 'validation' to 'testy')
  testy: {
    code: string;              // Source code of expression
    loc: [number, number];     // [line, column]
    nodes: TestyScriptNodes;   // Expression nodes in tuple format
    isContextArrow: boolean;   // Whether this is a context arrow function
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
    nodes: TestyScriptNodes;  // Expression nodes in tuple format
    isContextArrow: boolean;  // Whether this is a context arrow function
  }>;
  
  // Runtime options
  enabled?: boolean;          // Whether validation is enabled
}

// Compact tuple representation of an expression node
// [parent, loc, eval]
type TestyScriptNode = [
  number | null,                      // Parent node ID or null for root
  [number, number] | null,            // Source location or null
  (ctx: any, res: Record<number, any>) => any  // Evaluator function
];

// Node collection type using tuple format
type TestyScriptNodes = Record<number, TestyScriptNode>;
```

## Schema Components

### 1. Testy Target

The main validation expression:

```typescript
{
  validation: {
    code: "userAge > minAge",
    loc: [1, 7],
    nodes: {
      "0": {
        code: "userAge",
        parent: 2,
        nodeType: "Identifier",
        meta: {},
        eval: (ctx, res) => ctx.userAge !== undefined ? ctx.userAge : userAge
      },
      "1": {
        code: "minAge",
        parent: 2,
        nodeType: "Identifier",
        meta: {},
        eval: (ctx, res) => ctx.minAge !== undefined ? ctx.minAge : minAge
      },
      "2": {
        code: "userAge > minAge",
        parent: null,
        nodeType: "BinaryExpression",
        meta: { operator: ">" },
        eval: (ctx, res) => res[0] > res[1]
      }
    }
  }
}
```

### 2. TestyScript Format

The same validation in the optimized TestyScript format:

```typescript
{
  testy: {
    code: "userAge > minAge",
    loc: [1, 7],
    nodes: {
      "0": [2, [0, 7], (ctx, res) => ctx.userAge !== undefined ? ctx.userAge : userAge],
      "1": [2, [10, 6], (ctx, res) => ctx.minAge !== undefined ? ctx.minAge : minAge],
      "2": [null, null, (ctx, res) => res[0] > res[1]]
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
    loc: [2, 3]
  }
}
```

### 4. With Expressions

Associated expressions that provide context values:

```typescript
{
  with: [
    {
      name: "age",
      code: "user.profile.age",
      loc: [3, 3],
      nodes: {
        "0": {
          code: "user",
          parent: 1,
          nodeType: "Identifier",
          meta: {},
          eval: (ctx, res) => ctx.user !== undefined ? ctx.user : user
        },
        "1": {
          code: "user.profile",
          parent: 2,
          nodeType: "MemberExpression",
          meta: { property: "profile" },
          eval: (ctx, res) => res[0].profile
        },
        "2": {
          code: "user.profile.age",
          parent: null,
          nodeType: "MemberExpression",
          meta: { property: "age" },
          eval: (ctx, res) => res[1].age
        }
      }
    }
  ]
}
```

## Expression Node Structure

### 1. Node Properties

- `code`: Original source code for debugging
- `parent`: Parent node ID for evaluation order
- `eval`: Evaluator function that computes node value
- `nodeType`: Type of the AST node (e.g., "BinaryExpression", "Identifier")
- `meta`: Node-specific metadata based on node type
- `loc`: Optional source location as [start_index, length]

### 2. Node Types

1. **Leaf Nodes**
   ```typescript
   {
     code: "x",
     parent: 1,
     nodeType: "Identifier",
     meta: {},
     eval: (ctx, res) => ctx.x !== undefined ? ctx.x : x
   }
   ```

2. **Member Access Nodes**
   ```typescript
   {
     code: "user.profile",
     parent: 2,
     nodeType: "MemberExpression",
     meta: { property: "profile" },
     eval: (ctx, res) => res[0].profile
   }
   ```

3. **Operation Nodes**
   ```typescript
   {
     code: "x > 5",
     parent: null,
     nodeType: "BinaryExpression",
     meta: { operator: ">" },
     eval: (ctx, res) => res[0] > res[1]
   }
   ```

## Source Locations

All source locations use [line, column] tuples:

```typescript
type SourceLocation = [number, number];  // [line, column]

// Example
loc: [1, 7]  // Line 1, column 7
```

## Runtime Options

Optional configuration flags:

```typescript
{
  enabled: true  // Whether validation is enabled
}
```

## Complete Examples

### Example 1: Regular Expression

#### TestyTarget Format

```typescript
const testyTarget: TestyTarget = {
  validation: {
    code: "userAge > minAge",
    loc: [1, 7],
    isContextArrow: false,
    nodes: {
      "0": {
        code: "userAge",
        parent: 2,
        nodeType: "Identifier",
        meta: {},
        eval: (ctx, res) => ctx.userAge !== undefined ? ctx.userAge : userAge
      },
      "1": {
        code: "minAge",
        parent: 2,
        nodeType: "Identifier",
        meta: {},
        eval: (ctx, res) => ctx.minAge !== undefined ? ctx.minAge : minAge
      },
      "2": {
        code: "userAge > minAge",
        parent: null,
        nodeType: "BinaryExpression",
        meta: { operator: ">" },
        eval: (ctx, res) => res[0] > res[1]
      }
    }
  },
  
  msg: {
    template: "User age #{age} must be at least #{required}",
    loc: [2, 3]
  },
  
  with: [
    {
      name: "age",
      code: "user.profile.age",
      loc: [3, 3],
      nodes: {
        "0": {
          code: "user",
          parent: 1,
          nodeType: "Identifier",
          meta: {},
          eval: (ctx, res) => ctx.user !== undefined ? ctx.user : user
        },
        "1": {
          code: "user.profile",
          parent: 2,
          nodeType: "MemberExpression",
          meta: { property: "profile" },
          eval: (ctx, res) => res[0].profile
        },
        "2": {
          code: "user.profile.age",
          parent: null,
          nodeType: "MemberExpression",
          meta: { property: "age" },
          eval: (ctx, res) => res[1].age
        }
      }
    },
    {
      name: "required",
      code: "config.minAge",
      loc: [4, 3],
      nodes: {
        "0": {
          code: "config",
          parent: 1,
          nodeType: "Identifier",
          meta: {},
          eval: (ctx, res) => ctx.config !== undefined ? ctx.config : config
        },
        "1": {
          code: "config.minAge",
          parent: null,
          nodeType: "MemberExpression",
          meta: { property: "minAge" },
          eval: (ctx, res) => res[0].minAge
        }
      }
    }
  ],
  
  enabled: true
};
```

#### TestyScript Format (Optimized)

```typescript
const testyScript: TestyScript = {
  testy: {
    code: "userAge > minAge",
    loc: [1, 7],
    isContextArrow: false,
    nodes: {
      "0": [2, [0, 7], (ctx, res) => ctx.userAge !== undefined ? ctx.userAge : userAge],
      "1": [2, [10, 6], (ctx, res) => ctx.minAge !== undefined ? ctx.minAge : minAge],
      "2": [null, null, (ctx, res) => res[0] > res[1]]
    }
  },
  
  msg: {
    template: "User age #{age} must be at least #{required}",
    loc: [2, 3]
  },
  
  with: [
    {
      name: "age",
      code: "user.profile.age",
      loc: [3, 3],
      isContextArrow: false,
      nodes: {
        "0": [1, [0, 4], (ctx, res) => ctx.user !== undefined ? ctx.user : user],
        "1": [2, [0, 12], (ctx, res) => res[0].profile],
        "2": [null, null, (ctx, res) => res[1].age]
      }
    },
    {
      name: "required",
      code: "config.minAge",
      loc: [4, 3],
      isContextArrow: false,
      nodes: {
        "0": [1, [0, 6], (ctx, res) => ctx.config !== undefined ? ctx.config : config],
        "1": [null, null, (ctx, res) => res[0].minAge]
      }
    }
  ],
  
  enabled: true
};
```

### Example 2: Context Arrow Function

#### TestyTarget Format

```typescript
const testyTarget: TestyTarget = {
  validation: {
    code: "ctx => ctx.userAge > ctx.minAge",
    loc: [1, 7],
    isContextArrow: true,
    nodes: {
      "0": {
        code: "ctx",
        parent: 1,
        nodeType: "Identifier",
        meta: {},
        eval: (ctx, res) => ctx
      },
      "1": {
        code: "ctx.userAge",
        parent: 3,
        nodeType: "MemberExpression",
        meta: { property: "userAge" },
        eval: (ctx, res) => ctx.userAge
      },
      "2": {
        code: "ctx.minAge",
        parent: 3,
        nodeType: "MemberExpression",
        meta: { property: "minAge" },
        eval: (ctx, res) => ctx.minAge
      },
      "3": {
        code: "ctx.userAge > ctx.minAge",
        parent: null,
        nodeType: "BinaryExpression",
        meta: { operator: ">" },
        eval: (ctx, res) => res[1] > res[2]
      }
    }
  },
  
  msg: {
    template: "User age #{age} must be at least #{required}",
    loc: [2, 3]
  },
  
  with: [
    {
      name: "age",
      code: "ctx => ctx.user.profile.age",
      loc: [3, 3],
      isContextArrow: true,
      nodes: {
        "0": {
          code: "ctx",
          parent: 1,
          nodeType: "Identifier",
          meta: {},
          eval: (ctx, res) => ctx
        },
        "1": {
          code: "ctx.user",
          parent: 2,
          nodeType: "MemberExpression",
          meta: { property: "user" },
          eval: (ctx, res) => ctx.user
        },
        "2": {
          code: "ctx.user.profile",
          parent: 3,
          nodeType: "MemberExpression",
          meta: { property: "profile" },
          eval: (ctx, res) => res[1].profile
        },
        "3": {
          code: "ctx.user.profile.age",
          parent: null,
          nodeType: "MemberExpression",
          meta: { property: "age" },
          eval: (ctx, res) => res[2].age
        }
      }
    },
    {
      name: "required",
      code: "18",
      loc: [4, 3],
      isContextArrow: false,
      nodes: {
        "0": {
          code: "18",
          parent: null,
          nodeType: "NumericLiteral",
          meta: { value: 18 },
          eval: (ctx, res) => 18
        }
      }
    }
  ],
  
  enabled: true
};
```

#### TestyScript Format (Optimized)

```typescript
const testyScript: TestyScript = {
  testy: {
    code: "ctx => ctx.userAge > ctx.minAge",
    loc: [1, 7],
    isContextArrow: true,
    nodes: {
      "0": [1, [0, 3], (ctx, res) => ctx],
      "1": [3, [7, 10], (ctx, res) => ctx.userAge],
      "2": [3, [20, 10], (ctx, res) => ctx.minAge],
      "3": [null, null, (ctx, res) => res[1] > res[2]]
    }
  },
  
  msg: {
    template: "User age #{age} must be at least #{required}",
    loc: [2, 3]
  },
  
  with: [
    {
      name: "age",
      code: "ctx => ctx.user.profile.age",
      loc: [3, 3],
      isContextArrow: true,
      nodes: {
        "0": [1, [0, 3], (ctx, res) => ctx],
        "1": [2, [7, 8], (ctx, res) => ctx.user],
        "2": [3, [7, 16], (ctx, res) => res[1].profile],
        "3": [null, null, (ctx, res) => res[2].age]
      }
    },
    {
      name: "required",
      code: "18",
      loc: [4, 3],
      isContextArrow: false,
      nodes: {
        "0": [null, null, (ctx, res) => 18]
      }
    }
  ],
  
  enabled: true
};
```

## See Also

- [Transformation Architecture](./testy-transformation-architecture.md)
- [TestyDSL Parser](./testy-dsl-parser.md)
- [Expression Node Generator](./testy-expression-node-generator.md)
- [Testy Target Builder](./testy-target-builder.md)
