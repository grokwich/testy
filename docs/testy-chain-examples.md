# Testy: Chain Examples

## Basic Verification

```typescript
// Original code
verify(x > 5);

// Transformed into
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

```typescript
// Original code
verify(user.age >= minAge)
  .msg('User age #{age} must be at least #{required}');

// Transformed into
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

```typescript
// Original code
verify(user.age >= minAge)
  .with('age', user.profile.age)
  .with('minAge', config.requirements.minAge);

// Transformed into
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
        name: 'minAge',
        code: 'config.requirements.minAge',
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
        name: 'minAge',
        evaluate: function(context) {
          const configValue = config;
          return configValue?.requirements?.minAge;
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

```typescript
// Original code
verify(response.status === 200)
  .with('response', await fetch('/api/data'))
  .throws(NetworkError);

// Transformed into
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

// Evaluator function
function(context) {
  // First check context (with expressions)
  const valueArg = context.value !== undefined ? context.value : value;
  const thresholdArg = context.threshold !== undefined ? context.threshold : threshold;
  return valueArg > thresholdArg;
}
