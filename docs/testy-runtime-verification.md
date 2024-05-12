# Testy: Runtime Expression Verification

This document details the runtime verification process that evaluates VerifyExpression structures.

## Overview

The runtime verification system evaluates a VerifyExpression by:
1. Building the evaluation context from with expressions
2. Evaluating the main expression using parent-based traversal
3. Handling verification failures with detailed context information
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
    // Primary verification failures bubble up
    if (error instanceof VerificationError) {
      throw error;
    }

    // User errors are reported but don't throw
    if (error instanceof UserError) {
      reportUserError(error);
      return true;
    }

    // Handle unexpected errors
    let unexpectedError: InternalError;
    
    if (error instanceof InternalError) {
      unexpectedError = error;
    } else {
      // Wrap unknown errors
      unexpectedError = new InternalError({
        code: 'UNEXPECTED_ERROR',
        message: 'An unexpected error occurred during verification',
        details: {
          originalError: error,
          source: verifyExpr?.verify?.code || 'unknown',
          context
        }
      });
    }

    // Report the unexpected error but don't throw
    reportUnexpectedError(unexpectedError);
    return true;
  }
}

// Specialized error reporting functions
function reportUserError(error: UserError): void {
  console.error('Testy Usage Error:', {
    message: error.message,
    code: error.code,
    details: error.details,
    // Add helpful guidance based on error type
    help: getErrorGuidance(error)
  });
}

function reportUnexpectedError(error: InternalError): void {
  console.error('Testy Internal Error:', {
    message: error.message,
    code: error.code,
    details: error.details,
    stack: error.stack
  });
}

