# Testy: Runtime Expression Verification

This document details the runtime verification process that evaluates VerifyExpression structures.

## Overview

The runtime verification system evaluates a VerifyExpression by:
1. Building the evaluation context from with expressions
2. Evaluating the main expression using parent-based traversal
3. Handling errors with detailed context information
4. Formatting error messages with template substitution

## Entry Point

```typescript
function _testy_verify(
  verifyExpr: VerifyExpression, 
  context: Record<string, any> = {}
): boolean {
  // Skip if disabled
  if (verifyExpr.enabled === false) return true;
  
  try {
    // First evaluate with expressions to build context
    const withContext = buildWithContext(verifyExpr, context);
    
    // Then evaluate main expression
    const result = evaluateExpression(
      verifyExpr.verify.nodes,
      withContext
    );
    
    // Check result
    if (!result) {
      throw new VerificationError({
        message: formatMessage(verifyExpr, withContext),
        context: withContext,
        result: false
      });
    }
    
    return true;
  } catch (error) {
    // Enhance error with verification details
    if (error instanceof VerificationError) {
      throw error;
    }
    throw new VerificationError({
      message: error.message,
      error,
      context,
      verifyExpr
    });
  }
}
```

## Expression Evaluation Process

The evaluation process uses a bottom-up approach following parent references:

```typescript
function evaluateExpression(
  nodes: Record<number, ExprNode>,
  context: Record<string, any>
): any {
  // Track results for each node
  const results: Record<number, any> = {};
  
  // Find root node
  const rootId = Object.entries(nodes)
    .find(([_, node]) => node.parent === null)?.[0];
  
  if (!rootId) {
    throw new Error('No root node found');
  }
  
  // Evaluate from root (recursively evaluates children first)
  return evaluateNode(rootId, nodes, context, results);
}

function evaluateNode(
  nodeId: number,
  nodes: Record<number, ExprNode>,
  context: Record<string, any>,
  results: Record<number, any>
): any {
  // Return cached result if available
  if (nodeId in results) {
    return results[nodeId];
  }
  
  const node = nodes[nodeId];
  
  // First evaluate child nodes
  const children = Object.entries(nodes)
    .filter(([_, n]) => n.parent === nodeId)
    .map(([id]) => Number(id));
    
  for (const childId of children) {
    results[childId] = evaluateNode(
      childId,
      nodes,
      context,
      results
    );
  }
  
  try {
    // Evaluate this node
    results[nodeId] = node.eval(context, results);
    return results[nodeId];
  } catch (error) {
    // Enhance error with node information
    throw new VerificationError({
      message: error.message,
      failedNode: nodeId,
      nodeCode: node.code,
      evaluationSteps: buildEvaluationSteps(results, nodes)
    });
  }
}
```

## Context Building

The context is built by evaluating with expressions first:

```typescript
function buildWithContext(
  verifyExpr: VerifyExpression,
  outerContext: Record<string, any>
): Record<string, any> {
  const context = { ...outerContext };
  
  // Evaluate each with expression
  for (const withExpr of verifyExpr.with) {
    try {
      const result = evaluateExpression(
        withExpr.nodes,
        context
      );
      context[withExpr.name] = result;
    } catch (error) {
      // Enhance error with with expression details
      throw new VerificationError({
        message: error.message,
        withExpression: withExpr.name,
        error
      });
    }
  }
  
  return context;
}
```

## Helper Utilities

### Safe Property Access

```typescript
function propAccess(obj: any, prop: string, objName: string): any {
  if (obj === null || obj === undefined) {
    throw new Error(
      `Cannot access property '${prop}' of ${objName} (${obj})`
    );
  }
  return obj[prop];
}
```

### Node Result Tracking

