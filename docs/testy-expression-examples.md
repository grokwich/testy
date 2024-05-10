# Testy: Expression Examples

This document shows examples of how expressions are processed through each layer of the system.

## Basic Expressions

### Binary Expression

Original code:
```typescript
verify(x > 5);
```

Processing steps:

1. **Chain Building Layer**
```typescript
const builder = new VerifyChainBuilder(
  'x > 5',
  { line: 1, column: 1 }
);
```

2. **Expression Building Layer**
```typescript
// Build AST nodes
const nodes = {
  n1: { code: 'x', dependencies: [] },
  n2: { code: '5', dependencies: [] },
  n3: { code: 'x > 5', dependencies: ['n1', 'n2'] }
};

// Generate evaluator
const evaluator = ctx => (ctx.x !== undefined ? ctx.x : x) > 5;
```

3. **Final Structure**
```typescript
{
  chain: {
    expression: {
      code: 'x > 5',
      location: { line: 1, column: 1 }
    },
    withValues: []
  },
  evaluators: {
    main: evaluator,
    withExpressions: []
  },
  ast: {
    code: 'x > 5',
    nodes,
    rootNode: 'n3',
    evalOrder: ['n1', 'n2', 'n3']
  }
}
```

## Member Expressions

### Simple Member Access

Original code:
```typescript
verify(user.age >= minAge);
```

Processing steps:

1. **Chain Building Layer**
```typescript
const builder = new VerifyChainBuilder(
  'user.age >= minAge',
  { line: 1, column: 1 }
);
```

2. **Expression Building Layer**
```typescript
// Build AST nodes
const nodes = {
  n1: { code: 'user', dependencies: [] },
  n2: { code: 'user.age', dependencies: ['n1'] },
  n3: { code: 'minAge', dependencies: [] },
  n4: { code: 'user.age >= minAge', dependencies: ['n2', 'n3'] }
};

// Generate evaluator
const evaluator = ctx => {
  const userValue = ctx.user !== undefined ? ctx.user : user;
  const ageValue = userValue?.age;
  const minAgeValue = ctx.minAge !== undefined ? ctx.minAge : minAge;
  return ageValue >= minAgeValue;
};
```

### Nested Member Access

Original code:
```typescript
verify(user.profile.age >= minAge)
  .with('age', user.profile.age)
  .with('required', config.minAge);
```

Processing steps:

1. **Chain Building Layer**
```typescript
const builder = new VerifyChainBuilder(
  'user.profile.age >= minAge',
  { line: 1, column: 1 }
);

builder
  .with('age', 'user.profile.age', { line: 2, column: 1 })
  .with('required', 'config.minAge', { line: 3, column: 1 });
```

2. **Expression Building Layer**
```typescript
// Build AST nodes for main expression
const mainNodes = {
  n1: { code: 'user', dependencies: [] },
  n2: { code: 'user.profile', dependencies: ['n1'] },
  n3: { code: 'user.profile.age', dependencies: ['n2'] },
  n4: { code: 'minAge', dependencies: [] },
  n5: { code: 'user.profile.age >= minAge', dependencies: ['n3', 'n4'] }
};

// Build AST nodes for with expressions
const withNodes = {
  age: {
    n1: { code: 'user', dependencies: [] },
    n2: { code: 'user.profile', dependencies: ['n1'] },
    n3: { code: 'user.profile.age', dependencies: ['n2'] }
  },
  required: {
    n1: { code: 'config', dependencies: [] },
    n2: { code: 'config.minAge', dependencies: ['n1'] }
  }
};

// Generate evaluators
const mainEvaluator = ctx => {
  const userValue = ctx.user !== undefined ? ctx.user : user;
  const ageValue = userValue?.profile?.age;
  const minAgeValue = ctx.minAge !== undefined ? ctx.minAge : minAge;
  return ageValue >= minAgeValue;
};

const withEvaluators = {
  age: ctx => {
    const userValue = ctx.user !== undefined ? ctx.user : user;
    return userValue?.profile?.age;
  },
  required: ctx => {
    const configValue = ctx.config !== undefined ? ctx.config : config;
    return configValue?.minAge;
  }
};
```

## Call Expressions

### Simple Function Call

Original code:
```typescript
verify(getData() > threshold);
```

Processing steps:

1. **Chain Building Layer**
```typescript
const builder = new VerifyChainBuilder(
  'getData() > threshold',
  { line: 1, column: 1 }
);
```

