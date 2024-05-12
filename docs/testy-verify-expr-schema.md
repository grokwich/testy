# Testy: Verify Expression Schema

## Overview

The VerifyExpression is the core data structure that represents a complete verification chain. It combines the verification expression, message template, and associated expressions into a single, optimized structure for runtime evaluation.

## Schema Definition

```typescript
interface VerifyExpression {
  // Main verification expression
  verify: {
    code: string;              // Source code of expression
    loc: [number, number];     // [line, column]
    nodes: ExprNodes;          // Expression nodes with evaluators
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
  }>;
  
  // Runtime options
  enabled?: boolean;          // Whether verification is enabled
}

// Expression node structure
interface ExprNode {
  code: string;              // Source code for this node
  parent: number | null;     // Parent node ID or null for root
  eval: (ctx: any, res: any) => any;  // Node evaluator function
}

// Node collection type
type ExprNodes = Record<number, ExprNode>;
```

## Schema Components

### 1. Verify Expression

The main verification expression:

```typescript
{
  verify: {
    code: "userAge > minAge",
    loc: [1, 7],
    nodes: {
      "0": {
        code: "userAge",
        parent: 2,
        eval: (ctx, res) => ctx.userAge !== undefined ? ctx.userAge : userAge
      },
      "1": {
        code: "minAge",
        parent: 2,
        eval: (ctx, res) => ctx.minAge !== undefined ? ctx.minAge : minAge
      },
      "2": {
        code: "userAge > minAge",
        parent: null,
        eval: (ctx, res) => res[0] > res[1]
      }
    }
  }
}
```

### 2. Message Template

Optional error message template:

```typescript
{
  msg: {
    template: "User age #{age} must be at least #{required}",
    loc: [2, 3]
  }
}
```

### 3. With Expressions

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
          eval: (ctx, res) => ctx.user !== undefined ? ctx.user : user
        },
        "1": {
          code: "user.profile",
          parent: 2,
          eval: (ctx, res) => propAccess(res[0], 'profile', 'user')
        },
        "2": {
          code: "user.profile.age",
          parent: null,
          eval: (ctx, res) => propAccess(res[1], 'age', 'user.profile')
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

### 2. Node Types

1. **Leaf Nodes**
   ```typescript
   {
     code: "x",
     parent: 1,
     eval: (ctx, res) => ctx.x !== undefined ? ctx.x : x
   }
   ```

2. **Member Access Nodes**
   ```typescript
   {
     code: "user.profile",
     parent: 2,
     eval: (ctx, res) => propAccess(res[0], 'profile', 'user')
   }
   ```

3. **Operation Nodes**
   ```typescript
   {
     code: "x > 5",
     parent: null,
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
  enabled: true  // Whether verification is enabled
}
```

## Complete Example

```typescript
const verifyExpr: VerifyExpression = {
  verify: {
    code: "userAge > minAge",
    loc: [1, 7],
    nodes: {
      "0": {
        code: "userAge",
        parent: 2,
        eval: (ctx, res) => ctx.userAge !== undefined ? ctx.userAge : userAge
      },
      "1": {
        code: "minAge",
        parent: 2,
        eval: (ctx, res) => ctx.minAge !== undefined ? ctx.minAge : minAge
      },
      "2": {
        code: "userAge > minAge",
        parent: null,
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
          eval: (ctx, res) => ctx.user !== undefined ? ctx.user : user
        },
        "1": {
          code: "user.profile",
          parent: 2,
          eval: (ctx, res) => propAccess(res[0], 'profile', 'user')
        },
        "2": {
          code: "user.profile.age",
          parent: null,
          eval: (ctx, res) => propAccess(res[1], 'age', 'user.profile')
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
          eval: (ctx, res) => ctx.config !== undefined ? ctx.config : config
        },
        "1": {
          code: "config.minAge",
          parent: null,
          eval: (ctx, res) => propAccess(res[0], 'minAge', 'config')
        }
      }
    }
  ],
  
  enabled: true
};
```

## See Also

- [Transformation Architecture](./testy-transformation-architecture.md)
- [Source Chain Parser](./testy-source-chain-parser.md)
- [Expression Node Generator](./testy-expression-node-generator.md)
- [Verify Expression Builder](./testy-verify-expression-builder.md)