```typescript
interface EvaluationStep {
  nodeId: string;
  code: string;
  value?: any;
  error?: string;
}

function buildEvaluationSteps(
  results: Record<number, any>,
  nodes: Record<number, ExprNode>
): EvaluationStep[] {
  return Object.entries(results)
    .sort(([a], [b]) => Number(a) - Number(b))
    .map(([nodeId, value]) => ({
      nodeId,
      code: nodes[nodeId].code,
      value
    }));
}
```

### Message Template Processing

```typescript
function formatMessage(
  verifyExpr: VerifyExpression,
  context: Record<string, any>
): string {
  if (!verifyExpr.msg) {
    return 'Verification failed';
  }
  
  return verifyExpr.msg.template.replace(
    /#{([^}]+)}/g,
    (_, name) => {
      const value = context[name];
      return value !== undefined ? String(value) : `<${name}>`;
    }
  );
}
```

## Error Handling

### Error Types

```typescript
class VerificationError extends Error {
  constructor(details: {
    message: string;
    failedNode?: number;
    nodeCode?: string;
    withExpression?: string;
    evaluationSteps?: EvaluationStep[];
    context?: Record<string, any>;
    result?: boolean;
    error?: Error;
    verifyExpr?: VerifyExpression;
  }) {
    super(details.message);
    Object.assign(this, details);
  }
}
```

### Error Examples

1. **Property Access Error**
```typescript
// Expression: user.profile.age
// Context: { user: null }
FAILED: Cannot access property 'profile' of user (null)
Failed at: user.profile
Steps:
1. user → null
2. user.profile → ✗ Error
```

2. **Business Rule Error**
```typescript
// Expression: age >= minAge
// Context: { age: 16, minAge: 18 }
FAILED: User age 16 must be at least 18
Steps:
1. age → 16
2. minAge → 18
3. age >= minAge → false
```

## Performance Optimizations

### 1. Result Caching

Results are cached per node during evaluation:

```typescript
const results: Record<number, any> = {};
results[nodeId] = node.eval(context, results);
```

### 2. Tree Traversal

Parent references enable efficient bottom-up traversal:

```typescript
const children = Object.entries(nodes)
  .filter(([_, n]) => n.parent === nodeId);
```

### 3. Context Access

Context values are checked before scope access:

```typescript
ctx[name] !== undefined ? ctx[name] : eval(name)
```

## Advanced Features

### Custom Error Formatting

```typescript
interface ErrorFormatter {
  format(error: VerificationError): string;
}

class DefaultFormatter implements ErrorFormatter {
  format(error: VerificationError): string {
    if (error.evaluationSteps) {
      return `${error.message}\nSteps:\n${
        error.evaluationSteps
          .map(step => `${step.code} → ${
            step.error || formatValue(step.value)
          }`)
          .join('\n')
      }`;
    }
    return error.message;
  }
}
```

## Implementation Example

Here's a complete example of the verification process:

```typescript
// Original code
verify(user.profile.age >= minAge)
  .msg('User age #{age} must be at least #{required}')
  .with('age', user.profile.age)
  .with('required', config.minAge);

// Context
const context = {
  user: {
    profile: { age: 16 }
  },
  config: {
    minAge: 18
  }
};

// Verification process
try {
  // 1. Build with context
  const withContext = {
    ...context,
    age: 16,      // From evaluating user.profile.age
    required: 18   // From evaluating config.minAge
  };
  
  // 2. Evaluate main expression
  const result = evaluateExpression(
    verifyExpr.verify.nodes,
    withContext
  );
  
  // 3. Check result (false)
  throw new VerificationError({
    message: 'User age 16 must be at least 18',
    context: withContext,
    result: false
  });
} catch (error) {
  // 4. Error handling
  console.error(error.message);
  // → User age 16 must be at least 18
  
  console.error('Context:', error.context);
  // → { age: 16, required: 18 }
  
  console.error('Result:', error.result);
  // → false
}
```

## See Also

- [Verify Expression Schema](./testy-verify-expr-schema.md)
- [Expression Node Generator](./testy-expression-node-generator.md)
- [Testing Strategy](./testy-testing-strategy.md)
