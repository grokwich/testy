# Testy: Chain Examples

This document shows examples of how verification chains are processed through each layer of the system.

## Basic Verification

### Original Code
```typescript
verify(x > 5);
```

### Chain Building Layer
```typescript
const builder = new VerifyChainBuilder(
  'x > 5',
  { line: 1, column: 7 }
);

const chainData = builder.toChainData();
```

### Expression Building Layer
```typescript
const mainAst = expressionBuilder.buildNodes('x > 5');
const mainEval = expressionBuilder.buildEvaluator('x > 5');
```

### Final Transformed Output
```typescript
_testy_verify({
  chain: {
    expression: {
      code: 'x > 5',
      location: { line: 1, column: 7 }
    },
    withValues: []
  },
  
  evaluators: {
    main: function(context) {
      const xValue = context.x !== undefined ? context.x : x;
      return xValue > 5;
    },
    withExpressions: []
  },
  
  ast: {
    code: 'x > 5',
    nodes: {
      "n1": {
        code: "x",
        dependencies: []
      },
      "n2": {
        code: "5",
        dependencies: []
      },
      "n3": {
        code: "x > 5",
        dependencies: ["n1", "n2"]
      }
    },
    rootNode: "n3",
    evalOrder: ["n1", "n2", "n3"]
  }
});
```

## With Message Template

### Original Code
```typescript
verify(user.age >= minAge)
  .msg('User age #{age} must be at least #{required}');
```

### Chain Building Layer
```typescript
const builder = new VerifyChainBuilder(
  'user.age >= minAge',
  { line: 1, column: 7 }
);

builder.msg(
  'User age #{age} must be at least #{required}',
  { line: 2, column: 4 }
);

const chainData = builder.toChainData();
```

### Expression Building Layer
```typescript
const mainAst = expressionBuilder.buildNodes('user.age >= minAge');
const mainEval = expressionBuilder.buildEvaluator('user.age >= minAge');
```

### Final Transformed Output
```typescript
_testy_verify({
  chain: {
    expression: {
      code: 'user.age >= minAge',
      location: { line: 1, column: 7 }
    },
    message: {
      template: 'User age #{age} must be at least #{required}',
      location: { line: 2, column: 4 }
    },
    withValues: []
  },
  
  evaluators: {
    main: function(context) {
      const userValue = context.user !== undefined ? context.user : user;
      const ageValue = userValue?.age;
      const minAgeValue = context.minAge !== undefined ? context.minAge : minAge;
      return ageValue >= minAgeValue;
    },
    withExpressions: []
  },
  
  ast: {
    code: 'user.age >= minAge',
    nodes: {
      "n1": {
        code: "user",
        dependencies: []
      },
      "n2": {
        code: "user.age",
        dependencies: ["n1"]
      },
      "n3": {
        code: "minAge",
        dependencies: []
      },
      "n4": {
        code: "user.age >= minAge",
        dependencies: ["n2", "n3"]
      }
    },
    rootNode: "n4",
    evalOrder: ["n1", "n2", "n3", "n4"]
  }
});
```

## With Expressions

### Original Code
```typescript
verify(user.age >= minAge)
  .with('age', user.profile.age)
  .with('required', config.minAge);
```

### Chain Building Layer
```typescript
const builder = new VerifyChainBuilder(
  'user.age >= minAge',
  { line: 1, column: 7 }
);

builder
  .with('age', 'user.profile.age', { line: 2, column: 4 })
  .with('required', 'config.minAge', { line: 3, column: 4 });

const chainData = builder.toChainData();
```

### Expression Building Layer
```typescript
// Main expression
const mainAst = expressionBuilder.buildNodes('user.age >= minAge');
const mainEval = expressionBuilder.buildEvaluator('user.age >= minAge');

// With expressions
const withAsts = [
  {
    name: 'age',
    ast: expressionBuilder.buildNodes('user.profile.age'),
    evaluator: expressionBuilder.buildEvaluator('user.profile.age')
  },
  {
    name: 'required',
    ast: expressionBuilder.buildNodes('config.minAge'),
    evaluator: expressionBuilder.buildEvaluator('config.minAge')
  }
];
```

