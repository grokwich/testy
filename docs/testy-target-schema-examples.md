# validation: Testy Target Schema Examples

This document provides examples of the structures generated for various validation scenarios.

The "Generated structure" blocks show the **TestyScript** that the Babel plugin emits as the argument of `__testy_validate(...)`, because evaluator functions only exist in that form. The corresponding TestyTarget (Layer 4) has the same node IDs, parents and `loc` values (the root's `loc` is omitted rather than `null`), but uses `validation` instead of `testy`, keeps `isContextArrow`, and stores each node as an `ExprNode` object (`code`, `parent`, `loc`, `nodeType`, `meta`, plus the build-time `absLoc` and `babelExpr`) instead of a `[parent, loc, eval]` tuple. See [Testy Target Schema](./testy-target-schema.md).

The structures are real plugin output for an unbound callee (e.g. with the plugin option `includeImports: false`). When `testy` is imported, the plugin also appends `instance: testy`.

Locations: `loc` on an expression is `[line, column]` (1-based line, 0-based column) of the DSL argument; `loc` in a node tuple is `[start_index, length]` within the expression, and `null` for the root.

## Basic Examples

### 1. Simple Comparison

Original code:
```typescript
testy(x > 5);
```

Generated structure:
```typescript
{
  testy: {
    code: "x > 5",
    loc: [1, 6],
    nodes: {
      1: [null, null, (ctx, res) => res[2] > res[3]],
      2: [1, [0, 1], (ctx, res) => x],
      3: [1, [4, 1], (ctx, res) => 5]
    }
  },
  with: []
}
```

### 2. With Message

Original code:
```typescript
testy(x > 5)
  .msg('Value must be greater than 5');
```

Generated structure:
```typescript
{
  testy: {
    code: "x > 5",
    loc: [1, 6],
    nodes: {
      1: [null, null, (ctx, res) => res[2] > res[3]],
      2: [1, [0, 1], (ctx, res) => x],
      3: [1, [4, 1], (ctx, res) => 5]
    }
  },
  with: [],
  msg: {
    template: "Value must be greater than 5",
    loc: [2, 7]
  }
}
```

## Member Access Examples

### 1. Simple Member Access

Original code:
```typescript
testy(user.age >= minAge);
```

Generated structure:
```typescript
{
  testy: {
    code: "user.age >= minAge",
    loc: [1, 6],
    nodes: {
      1: [null, null, (ctx, res) => res[2] >= res[4]],
      2: [1, [0, 8], (ctx, res) => res[3].age],
      3: [2, [0, 4], (ctx, res) => user],
      4: [1, [12, 6], (ctx, res) => minAge]
    }
  },
  with: []
}
```

### 2. Nested Member Access

Original code:
```typescript
testy(user.profile.age >= minAge)
  .msg('User age #{age} must be at least #{required}')
  .with('age', user.profile.age)
  .with('required', config.minAge);
```

Generated structure:
```typescript
{
  testy: {
    code: "user.profile.age >= minAge",
    loc: [1, 6],
    nodes: {
      1: [null, null, (ctx, res) => res[2] >= res[5]],
      2: [1, [0, 16], (ctx, res) => res[3].age],
      3: [2, [0, 12], (ctx, res) => res[4].profile],
      4: [3, [0, 4], (ctx, res) => user],
      5: [1, [20, 6], (ctx, res) => minAge]
    }
  },
  with: [
    {
      name: "age",
      code: "user.profile.age",
      loc: [3, 15],
      nodes: {
        6: [null, null, (ctx, res) => res[7].age],
        7: [6, [0, 12], (ctx, res) => res[8].profile],
        8: [7, [0, 4], (ctx, res) => user]
      }
    },
    {
      name: "required",
      code: "config.minAge",
      loc: [4, 20],
      nodes: {
        9: [null, null, (ctx, res) => res[10].minAge],
        10: [9, [0, 6], (ctx, res) => config]
      }
    }
  ],
  msg: {
    template: "User age #{age} must be at least #{required}",
    loc: [2, 7]
  }
}
```

Node IDs are unique across the whole chain: the with() expressions continue numbering after the validation expression.

## Function Call Examples

### 1. Simple Function Call

Original code:
```typescript
testy(getData() > threshold);
```

Generated structure:
```typescript
{
  testy: {
    code: "getData() > threshold",
    loc: [1, 6],
    nodes: {
      1: [null, null, (ctx, res) => res[2] > res[4]],
      2: [1, [0, 9], (ctx, res) => res[3]()],
      3: [2, [0, 7], (ctx, res) => getData],
      4: [1, [12, 9], (ctx, res) => threshold]
    }
  },
  with: []
}
```

### 2. Method Call

Original code:
```typescript
testy(items.includes(x));
```

Generated structure:
```typescript
{
  testy: {
    code: "items.includes(x)",
    loc: [1, 6],
    nodes: {
      1: [null, null, (ctx, res) => res[2].call(res[3], res[4])],  // callee node called with the object node as `this`
      2: [1, [0, 14], (ctx, res) => res[3].includes],
      3: [2, [0, 5], (ctx, res) => items],
      4: [1, [15, 1], (ctx, res) => x]
    }
  },
  with: []
}
```

### 3. Async Function Call (planned)

Original code:
```typescript
async function check() {
  testy(response.status === 200)
    .with('response', await fetch('/api'));
}
```

*Planned / not yet implemented*: `await` expressions inside the DSL are not evaluated (the `fetch` call is never made). The generated evaluator is synchronous and the `AwaitExpression` node gets an evaluator that throws at runtime, which `__testy_validate` surfaces as a `NodeEvaluationError` (`Failed to evaluate node 5`):

```typescript
{
  testy: {
    code: "response.status === 200",
    loc: [2, 8],
    nodes: {
      1: [null, null, (ctx, res) => res[2] === res[4]],
      2: [1, [0, 15], (ctx, res) => res[3].status],
      3: [2, [0, 8], (ctx, res) => response],
      4: [1, [20, 3], (ctx, res) => 200]
    }
  },
  with: [
    {
      name: "response",
      code: "await fetch('/api')",
      loc: [3, 22],
      nodes: {
        5: [null, null, (ctx, res) => (() => {
          throw new Error("Unsupported expression: [AwaitExpression]");
        })()]
      }
    }
  ]
}
```

Await the value before the testy() call and pass the variable instead (e.g. `const response = await fetch('/api'); testy(response.status === 200)`).

## Optimized Examples

The following optimizations are *planned / not yet implemented*. The structures below show what is generated today.

### 1. Node Reuse (planned)

Original code:
```typescript
testy(user.profile.age > user.profile.minAge);
```

Generated structure (no node reuse: `user.profile` is evaluated twice):
```typescript
{
  testy: {
    code: "user.profile.age > user.profile.minAge",
    loc: [1, 6],
    nodes: {
      1: [null, null, (ctx, res) => res[2] > res[5]],
      2: [1, [0, 16], (ctx, res) => res[3].age],
      3: [2, [0, 12], (ctx, res) => res[4].profile],
      4: [3, [0, 4], (ctx, res) => user],
      5: [1, [19, 19], (ctx, res) => res[6].minAge],
      6: [5, [19, 12], (ctx, res) => res[7].profile],
      7: [6, [19, 4], (ctx, res) => user]
    }
  },
  with: []
}
```

With node reuse, both member chains would share a single `user.profile` node.

### 2. Constant Folding (planned)

Original code:
```typescript
testy(1 + 2 > value);
```

Generated structure (no constant folding: `1 + 2` is computed at runtime from its literal children):
```typescript
{
  testy: {
    code: "1 + 2 > value",
    loc: [1, 6],
    nodes: {
      1: [null, null, (ctx, res) => res[2] > res[5]],
      2: [1, [0, 5], (ctx, res) => res[3] + res[4]],
      3: [2, [0, 1], (ctx, res) => 1],
      4: [2, [4, 1], (ctx, res) => 2],
      5: [1, [8, 5], (ctx, res) => value]
    }
  },
  with: []
}
```

With constant folding, node 2 would evaluate to `3` directly and nodes 3 and 4 would be dropped.

## See Also

- [Testy Target Schema](./testy-target-schema.md)
- [Expression Node Generator](./testy-expression-node-generator.md)
- [Testy Target Builder](./testy-target-builder.md)
