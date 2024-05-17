# validation: Testy Target Schema Examples

This document provides examples of the TestyTarget structure for various validation scenarios.

## Basic Examples

### 1. Simple Comparison

Original code:
```typescript
testy(x > 5);
```

Generated structure:
```typescript
{
  validation: {
    code: "x > 5",
    loc: [1, 7],
    nodes: {
      "0": {
        code: "x",
        parent: 2,
        eval: (ctx, res) => ctx.x !== undefined ? ctx.x : x
      },
      "1": {
        code: "5",
        parent: 2,
        eval: (ctx, res) => 5
      },
      "2": {
        code: "x > 5",
        parent: null,
        eval: (ctx, res) => res[0] > res[1]
      }
    }
  },
  with: [],
  enabled: true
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
  validation: {
    code: "x > 5",
    loc: [1, 7],
    nodes: {
      "0": {
        code: "x",
        parent: 2,
        eval: (ctx, res) => ctx.x !== undefined ? ctx.x : x
      },
      "1": {
        code: "5",
        parent: 2,
        eval: (ctx, res) => 5
      },
      "2": {
        code: "x > 5",
        parent: null,
        eval: (ctx, res) => res[0] > res[1]
      }
    }
  },
  msg: {
    template: "Value must be greater than 5",
    loc: [2, 3]
  },
  with: [],
  enabled: true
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
  validation: {
    code: "user.age >= minAge",
    loc: [1, 7],
    nodes: {
      "0": {
        code: "user",
        parent: 1,
        eval: (ctx, res) => ctx.user !== undefined ? ctx.user : user
      },
      "1": {
        code: "user.age",
        parent: 3,
        eval: (ctx, res) => propAccess(res[0], 'age', 'user')
      },
      "2": {
        code: "minAge",
        parent: 3,
        eval: (ctx, res) => ctx.minAge !== undefined ? ctx.minAge : minAge
      },
      "3": {
        code: "user.age >= minAge",
        parent: null,
        eval: (ctx, res) => res[1] >= res[2]
      }
    }
  },
  with: [],
  enabled: true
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
  validation: {
    code: "user.profile.age >= minAge",
    loc: [1, 7],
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
        parent: 4,
        eval: (ctx, res) => propAccess(res[1], 'age', 'user.profile')
      },
      "3": {
        code: "minAge",
        parent: 4,
        eval: (ctx, res) => ctx.minAge !== undefined ? ctx.minAge : minAge
      },
      "4": {
        code: "user.profile.age >= minAge",
        parent: null,
        eval: (ctx, res) => res[2] >= res[3]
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
}
```

## Function Call Examples

### 1. Simple Function Call

Original code:
```typescript
testy(getData() > threshold);
```

Generated structure:
```typescript
{
  validation: {
    code: "getData() > threshold",
    loc: [1, 7],
    nodes: {
      "0": {
        code: "getData",
        parent: 1,
        eval: (ctx, res) => ctx.getData !== undefined ? ctx.getData : getData
      },
      "1": {
        code: "getData()",
        parent: 3,
        eval: (ctx, res) => res[0]()
      },
      "2": {
        code: "threshold",
        parent: 3,
        eval: (ctx, res) => ctx.threshold !== undefined ? ctx.threshold : threshold
      },
      "3": {
        code: "getData() > threshold",
        parent: null,
        eval: (ctx, res) => res[1] > res[2]
      }
    }
  },
  with: [],
  enabled: true
}
```

### 2. Async Function Call

Original code:
```typescript
testy(response.status === 200)
  .with('response', await fetch('/api'));
```

Generated structure:
```typescript
{
  validation: {
    code: "response.status === 200",
    loc: [1, 7],
    nodes: {
      "0": {
        code: "response",
        parent: 1,
        eval: (ctx, res) => ctx.response !== undefined ? ctx.response : response
      },
      "1": {
        code: "response.status",
        parent: 3,
        eval: (ctx, res) => propAccess(res[0], 'status', 'response')
      },
      "2": {
        code: "200",
        parent: 3,
        eval: (ctx, res) => 200
      },
      "3": {
        code: "response.status === 200",
        parent: null,
        eval: (ctx, res) => res[1] === res[2]
      }
    }
  },
  with: [
    {
      name: "response",
      code: "await fetch('/api')",
      loc: [2, 3],
      nodes: {
        "0": {
          code: "await fetch('/api')",
          parent: null,
          eval: async (ctx, res) => await fetch('/api')
        }
      }
    }
  ],
  enabled: true
}
```

## Optimized Examples

### 1. Node Reuse

Original code:
```typescript
testy(user.profile.age > user.profile.minAge);
```

Generated structure (with node reuse):
```typescript
{
  validation: {
    code: "user.profile.age > user.profile.minAge",
    loc: [1, 7],
    nodes: {
      "0": {
        code: "user",
        parent: 1,
        eval: (ctx, res) => ctx.user !== undefined ? ctx.user : user
      },
      "1": {
        code: "user.profile",
        parent: null,  // Shared parent node
        eval: (ctx, res) => propAccess(res[0], 'profile', 'user')
      },
      "2": {
        code: "user.profile.age",
        parent: 4,
        eval: (ctx, res) => propAccess(res[1], 'age', 'user.profile')
      },
      "3": {
        code: "user.profile.minAge",
        parent: 4,
        eval: (ctx, res) => propAccess(res[1], 'minAge', 'user.profile')
      },
      "4": {
        code: "user.profile.age > user.profile.minAge",
        parent: null,
        eval: (ctx, res) => res[2] > res[3]
      }
    }
  },
  with: [],
  enabled: true
}
```

### 2. Constant Folding

Original code:
```typescript
testy(1 + 2 > value);
```

Generated structure (with constant folding):
```typescript
{
  validation: {
    code: "1 + 2 > value",
    loc: [1, 7],
    nodes: {
      "0": {
        code: "1 + 2",
        parent: 2,
        eval: (ctx, res) => 3  // Pre-computed
      },
      "1": {
        code: "value",
        parent: 2,
        eval: (ctx, res) => ctx.value !== undefined ? ctx.value : value
      },
      "2": {
        code: "1 + 2 > value",
        parent: null,
        eval: (ctx, res) => res[0] > res[1]
      }
    }
  },
  with: [],
  enabled: true
}
```

## See Also

- [Testy Target Schema](./testy-target-schema.md)
- [Expression Node Generator](./testy-expression-node-generator.md)
- [Testy Target Builder](./testy-testy-expression-builder.md)