// Helper to get user-friendly guidance for common errors
function getErrorGuidance(error: UserError): string {
  if (error instanceof ChainSyntaxError) {
    return 'Check the order of your chain methods. The correct order is: verify() → msg() → with() → throws()';
  }
  if (error instanceof ExpressionSyntaxError) {
    return 'The expression contains syntax errors. Check for missing parentheses, operators, or typos.';
  }
  return 'See the documentation for correct usage.';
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
    // This is an internal error
    throw new InternalError({
      code: 'MISSING_ROOT_NODE',
      message: 'No root node found in expression',
      details: { nodes }
    });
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
  const node = nodes[nodeId];
  
  // First evaluate child nodes
  const children = Object.entries(nodes)
    .filter(([_, n]) => n.parent === nodeId)
    .map(([id]) => Number(id));
    
  for (const childId of children) {
    try {
      results[childId] = evaluateNode(
        childId,
        nodes,
        context,
        results
      );
    } catch (error) {
      // Wrap non-TestyError exceptions
      if (!(error instanceof TestyError)) {
        throw new NodeEvaluationError({
          code: 'CHILD_EVALUATION_FAILED',
          message: `Failed to evaluate node: ${nodes[childId]?.code}`,
          details: {
            nodeId: childId,
            code: nodes[childId]?.code,
            originalError: error
          }
        });
      } else {
        throw error;
      }
    }
  }
  
  try {
    // Evaluate this node
    results[nodeId] = node.eval(context, results);
    return results[nodeId];
  } catch (error) {
    // Wrap non-TestyError exceptions
    if (!(error instanceof TestyError)) {
      throw new NodeEvaluationError({
        code: 'NODE_EVALUATION_FAILED',
        message: `Failed to evaluate node: ${node.code}`,
        details: {
          nodeId,
          code: node.code,
          originalError: error,
          evaluationSteps: buildEvaluationSteps(results, nodes)
        }
      });
    } else {
      throw error;
    }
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
      // Wrap non-TestyError exceptions
      if (!(error instanceof TestyError)) {
        throw new ContextEvaluationError({
          code: 'WITH_EXPRESSION_FAILED',
          message: `Failed to evaluate with expression: ${withExpr.name}`,
          details: {
            withExpression: withExpr.name,
            code: withExpr.code,
            originalError: error
          }
        });
      } else {
        throw error;
      }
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
    throw new NodeEvaluationError({
      code: 'PROPERTY_ACCESS_ON_NULL',
      message: `Cannot access property '${prop}' of ${objName} (${obj})`,
      details: { property: prop, object: objName, value: obj }
    });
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

Testy uses a three-tier error handling system to clearly distinguish between different types of errors:

```typescript
// Base error class for all Testy errors
class TestyError extends Error {
  constructor(message: string, public details: Record<string, any> = {}) {
    super(message);
    this.name = this.constructor.name;
    this.code = details.code || 'UNKNOWN_ERROR';
  }
  
  code: string;
}
```

### 1. VerificationError

This is the primary error type representing a legitimate verification failure:

```typescript
// For when verify() expression evaluates to false
class VerificationError extends TestyError {
  constructor(details: {
    message: string;
    context?: Record<string, any>;
    result?: boolean;
  }) {
    super(details.message, details);
    this.name = 'VerificationError';
    this.code = 'VERIFICATION_FAILED';
  }
}
```

**Purpose**: These errors should bubble up to application code since they represent actual business rule violations that the application needs to handle.

**Example**: When `age < minAge` evaluates to false.

### 2. UserError

For mistakes in using the Testy API:

```typescript
// Base class for all user errors
class UserError extends TestyError {}

// Specific user error types
class ChainSyntaxError extends UserError {}
class ExpressionSyntaxError extends UserError {}
class ContextError extends UserError {}
```

**Purpose**: These errors indicate the developer is using Testy incorrectly. They should be reported with clear guidance on how to fix the issue.

**Examples**:
- Invalid chain method order (e.g., `.with()` after `.throws()`)
- Invalid JavaScript syntax in verify() expression
- Invalid context variable names/references

```typescript
// Example of throwing a user error
throw new ChainSyntaxError({
  code: 'INVALID_CHAIN_ORDER',
  message: 'msg() must come before with() in verification chain',
  details: { chainSource: 'verify(x > 5).with("x", 10).msg("Error")' }
});
```

### 3. InternalError

For Testy implementation bugs:

```typescript
// Base class for all internal errors
class InternalError extends TestyError {}

// Specific internal error types
class NodeEvaluationError extends InternalError {}
class ChainParserError extends InternalError {}
class TransformationError extends InternalError {}
class ContextEvaluationError extends InternalError {}
```

**Purpose**: These errors indicate bugs in Testy itself. They should be caught and logged with detailed debugging information, but should not break application execution.

**Examples**:
- Failed to evaluate expression node
- Failed to parse chain structure
- Failed to transform AST

```typescript
// Example of throwing an internal error
throw new ChainParserError({
  code: 'PARSER_FAILED',
  message: 'Failed to parse verification chain',
  details: { 
    astNode: node,
    originalError: error
  }
});
```

### Error Handling Strategy

1. **VerificationError**: Allow to propagate up to application code.
2. **UserError**: Report with clear guidance but continue execution.
3. **InternalError**: Log with detailed context but don't break application flow.

```typescript
try {
  // Verification code
} catch (error) {
  if (error instanceof VerificationError) {
    // Expected verification failure - let it bubble up
    throw error;
  }

  // User errors are reported but don't throw
  if (error instanceof UserError) {
    reportUserError(error);
    return true;
  }

  // Handle unexpected errors
  let unexpectedError: InternalError;
  
  if (error instanceof InternalError) {
    unexpectedError = error;
  } else {
    // Wrap unknown errors
    unexpectedError = new InternalError({
      code: 'UNEXPECTED_ERROR',
      message: 'An unexpected error occurred during verification',
      details: {
        originalError: error,
        source: verifyExpr?.verify?.code || 'unknown',
        context
      }
    });
  }

  // Report the unexpected error but don't throw
  reportUnexpectedError(unexpectedError);
  return true;
}
```

### Error Examples

**1. VerificationError (Primary)**
```typescript
// Expression: age >= minAge
// Context: { age: 16, minAge: 18 }
throw new VerificationError({
  message: 'User age 16 must be at least 18',
  context: { age: 16, minAge: 18 },
  result: false
});
```

**2. UserError (Developer Mistake)**
```typescript
// Invalid chain: verify().msg().verify()
throw new ChainSyntaxError({
  code: 'INVALID_CHAIN_STRUCTURE',
  message: 'Verification chain cannot contain multiple verify() calls',
  details: { chainSource: 'verify(x > 5).msg("Error").verify(y < 10)' }
});

// Will be handled by
reportUserError(error); // Logs with helpful guidance
```

**3. InternalError (Testy Bug)**
```typescript
// Failed to parse AST correctly
throw new ChainParserError({
  code: 'AST_TRAVERSAL_FAILED',
  message: 'Unable to traverse AST node',
  details: { 
    nodeType: node.type,
    source: node.source,
    originalError: error
  }
});

// Will be handled by
reportUnexpectedError(error); // Logs with detailed context for debugging
```

## Implementation Example

Here's a complete example of the verification process with error handling:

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
  if (error instanceof VerificationError) {
    // This is an expected verification failure - bubble up
    throw error;
  }

  // For all other errors (whether user or internal)
  // we log appropriately but don't break app flow
  handleNonVerificationError(error, verifyExpr, context);
  return true;
}

function handleNonVerificationError(error, verifyExpr, context) {
  if (error instanceof UserError) {
    reportUserError(error);
    return;
  }

  let unexpectedError;
  if (error instanceof InternalError) {
    unexpectedError = error;
  } else {
    unexpectedError = new InternalError({
      code: 'UNEXPECTED_ERROR',
      message: 'An unexpected error occurred during verification',
      details: {
        originalError: error,
        source: verifyExpr?.verify?.code || 'unknown',
        context
      }
    });
  }

  reportUnexpectedError(unexpectedError);
}
```

## See Also

- [Verify Expression Schema](./testy-verify-expr-schema.md)
- [Expression Node Generator](./testy-expression-node-generator.md)
- [Testing Strategy](./testy-testing-strategy.md)
