# Testy: Expression Examples

## Binary Expressions

```typescript
// Original code
verify(x > 5);

// Complete transformed AST
const verifyInput: VerifyInput = {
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
};
```

## Member Expressions

```typescript
// Original code
verify(user.profile.settings.enabled);

// Complete transformed AST
const verifyInput: VerifyInput = {
  chain: {
    expression: {
      code: 'user.profile.settings.enabled',
      location: { line: 1, column: 7 }
    },
    withValues: []
  },
  
  evaluators: {
    main: function(context) {
      const userValue = context.user !== undefined ? context.user : user;
      return userValue?.profile?.settings?.enabled;
    },
    withExpressions: []
  },
  
  ast: {
    code: 'user.profile.settings.enabled',
    nodes: {
      "n1": {
        code: "user",
        dependencies: []
      },
      "n2": {
        code: "user.profile",
        dependencies: ["n1"]
      },
      "n3": {
        code: "user.profile.settings",
        dependencies: ["n2"]
      },
      "n4": {
        code: "user.profile.settings.enabled",
        dependencies: ["n3"]
      }
    },
    rootNode: "n4",
    evalOrder: ["n1", "n2", "n3", "n4"]
  }
};
```

## Call Expressions

```typescript
// Original code
verify(array.includes(value));

// Complete transformed AST
const verifyInput: VerifyInput = {
  chain: {
    expression: {
      code: 'array.includes(value)',
      location: { line: 1, column: 7 }
    },
    withValues: []
  },
  
  evaluators: {
    main: function(context) {
      const arrayValue = context.array !== undefined ? context.array : array;
      const valueArg = context.value !== undefined ? context.value : value;
      return arrayValue?.includes(valueArg);
    },
    withExpressions: []
  },
  
  ast: {
    code: 'array.includes(value)',
    nodes: {
      "n1": {
        code: "array",
        dependencies: []
      },
      "n2": {
        code: "array.includes",
        dependencies: ["n1"]
      },
      "n3": {
        code: "value",
        dependencies: []
      },
      "n4": {
        code: "array.includes(value)",
        dependencies: ["n2", "n3"]
      }
    },
    rootNode: "n4",
    evalOrder: ["n1", "n2", "n3", "n4"]
  }
};
```

## Logical Expressions with Short-Circuiting

```typescript
// Original code
verify(isActive && count > 0);

// Complete transformed AST
const verifyInput: VerifyInput = {
  chain: {
    expression: {
      code: 'isActive && count > 0',
      location: { line: 1, column: 7 }
    },
    withValues: []
  },
  
  evaluators: {
    main: function(context) {
      const isActiveValue = context.isActive !== undefined ? context.isActive : isActive;
      if (!isActiveValue) return false;
      
      const countValue = context.count !== undefined ? context.count : count;
      return countValue > 0;
    },
    withExpressions: []
  },
  
  ast: {
    code: 'isActive && count > 0',
    nodes: {
      "n1": {
        code: "isActive",
        dependencies: []
      },
      "n2": {
        code: "count",
        dependencies: []
      },
      "n3": {
        code: "0",
        dependencies: []
      },
      "n4": {
        code: "count > 0",
        dependencies: ["n2", "n3"]
      },
      "n5": {
        code: "isActive && count > 0",
        dependencies: ["n1", "n4"]
      }
    },
    rootNode: "n5",
    evalOrder: ["n1", "n2", "n3", "n4", "n5"]
  }
};
```

## Error Handling Examples