2. **Expression Building Layer**
```typescript
// Build AST nodes
const nodes = {
  n1: { code: 'getData()', dependencies: [] },
  n2: { code: 'threshold', dependencies: [] },
  n3: { code: 'getData() > threshold', dependencies: ['n1', 'n2'] }
};

// Generate evaluator
const evaluator = ctx => {
  const value = getData();
  const thresholdValue = ctx.threshold !== undefined ? ctx.threshold : threshold;
  return value > thresholdValue;
};
```

### Async Function Call

Original code:
```typescript
verify(response.status === 200)
  .with('response', await fetch('/api'));
```

Processing steps:

1. **Chain Building Layer**
```typescript
const builder = new VerifyChainBuilder(
  'response.status === 200',
  { line: 1, column: 1 }
);

builder.with('response', 'await fetch(\'/api\')', { line: 2, column: 1 });
```

2. **Expression Building Layer**
```typescript
// Build AST nodes
const mainNodes = {
  n1: { code: 'response', dependencies: [] },
  n2: { code: 'response.status', dependencies: ['n1'] },
  n3: { code: '200', dependencies: [] },
  n4: { code: 'response.status === 200', dependencies: ['n2', 'n3'] }
};

const withNodes = {
  response: {
    n1: { code: 'await fetch(\'/api\')', dependencies: [] }
  }
};

// Generate evaluators
const mainEvaluator = ctx => {
  const responseValue = ctx.response !== undefined ? ctx.response : response;
  return responseValue?.status === 200;
};

const withEvaluators = {
  response: async ctx => {
    return await fetch('/api');
  }
};
```

## Error Cases

### Null Reference

Original code:
```typescript
verify(user.profile.age >= minAge);
```

When `user` is null:
```typescript
// Error trace
FAILED: Cannot read property 'profile' of null
at /src/user/validate.ts:42:8
Expression: user.profile.age >= minAge
Steps:
1. user → null
2. user.profile → ✗ TypeError: Cannot read property 'profile' of null
```

### Invalid Syntax

Original code:
```typescript
verify(x >);  // Missing right operand
```

Build error:
```typescript
SyntaxError: Expected expression after '>' operator
  at /src/validate.ts:42:8
```

### Type Error

Original code:
```typescript
verify(user + 5);  // Invalid operation
```

Build error:
```typescript
TypeError: Cannot add object and number
  at /src/validate.ts:42:8
```

## Performance Examples

### Node Reuse

Original code:
```typescript
verify(user.age >= minAge)
  .with('age', user.profile.age);
```

Node sharing:
```typescript
// 'user' node is shared between expressions
const nodes = {
  n1: { code: 'user', dependencies: [] },  // Shared node
  n2: { code: 'user.age', dependencies: ['n1'] },
  n3: { code: 'minAge', dependencies: [] },
  n4: { code: 'user.age >= minAge', dependencies: ['n2', 'n3'] }
};

const withNodes = {
  age: {
    n1: { code: 'user', dependencies: [] },  // References same node
    n2: { code: 'user.profile', dependencies: ['n1'] },
    n3: { code: 'user.profile.age', dependencies: ['n2'] }
  }
};
```

### Evaluator Caching

```typescript
// First use
const evaluator1 = expressionBuilder.buildEvaluator('x > 5');

// Second use - returns cached evaluator
const evaluator2 = expressionBuilder.buildEvaluator('x > 5');

// evaluator1 === evaluator2 (same instance)
```

### Lazy Evaluation

```typescript
verify(x > 0)
  .with('unused', expensiveOperation());

// If x > 0, expensiveOperation() is never called
// because the 'unused' value isn't needed
```

## Future Expression Types

### Template Literals

```typescript
verify(`${user.name} is valid`);

// Nodes:
{
  n1: { code: 'user', dependencies: [] },
  n2: { code: 'user.name', dependencies: ['n1'] },
  n3: { code: '`${user.name} is valid`', dependencies: ['n2'] }
}
```

### Pattern Matching

```typescript
verify({ age } = user);

// Nodes:
{
  n1: { code: 'user', dependencies: [] },
  n2: { code: '{ age } = user', dependencies: ['n1'] }
}
```

### Custom Operators

```typescript
verify(age in 18..65);

// Nodes:
{
  n1: { code: 'age', dependencies: [] },
  n2: { code: '18..65', dependencies: [] },
  n3: { code: 'age in 18..65', dependencies: ['n1', 'n2'] }
}