### Final Transformed Output
```typescript
_testy_verify({
  chain: {
    expression: {
      code: 'user.age >= minAge',
      location: { line: 1, column: 7 }
    },
    withValues: [
      {
        name: 'age',
        code: 'user.profile.age',
        location: { line: 2, column: 4 }
      },
      {
        name: 'required',
        code: 'config.minAge',
        location: { line: 3, column: 4 }
      }
    ]
  },
  
  evaluators: {
    main: function(context) {
      const userValue = context.user !== undefined ? context.user : user;
      const ageValue = userValue?.age;
      const minAgeValue = context.minAge !== undefined ? context.minAge : minAge;
      return ageValue >= minAgeValue;
    },
    withExpressions: [
      {
        name: 'age',
        evaluate: function(context) {
          const userValue = user;
          return userValue?.profile?.age;
        }
      },
      {
        name: 'required',
        evaluate: function(context) {
          const configValue = config;
          return configValue?.minAge;
        }
      }
    ]
  },
  
  ast: {
    code: 'user.age >= minAge',
    nodes: {
      "n1": {
        code: "user",
        dependencies: []
      },
      "n2": {
        code: "user.age",
        dependencies: ["n1"]
      },
      "n3": {
        code: "minAge",
        dependencies: []
      },
      "n4": {
        code: "user.age >= minAge",
        dependencies: ["n2", "n3"]
      }
    },
    rootNode: "n4",
    evalOrder: ["n1", "n2", "n3", "n4"]
  }
});
```

## Error Handling

### Original Code
```typescript
verify(response.status === 200)
  .with('response', await fetch('/api/data'))
  .throws(NetworkError);
```

### Chain Building Layer
```typescript
const builder = new VerifyChainBuilder(
  'response.status === 200',
  { line: 1, column: 7 }
);

builder
  .with('response', 'await fetch(\'/api/data\')', { line: 2, column: 4 })
  .throws(NetworkError, { line: 3, column: 4 });

const chainData = builder.toChainData();
```

### Expression Building Layer
```typescript
// Main expression
const mainAst = expressionBuilder.buildNodes('response.status === 200');
const mainEval = expressionBuilder.buildEvaluator('response.status === 200');

// With expression
const withAsts = [
  {
    name: 'response',
    ast: expressionBuilder.buildNodes('await fetch(\'/api/data\')'),
    evaluator: expressionBuilder.buildEvaluator('await fetch(\'/api/data\')')
  }
];
```

### Final Transformed Output
```typescript
_testy_verify({
  chain: {
    expression: {
      code: 'response.status === 200',
      location: { line: 1, column: 7 }
    },
    withValues: [
      {
        name: 'response',
        code: 'await fetch(\'/api/data\')',
        location: { line: 2, column: 4 }
      }
    ],
    throws: {
      errorType: NetworkError,
      location: { line: 3, column: 4 }
    }
  },
  
  evaluators: {
    main: function(context) {
      const responseValue = context.response !== undefined ? context.response : response;
      return responseValue?.status === 200;
    },
    withExpressions: [
      {
        name: 'response',
        evaluate: async function(context) {
          return await fetch('/api/data');
        }
      }
    ]
  },
  
  ast: {
    code: 'response.status === 200',
    nodes: {
      "n1": {
        code: "response",
        dependencies: []
      },
      "n2": {
        code: "response.status",
        dependencies: ["n1"]
      },
      "n3": {
        code: "200",
        dependencies: []
      },
      "n4": {
        code: "response.status === 200",
        dependencies: ["n2", "n3"]
      }
    },
    rootNode: "n4",
    evalOrder: ["n1", "n2", "n3", "n4"]
  }
});
```

## Error Messages

The error handling system produces detailed error messages that include the full context of the failure:

```typescript
// For failed verification
FAILED: User age must be at least 18
at /src/user/validate.ts:42:8
Expression: user.age >= minAge
Steps:
1. user.age → 16
2. minAge → 18
3. 16 >= 18 → false
Context:
- age: 16
- minAge: 18

// For null reference
FAILED: Cannot read property 'age' of null
at /src/user/validate.ts:42:8
Expression: user.age >= minAge
Steps:
1. user → null
2. user.age → ✗ TypeError: Cannot read property 'age' of null

// For network error
FAILED: Network request failed
at /src/api/validate.ts:23:8
Expression: response.status === 200
Steps:
1. fetch('/api/data') → ✗ NetworkError: Failed to fetch
```

## Value Resolution

Values are resolved from with() expressions first, then current scope:

```typescript
// Original code
verify(value > threshold)
  .with('value', getData());

// Chain Building Layer
const builder = new VerifyChainBuilder(
  'value > threshold',
  { line: 1, column: 7 }
);

builder.with('value', 'getData()', { line: 2, column: 4 });

// Expression Building Layer
const mainEval = expressionBuilder.buildEvaluator('value > threshold');
const withEval = expressionBuilder.buildEvaluator('getData()');

// Final evaluator function
function(context) {
  // First check context (with expressions)
  const valueArg = context.value !== undefined ? context.value : value;
  const thresholdArg = context.threshold !== undefined ? context.threshold : threshold;
  return valueArg > thresholdArg;
}
