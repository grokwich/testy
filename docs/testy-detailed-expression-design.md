# Testy: Expression Design

## Overview

The expression system handles transformation, evaluation, and error reporting for verification expressions. This document details the AST structure, transformation process, and runtime evaluation.

## Expression AST Structure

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

interface ExpressionResult {
  value: any;
  nodeOrder: string[];
  values: Record<string, any>;
  error?: {
    nodeId: string;
    error: Error;
    partialValues: Record<string, any>;
  };
}
```

## Complete Example

Here's a complete example of how a simple but non-trivial expression is transformed:

```typescript
// Original code
verify(user.profile.age > minAge)
  .msg('User age #{age} must be at least #{required}')
  .with('age', user.profile.age)
  .with('required', config.requirements.minAge);

// Transformed into:
const verifyInput: VerifyInput = {
  chain: {
    file: 'src/user/validate.ts',
    expression: {
      code: 'user.profile.age > minAge',
      location: { line: 42, column: 8 }
    },
    message: {
      template: 'User age #{age} must be at least #{required}',
      location: { line: 43, column: 4 }
    },
    withValues: [
      {
        name: 'age',
        code: 'user.profile.age',
        location: { line: 44, column: 4 }
      },
      {
        name: 'required',
        code: 'config.requirements.minAge',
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
};
```

## Error Handling System

The error handling system is designed to provide detailed, contextual error information:

### 1. Error Capture and Attribution

```typescript
interface RuntimeError extends Error {
  nodeId: string;          // Which node failed
  expression: string;      // Expression being evaluated
  partialValues: Record<string, any>;  // Values up to failure
  location?: { line: number; column: number; };  // Location in source code
}

// In runtime.evaluateNode
function evaluateNode(context: any, nodeId: string, values: Record<string, any>, getValueFn: () => any) {
  try {
    const value = getValueFn();
    values[nodeId] = value;
    return value;
  } catch (error) {
    // Enhance error with node information
    const runtimeError = error as RuntimeError;
    runtimeError.nodeId = nodeId;
    runtimeError.expression = this.ast.nodes[nodeId].code;
    runtimeError.partialValues = { ...values };
    runtimeError.location = this.chain.expression.location;
    throw runtimeError;
  }
}
```

### 2. Error Enhancement and Formatting

```typescript
interface VerificationError {
  message: string;        // User-friendly error message
  expression: string;     // Failed expression
  nodeId: string;        // Node where error occurred
  values: Record<string, any>;  // All evaluation values
  evaluationSteps: Array<{     // Detailed evaluation trace
    nodeId: string;
    expression: string;
    result?: any;
    error?: Error;
  }>;
  location?: { line: number; column: number; };  // Source location
  cause?: Error;         // Original error
}

function enhanceError(error: RuntimeError, ast: AST): VerificationError {
  // Build evaluation steps up to error
  const steps = ast.evalOrder
    .filter(id => id in error.partialValues || id === error.nodeId)
    .map(id => ({
      nodeId: id,
      expression: ast.nodes[id].code,
      result: error.partialValues[id],
      error: id === error.nodeId ? error : undefined
    }));
  
  // Format error message
  const message = formatErrorMessage({
    error,
    expression: ast.nodes[error.nodeId].code,
    steps,
    values: error.partialValues
  });
  
  return new VerificationError({
    message,
    expression: ast.code,
    nodeId: error.nodeId,
    values: error.partialValues,
    evaluationSteps: steps,
    location: error.location,
    cause: error
  });
}

function formatErrorMessage(params: {
  error: Error;
  expression: string;
  steps: EvaluationStep[];
  values: Record<string, any>;
}): string {
  const { error, expression, steps, values } = params;
  
  // Build detailed error message
  let message = `${error.message}\n`;
  message += `Expression: ${expression}\n`;
  message += 'Evaluation steps:\n';
  
  steps.forEach((step, index) => {
    if (step.error) {
      message += `${index + 1}. ${step.expression} → ✗ ${step.error.message}\n`;
    } else {
      message += `${index + 1}. ${step.expression} → ${formatValue(step.result)}\n`;
    }
  });
  
  return message;
}
```

### 3. Example Error Output

```typescript
// For code:
verify(user.profile.age > minAge)
  .with('age', user.profile.age)
  .with('minAge', config.requirements.minAge);

// If user is null, produces:
FAILED: Cannot read property 'profile' of null
Expression: user.profile.age > minAge
Location: src/user/validate.ts:42:8
Evaluation steps:
1. user → null
2. user.profile → ✗ TypeError: Cannot read property 'profile' of null
Partial values:
- user: null

// If all values exist but comparison fails:
FAILED: Verification failed
Expression: user.profile.age > minAge
Location: src/user/validate.ts:42:8
Evaluation steps:
1. user → { profile: { age: 16 } }
2. user.profile → { age: 16 }
3. user.profile.age → 16
4. minAge → 18
5. user.profile.age > minAge → false
Context values:
- age: 16
- minAge: 18
```

## Runtime Evaluation

### Shared Runtime Functions

```typescript
const runtime = {
  evaluateNode,
  createSuccessResult,
  createErrorResult,
  enhanceError,
  formatErrorMessage
};
```

See `testy-expression-examples.md` for more detailed examples.
