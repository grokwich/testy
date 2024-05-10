# Testy: Expression Design

This document details the design of expression handling in the verification system.

## Overview

Expressions are processed through multiple layers:

1. **Parsing Layer** - Initial AST creation from source code
2. **Expression Building Layer** - Converting expressions to nodes and evaluators
3. **Runtime Layer** - Evaluating expressions with context

## Expression Types

The system handles these expression types:

```typescript
type Expression =
  | BinaryExpression   // x > 5, user.age >= minAge
  | MemberExpression   // user.profile.age
  | Identifier        // x, user, minAge
  | Literal          // 5, "hello", true
  | CallExpression   // getData(), fetch('/api')
  | AwaitExpression // await fetch('/api')
```

## Expression Building Layer

### AST Node Building

Each expression is converted into a set of nodes with dependencies:

```typescript
interface ExpressionNode {
  code: string;
  dependencies: string[];
}

type NodeMap = Record<string, ExpressionNode>;
```

Example transformation:
```typescript
// Expression: user.profile.age >= minAge

// Becomes:
{
  "n1": {
    code: "user",
    dependencies: []
  },
  "n2": {
    code: "user.profile",
    dependencies: ["n1"]
  },
  "n3": {
    code: "user.profile.age",
    dependencies: ["n2"]
  },
  "n4": {
    code: "minAge",
    dependencies: []
  },
  "n5": {
    code: "user.profile.age >= minAge",
    dependencies: ["n3", "n4"]
  }
}
```

### Evaluator Generation

Each expression gets an evaluator function:

```typescript
type Evaluator = (context: Record<string, any>) => any;

interface EvaluatorOptions {
  useContext?: boolean;    // Whether to check context first
  nullSafe?: boolean;      // Whether to use optional chaining
  async?: boolean;         // Whether to handle promises
}
```

Example evaluators:
```typescript
// For: user.profile.age
function evaluate(context) {
  const userValue = context.user !== undefined ? context.user : user;
  return userValue?.profile?.age;
}

// For: x > 5
function evaluate(context) {
  const xValue = context.x !== undefined ? context.x : x;
  return xValue > 5;
}

// For: await fetch('/api')
async function evaluate(context) {
  return await fetch('/api');
}
```

## Expression Processing Pipeline

### 1. Parse Expression
```typescript
const ast = parse('user.age >= minAge');
// Produces Babel AST
```

### 2. Build Nodes
```typescript
const nodes = expressionBuilder.buildNodes(ast);
// Produces dependency graph
```

### 3. Generate Evaluator
```typescript
const evaluator = expressionBuilder.buildEvaluator(ast);
// Produces evaluator function
```

### 4. Runtime Evaluation
```typescript
const result = evaluator({
  user: { age: 25 },
  minAge: 18
});
// Produces actual value
```

## Expression Context

Expressions can access values from multiple sources:

1. **With Values**: From with() expressions
```typescript
verify(x > threshold)
  .with('threshold', config.minValue);
// threshold comes from with expression
```

2. **Current Scope**: From the surrounding code
```typescript
const x = 5;
verify(x > 0);
// x comes from current scope
```

3. **Provided Context**: From verification context
```typescript
_testy_verify(input, {
  user: { age: 25 },
  config: { minAge: 18 }
});
// values come from provided context
```

## Expression Dependencies

Dependencies are tracked for:

1. **Evaluation Order**
```typescript
// For: user.profile.age >= minAge
const evalOrder = ['n1', 'n2', 'n3', 'n4', 'n5'];
// Ensures correct evaluation sequence
```

2. **Error Reporting**
```typescript
// If user is null:
FAILED: Cannot read property 'profile' of null
Steps:
1. user → null
2. user.profile → ✗ TypeError
```

3. **Visualization**
```mermaid
graph TD
    A[user] --> B[user.profile]
    B --> C[user.profile.age]
    D[minAge] --> E[user.profile.age >= minAge]
    C --> E
```

## Expression Safety

The system ensures safe expression evaluation:

1. **Null Safety**
```typescript
// Code: user.profile.age
const evaluator = buildEvaluator('user.profile.age', {
  nullSafe: true
});

// Generates:
ctx => ctx.user?.profile?.age
```

2. **Context Resolution**
```typescript
// Code: x > 5
const evaluator = buildEvaluator('x > 5', {
  useContext: true
});

// Generates:
ctx => (ctx.x !== undefined ? ctx.x : x) > 5
```

3. **Async Handling**
```typescript
// Code: await fetch('/api')
const evaluator = buildEvaluator('await fetch("/api")', {
  async: true
});

// Generates:
async ctx => await fetch('/api')
```

## Expression Validation

Expressions are validated at multiple points:

1. **Parse Time**
```typescript
// Invalid syntax
verify(x >);  // Throws SyntaxError
```

2. **Build Time**
```typescript
// Invalid operation
verify(user + 5);  // Throws TypeError
```

3. **Runtime**
```typescript
// Invalid access
verify(user.profile.age);  // Throws if user is null
```

## Performance Considerations

1. **Node Reuse**
```typescript
// Expressions with common parts share nodes
verify(user.age > minAge)
  .with('age', user.profile.age);
// 'user' node is shared
```

2. **Evaluator Caching**
```typescript
// Evaluators are cached by expression
const evaluator = getEvaluator('x > 5');
// Same evaluator reused for identical expressions
```

3. **Lazy Evaluation**
```typescript
// With expressions only evaluated if needed
verify(x > 0)
  .with('unused', expensiveOperation());
// expensiveOperation() not called if x > 0
```

## Future Extensions

The expression system is designed for extension:

1. **New Expression Types**
```typescript
// Template literals
verify(`${user.name} is valid`);

// Array/object patterns
verify({ age } = user);
```

2. **Custom Operators**
```typescript
// Range operator
verify(age in 18..65);

// Type operators
verify(user is Admin);
```

3. **Expression Transforms**
```typescript
// Auto-conversion
verify(age).toNumber().between(18, 65);

// Validation chains
verify(email).isEmail().notEmpty();
```

See `testy-expression-examples.md` for detailed usage examples.
