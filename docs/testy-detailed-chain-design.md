# Testy: Verification Chain Design

## Overview

The verification chain system provides a fluent API for building verifications while maintaining lazy evaluation and efficient execution. This document details the core chain architecture, focusing on step building, evaluation, and error handling.

## Chain Structure

### Core Types

```typescript
interface VerifyInput {
  // Chain structure (minimal)
  chain: {
    file?: string;
    expression: {
      code: string;
      location: { line: number; column: number; };
    };
    message?: {
      template: string;
      location?: { line: number; column: number; };
    };
    withValues: Array<{
      name: string;
      code: string;
      location: { line: number; column: number; };
    }>;
    throws?: {
      errorType: any;
      location?: { line: number; column: number; };
    };
  };
  
  // Evaluators (for runtime usage)
  evaluators: {
    main: (context: Record<string, any>) => any;
    withExpressions: Array<{
      name: string;
      evaluate: (context: Record<string, any>) => any;
    }>;
  };
  
  // AST structure (for error reporting)
  ast: {
    code: string;
    nodes: Record<string, ExpressionNode>;
    rootNode: string; // ID of root node
    evalOrder: string[]; // Node IDs in evaluation order
  };
}

interface ExpressionNode {
  code: string;               // The source code for this node
  dependencies: string[];     // IDs of nodes that must be evaluated first
}
```

## Chain Building Process

The chain building process happens during Babel transformation, converting the fluent API calls into a runtime verification structure.

### 1. Source Code

The developer writes a verification chain:

```typescript
verify(user.age > minAge)
  .msg('User age must be at least #{minAge}')
  .with('userAge', user.profile.age)
  .with('minAge', config.minAge);
```

### 2. Chain Builder

The Babel plugin uses `VerifyChainBuilder` to collect chain information during transformation:

```typescript
class VerifyChainBuilder<T> implements VerifyChain<T> {
  private chain: {
    expression: { code: string; location: { line: number; column: number; }; };
    withValues: Array<{ name: string; code: string; location: { line: number; column: number; }; }>;
  };
  
  constructor(expression: string, location: { line: number; column: number; }) {
    this.chain = {
      expression: { code: expression, location },
      withValues: []
    };
  }
  
  with(name: string, code: string, location: { line: number; column: number; }): VerifyChain<T> {
    this.chain.withValues.push({ name, code, location });
    return this;
  }
  
  msg(template: string, location: { line: number; column: number; }): VerifyChain<T> {
    this.chain.message = { template, location };
    return this;
  }
  
  throws(errorType: any, location: { line: number; column: number; }): VerifyChain<T> {
    this.chain.throws = { errorType, location };
    return this;
  }
}
```

### 3. Transformed Code

The Babel plugin transforms the chain into a call to `_testy_verify`:

```typescript
_testy_verify({
  chain: {
    file: 'src/user/validate.ts',
    expression: {
      code: 'user.age > minAge',
      location: { line: 42, column: 8 }
    },
    message: {
      template: 'User age must be at least #{minAge}',
      location: { line: 43, column: 4 }
    },
    withValues: [
      {
        name: 'userAge',
        code: 'user.profile.age',
        location: { line: 44, column: 4 }
      },
      {
        name: 'minAge',
        code: 'config.minAge',
        location: { line: 45, column: 4 }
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
          return config.minAge;
        }
      }
    ]
  },
  
  ast: {
    code: 'user.age > minAge',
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
        code: "user.age > minAge",
        dependencies: ["n2", "n3"]
      }
    },
    rootNode: "n4",
    evalOrder: ["n1", "n2", "n3", "n4"]
  }
});
```

## Runtime Evaluation

### Runtime Function

The `_testy_verify` function executes the transformed chain at runtime:

```typescript
function _testy_verify(input: VerifyInput): boolean {
  // Skip evaluation if disabled
  if (!config.enabled) {
    return true;
  }
  
  const { chain, evaluators, ast } = input;
  
  // Build context from with expressions
  const context = {};
  const evaluationSteps = [];
  
  // Process with expressions in order
  for (const withValue of chain.withValues) {
    const withEval = evaluators.withExpressions.find(w => w.name === withValue.name);
    
    try {
      const result = withEval.evaluate(context);
      context[withValue.name] = result;
      evaluationSteps.push({
        name: withValue.name,
        result,
        nodeOrder: []
      });
    } catch (error) {
      handleWithError(error, withValue, chain.throws);
    }
  }
  
  // Evaluate main expression
  const result = evaluators.main(context);
  
  if (!result) {
    throw new VerificationError({
      message: formatMessage(chain.message?.template, context),
      expression: chain.expression.code,
      location: chain.expression.location,
      evaluationSteps
    });
  }
  
  return true;
}
```

### Error Handling

The error handling system integrates with the throws() configuration to handle expected errors:

```typescript
function handleWithError(error: any, withValue: WithValue, throwsConfig?: ThrowsConfig) {
  // If throws() is configured, check error type
  if (throwsConfig?.errorType) {
    if (error instanceof throwsConfig.errorType) {
      // Expected error type - verification succeeds
      return error;
    }
    // Unexpected error type - verification fails
    throw new VerificationError({
      message: `Expected ${throwsConfig.errorType.name} but got ${error.constructor.name}`,
      expression: withValue.code,
      location: withValue.location,
      error
    });
  }
  
  // No throws() configured - propagate error
  throw error;
}
```

## Message Formatting

```typescript
function formatMessage(template: string | undefined, context: Record<string, any>): string {
  if (!template) {
    return 'Verification failed';
  }
  
  return template.replace(/#{([^}]+)}/g, (_, path) => {
    return resolvePath(context, path);
  });
}

function resolvePath(obj: any, path: string): string {
  return path.split('.').reduce((acc, part) => acc?.[part], obj) ?? 'undefined';
}
```

## Disabled Mode Handling

When verifications are disabled (e.g., in production):

1. The `_testy_verify` function returns immediately without evaluation
2. No context building or expression evaluation occurs
3. Zero runtime cost beyond the function call

## Chain Grammar Rules

The chain must follow this grammar:

```
verify_chain = verify(<expression>) -> msg(<template>)? -> with(<name>, <value>)* -> throws(<type>)?
```

The Babel plugin enforces this order during transformation.

## Performance Considerations

1. **Lazy Evaluation**: Expressions only evaluate when needed
2. **Minimal Memory Usage**: Only essential metadata stored
3. **Shared Runtime**: Common functions in runtime library
4. **Zero Cost When Disabled**: No evaluation in production

## Error Reporting

Error messages include:

1. User-provided message template with interpolated values
2. Expression that failed
3. Evaluation steps that led to failure
4. Context values at time of failure

Example:
```
FAILED: User age must be at least 18
at /src/user/validate.ts:42:8
Expression: user.age >= minAge
Steps:
1. user.age → 16
2. minAge → 18
3. 16 >= 18 → false
Context:
- userAge: 16
- minAge: 18
```

## Future Extensions

The chain architecture supports future additions:

1. **Async Verification**: Support for Promise-based expressions via explicit await
2. **Custom Formatters**: Pluggable message formatting
3. **Chain Visualization**: Dependency tree visualization
4. **Performance Tracing**: Detailed evaluation timing

See `testy-chain-examples.md` for detailed usage examples.