```typescript
// Example 1: Null Reference
verify(user.profile.age >= minAge)
  .with('user', null);

// Generated error:
const error = new RuntimeError({
  nodeId: "n2",
  expression: "user.profile",
  partialValues: {
    "n1": null
  },
  location: { line: 1, column: 12 },
  message: "Cannot read property 'profile' of null"
});

// Enhanced error:
const verificationError = new VerificationError({
  message: "Cannot read property 'profile' of null",
  expression: "user.profile.age >= minAge",
  nodeId: "n2",
  values: { "n1": null },
  evaluationSteps: [
    { nodeId: "n1", expression: "user", result: null },
    { 
      nodeId: "n2", 
      expression: "user.profile", 
      error: "TypeError: Cannot read property 'profile' of null"
    }
  ],
  location: { line: 1, column: 12 },
  cause: error
});

// Example 2: Type Error
verify(name.includes(substring))
  .with('name', 123);

// Generated error:
const error = new RuntimeError({
  nodeId: "n2",
  expression: "name.includes",
  partialValues: {
    "n1": 123
  },
  location: { line: 1, column: 12 },
  message: "includes is not a function"
});

// Enhanced error:
const verificationError = new VerificationError({
  message: "includes is not a function",
  expression: "name.includes(substring)",
  nodeId: "n2",
  values: { "n1": 123 },
  evaluationSteps: [
    { nodeId: "n1", expression: "name", result: 123 },
    { 
      nodeId: "n2", 
      expression: "name.includes", 
      error: "TypeError: includes is not a function"
    }
  ],
  location: { line: 1, column: 12 },
  cause: error
});
```

## Context Resolution

```typescript
// Original code
verify(value > threshold)
  .with('value', getData())
  .with('threshold', config.minValue);

// Complete transformed AST
const verifyInput: VerifyInput = {
  chain: {
    expression: {
      code: 'value > threshold',
      location: { line: 1, column: 7 }
    },
    withValues: [
      {
        name: 'value',
        code: 'getData()',
        location: { line: 2, column: 4 }
      },
      {
        name: 'threshold',
        code: 'config.minValue',
        location: { line: 3, column: 4 }
      }
    ]
  },
  
  evaluators: {
    main: function(context) {
      const valueArg = context.value !== undefined ? context.value : value;
      const thresholdArg = context.threshold !== undefined ? context.threshold : threshold;
      return valueArg > thresholdArg;
    },
    withExpressions: [
      {
        name: 'value',
        evaluate: function(context) {
          return getData();
        }
      },
      {
        name: 'threshold',
        evaluate: function(context) {
          return config.minValue;
        }
      }
    ]
  },
  
  ast: {
    code: 'value > threshold',
    nodes: {
      "n1": {
        code: "value",
        dependencies: []
      },
      "n2": {
        code: "threshold",
        dependencies: []
      },
      "n3": {
        code: "value > threshold",
        dependencies: ["n1", "n2"]
      }
    },
    rootNode: "n3",
    evalOrder: ["n1", "n2", "n3"]
  }
};
```

## Dependency Tracking

```typescript
// Original code
verify(remaining > 0)
  .with('attempts', user.loginAttempts)
  .with('maxAttempts', config.maxAttempts)
  .with('remaining', maxAttempts - attempts);

// Complete transformed AST
const verifyInput: VerifyInput = {
  chain: {
    expression: {
      code: 'remaining > 0',
      location: { line: 1, column: 7 }
    },
    withValues: [
      {
        name: 'attempts',
        code: 'user.loginAttempts',
        location: { line: 2, column: 4 }
      },
      {
        name: 'maxAttempts',
        code: 'config.maxAttempts',
        location: { line: 3, column: 4 }
      },
      {
        name: 'remaining',
        code: 'maxAttempts - attempts',
        location: { line: 4, column: 4 }
      }
    ]
  },
  
  evaluators: {
    main: function(context) {
      const remainingValue = context.remaining !== undefined ? context.remaining : remaining;
      return remainingValue > 0;
    },
    withExpressions: [
      {
        name: 'attempts',
        evaluate: function(context) {
          return user.loginAttempts;
        }
      },
      {
        name: 'maxAttempts',
        evaluate: function(context) {
          return config.maxAttempts;
        }
      },
      {
        name: 'remaining',
        evaluate: function(context) {
          const maxAttemptsValue = context.maxAttempts;
          const attemptsValue = context.attempts;
          return maxAttemptsValue - attemptsValue;
        }
      }
    ]
  },
  
  ast: {
    code: 'remaining > 0',
    nodes: {
      "n1": {
        code: "remaining",
        dependencies: []
      },
      "n2": {
        code: "0",
        dependencies: []
      },
      "n3": {
        code: "remaining > 0",
        dependencies: ["n1", "n2"]
      }
    },
    rootNode: "n3",
    evalOrder: ["n1", "n2", "n3"]
  }
};
