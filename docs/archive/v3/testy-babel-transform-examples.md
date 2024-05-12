# Testy: Babel Transform Examples

This document provides detailed examples of how different verification expressions are transformed by the Babel plugin.

## Basic Verification

### Original Code
```typescript
verify(x > 5);
```

### Transformed Code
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

## Complex Chain

### Original Code
```typescript
verify(user.profile.age > minAge)
  .msg('User age #{userAge} must be at least #{minAge}')
  .with('userAge', user.profile.age)
  .with('minAge', config.requirements.minAge);
```

### Transformed Code
```typescript
_testy_verify({
  chain: {
    expression: {
      code: 'user.profile.age > minAge',
      location: { line: 1, column: 7 }
    },
    message: {
      template: 'User age #{userAge} must be at least #{minAge}',
      location: { line: 2, column: 4 }
    },
    withValues: [
      {
        name: 'userAge',
        code: 'user.profile.age',
        location: { line: 3, column: 4 }
      },
      {
        name: 'minAge',
        code: 'config.requirements.minAge',
        location: { line: 4, column: 4 }
      }
    ]
  },
  
  evaluators: {
    main: function(context) {
      const userValue = context.user !== undefined ? context.user : user;
      const ageValue = userValue?.profile?.age;
      const minAgeValue = context.minAge !== undefined ? context.minAge : minAge;
      return ageValue > minAgeValue;
    },
    withExpressions: [
      {
        name: 'userAge',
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
    code: 'user.profile.age > minAge',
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
        code: "user.profile.age",
        dependencies: ["n2"]
      },
      "n4": {
        code: "minAge",
        dependencies: []
      },
      "n5": {
        code: "user.profile.age > minAge",
        dependencies: ["n3", "n4"]
      }
    },
    rootNode: "n5",
    evalOrder: ["n1", "n2", "n3", "n4", "n5"]
  }
});
```

## Async Operations

### Original Code
```typescript
async function validateUser() {
  verify(user.id === expectedId)
    .with('user', await api.getUser(123));
}
```

### Transformed Code
```typescript
async function validateUser() {
  _testy_verify({
    chain: {
      expression: {
        code: 'user.id === expectedId',
        location: { line: 2, column: 9 }
      },
      withValues: [
        {
          name: 'user',
          code: 'await api.getUser(123)',
          location: { line: 3, column: 4 }
        }
      ]
    },
    
    evaluators: {
      main: function(context) {
        const userValue = context.user !== undefined ? context.user : user;
        const idValue = userValue?.id;
        const expectedIdValue = context.expectedId !== undefined ? context.expectedId : expectedId;
        return idValue === expectedIdValue;
      },
      withExpressions: [
        {
          name: 'user',
          evaluate: async function(context) {
            return await api.getUser(123);
          }
        }
      ]
    },
    
    ast: {
      code: 'user.id === expectedId',
      nodes: {
        "n1": {
          code: "user",
          dependencies: []
        },
        "n2": {
          code: "user.id",
          dependencies: ["n1"]
        },
        "n3": {
          code: "expectedId",
          dependencies: []
        },
        "n4": {
          code: "user.id === expectedId",
          dependencies: ["n2", "n3"]
        }
      },
      rootNode: "n4",
      evalOrder: ["n1", "n2", "n3", "n4"]
    }
  });
}
```

## Error Type Checking

### Original Code
```typescript
verify(response.status === 200)
  .with('response', await fetch('/api/data'))
  .throws(NetworkError)
  .msg('API request failed: #{response.statusText}');
```

### Transformed Code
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
    },
    message: {
      template: 'API request failed: #{response.statusText}',
      location: { line: 4, column: 4 }
    }
  },
  
  evaluators: {
    main: function(context) {
      const responseValue = context.response !== undefined ? context.response : response;
      const statusValue = responseValue?.status;
      return statusValue === 200;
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
