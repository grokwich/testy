# validation: Runtime Expression Verification

This document details the runtime validation process that evaluates TestyScript structures.

## Overview

The runtime validation system evaluates a TestyScript by:
1. Building the evaluation context from with expressions
2. Evaluating the main expression using an optimized bottom-up approach
3. Handling validation failures with detailed context information
4. Formatting error messages with template substitution

## Entry Point

```typescript
function __testy_validate(
  testyScript: TestyScript, 
  context: Record<string, any> = {}
): boolean {
  // Skip if disabled
  if (testyScript.enabled === false) return true;
  
  try {
    // First evaluate with expressions to build context
    const withContext = buildWithContext(testyScript, context);
    
    // Then evaluate main expression
    const result = evaluateScriptNodes(
      testyScript.testy.nodes,
      withContext
    );
    
    // Check result
    if (!result) {
      throw new ValidationError(
        formatErrorMessage(testyScript, withContext),
        testyScript,
        withContext
      );
    }
    
    return true;
  } catch (error) {
    // Primary validation failures bubble up
    if (error instanceof ValidationError) {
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
      const wrappedError = error instanceof Error ? error : new Error(String(error));
      unexpectedError = new UnexpectedError(
        `An unexpected error occurred during validation: ${wrappedError.message}`,
        {
          cause: error,
          details: {
            source: testyScript?.testy?.code || 'unknown',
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
  if (error instanceof DslSyntaxError) {
    return 'Check the order of your Testy DSL methods. The correct order is: testy() → msg() → with() → throws()';
  }
  if (error instanceof ExpressionSyntaxError) {
    return 'The expression contains syntax errors. Check for missing parentheses, operators, or typos.';
  }
  return 'See the documentation for correct usage.';
}
```

## Optimized Expression Evaluation Process

The evaluation process uses a bottom-up approach with tuple-based node representation:

```typescript
/**
 * Evaluate script nodes in bottom-up order.
 * This evaluates nodes in reverse ID order to ensure all children are evaluated
 * before their parents, which is more efficient than recursive traversal.
 *
 * @param nodes Script nodes in tuple format
 * @param context Context object
 * @returns Evaluation result
 */
function evaluateScriptNodes(
    nodes: TestyScriptNodes,
    context: Record<string, any>
): any {
    // Find root node (node with null parent)
    let rootId: number | null = null;

    // First try to find a node with parent === null
    for (const id in nodes) {
        if (nodes[id][PARENT] === null) {
            rootId = parseInt(id, 10);
            break;
        }
    }

    // If no root node found, use the first node as root (for backward compatibility)
    if (rootId === null && Object.keys(nodes).length > 0) {
        rootId = parseInt(Object.keys(nodes)[0], 10);
    }

    if (rootId === null) {
        throw new BadValidationExpressionError(
            'No root node found in expression', { details: { nodes } }
        );
    }

    // Results cache
    const results: Record<number, any> = {};

    // Sort node IDs in reverse order (highest to lowest)
    const nodeIds = Object.keys(nodes)
        .map(id => parseInt(id, 10))
        .sort((a, b) => b - a);

    // Evaluate all nodes in reverse order
    for (const id of nodeIds) {
        try {
            // Access the eval function at index 2 of the tuple
            const evalFn = nodes[id][EVAL];
            if (typeof evalFn !== 'function') {
                throw new Error(`Node ${id} has invalid eval function`);
            }

            results[id] = evalFn(context, results);
        } catch (err) {
            // Only propagate errors from the root node
            if (id === rootId) {
                // Wrap non-TestyError exceptions
                if (!(err instanceof TestyError)) {
                    const error = err instanceof Error ? err : new Error(String(err));
                    throw new NodeEvaluationError(`Failed to evaluate node ${id}`, {
                        cause: error,
                        details: {
                            nodeId: id,
                            originalError: error
                        }
                    });
                }
                throw err;
            }
            // Otherwise continue evaluating other nodes
        }
    }

    return results[rootId];
}
```

## Context Building

The context is built by evaluating with expressions first:

```typescript
/**
 * Build context from with expressions.
 *
 * @param testyScript The TestyScript
 * @param outerContext Outer context object
 * @returns Combined context object
 */
function buildWithContext(testyScript: TestyScript, outerContext: Record<string, any>): Record<string, any> {
    const context = { ...outerContext };

    // Evaluate each with expression
    for (const withExpr of testyScript.with) {
        try {
            const result = evaluateScriptNodes(withExpr.nodes, context);
            context[withExpr.name] = result;
        } catch (err) {
            // Wrap non-TestyError exceptions
            if (!(err instanceof TestyError)) {
                const error = err instanceof Error ? err : new Error(String(err));
                throw new ContextEvaluationError(`Failed to evaluate with expression: ${withExpr.name}`,
                    {
                        cause: err,
                        details: {
                            withExpression: withExpr.name,
                            code: withExpr.code,
                            originalError: error
                        }
                    });
            }

            // Re-throw TestyError
            throw err;
        }
    }

    return context;
}
```

## Helper Utilities

### Variable Resolution

```typescript
/**
 * Resolve a variable from context or global scope.
 * 
 * @param ctx Context object
 * @param name Variable name
 * @returns Resolved value
 */
export function resolve(ctx: any, name: string): any {
    return ctx[name] !== undefined ? ctx[name] : eval(name);
}
```

### Tuple Access Constants

```typescript
/**
 * Indices for the tuple representation of ExprNode.
 */
export const PARENT = 0;
export const LOC = 1;
export const EVAL = 2;
```

### Message Template Processing

```typescript
/**
 * Format error message from TestyScript and context.
 *
 * @param testyScript The TestyScript
 * @param context Context object
 * @returns Formatted error message
 */
function formatErrorMessage(testyScript: TestyScript, context: Record<string, any>): string {
    if (!testyScript.msg) {
        return "Validation failed";
    }

    return formatMessage(testyScript.msg.template, context);
}

/**
 * Format a message template with context variables.
 * 
 * @param template Message template with #{var} placeholders
 * @param context Context object with values
 * @returns Formatted message
 */
export function formatMessage(template: string, context: Record<string, any>): string {
    return template.replace(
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
  constructor(message: string, code: string, options?: { cause?: unknown; details?: Record<string, any> }) {
    super(message, options);
    this.name = this.constructor.name;
    this.code = code;
    this.details = options?.details;
  }
  
  code: string;
  details?: Record<string, any>;
}
```

### 1. ValidationError

This is the primary error type representing a legitimate validation failure:

```typescript
// For when testy() expression evaluates to false
class ValidationError extends TestyError {
  constructor(
    message: string,
    public failedTarget: TestyScript,
    public context: Record<string, any>,
    options?: { cause?: unknown; details?: Record<string, any> }
  ) {
    super(message, ErrorCodes.VALIDATION_USER_ERROR, options);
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
class DslSyntaxError extends UserError {}
class ExpressionSyntaxError extends UserError {}
class ContextError extends UserError {}
```

**Purpose**: These errors indicate the developer is using Testy incorrectly. They should be reported with clear guidance on how to fix the issue.

**Examples**:
- Invalid DSL method order (e.g., `.with()` after `.throws()`)
- Invalid JavaScript syntax in testy() expression
- Invalid context variable names/references

```typescript
// Example of throwing a user error
throw new DslSyntaxError(
  'msg() must come before with() in testy DSL',
  ErrorCodes.DSL_SYNTAX_USER_ERROR,
  {
    details: { dslSource: 'testy(x > 5).with("x", 10).msg("Error")' }
  }
);
```

### 3. InternalError

For Testy implementation bugs:

```typescript
// Base class for all internal errors
class InternalError extends TestyError {}

// Specific internal error types
class NodeEvaluationError extends InternalError {}
class DslParserError extends InternalError {}
class TransformationError extends InternalError {}
class ContextEvaluationError extends InternalError {}
class BadValidationExpressionError extends InternalError {}
class UnexpectedError extends InternalError {}
```

**Purpose**: These errors indicate bugs in Testy itself. They should be caught and logged with detailed debugging information, but should not break application execution.

**Examples**:
- Failed to evaluate expression node
- Failed to parse DSL structure
- Failed to transform AST

```typescript
// Example of throwing an internal error
throw new DslParserError(
  'Failed to parse testy DSL',
  ErrorCodes.PARSER_FAILED,
  {
    details: { 
      astNode: node,
      originalError: error
    }
  }
);
```

### Error Handling Strategy

1. **ValidationError**: Allow to propagate up to application code.
2. **UserError**: Report with clear guidance but continue execution.
3. **InternalError**: Log with detailed context but don't break application flow.

```typescript
try {
  // ...
} catch (error) {
  if (error instanceof ValidationError) {
    // Expected validation failure - let it bubble up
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
    const wrappedError = error instanceof Error ? error : new Error(String(error));
    unexpectedError = new UnexpectedError(
      `An unexpected error occurred during validation: ${wrappedError.message}`,
      {
        cause: error,
        details: {
          source: testyScript?.testy?.code || 'unknown',
          context
        }
      });
  }

  // Report the unexpected error but don't throw
  reportUnexpectedError(unexpectedError);
  return true;
}
```

## Implementation Example

Here's a complete example of the validation process with error handling:

```typescript
// Original code
testy(user.profile.age >= minAge)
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

// Transformed TestyScript
const testyScript = {
  testy: {
    code: "user.profile.age >= minAge",
    loc: [1, 10],
    nodes: {
      "1": [2, [0, 4], (ctx, res) => ctx.user !== undefined ? ctx.user : user],
      "2": [3, [0, 12], (ctx, res) => res[1].profile],
      "3": [5, [0, 16], (ctx, res) => res[2].age],
      "4": [5, [20, 6], (ctx, res) => ctx.minAge !== undefined ? ctx.minAge : minAge],
      "5": [null, null, (ctx, res) => res[3] >= res[4]]
    }
  },
  msg: {
    template: "User age #{age} must be at least #{required}",
    loc: [2, 5]
  },
  with: [
    {
      name: "age",
      code: "user.profile.age",
      loc: [3, 7],
      nodes: {
        "1": [2, [0, 4], (ctx, res) => ctx.user !== undefined ? ctx.user : user],
        "2": [3, [0, 12], (ctx, res) => res[1].profile],
        "3": [null, [0, 16], (ctx, res) => res[2].age]
      }
    },
    {
      name: "required",
      code: "config.minAge",
      loc: [4, 7],
      nodes: {
        "1": [2, [0, 6], (ctx, res) => ctx.config !== undefined ? ctx.config : config],
        "2": [null, [0, 13], (ctx, res) => res[1].minAge]
      }
    }
  ]
};

// Verification process
try {
  // 1. Build with context
  const withContext = buildWithContext(testyScript, context);
  // withContext = { ...context, age: 16, required: 18 }
  
  // 2. Evaluate main expression using bottom-up approach
  const result = evaluateScriptNodes(testyScript.testy.nodes, withContext);
  // result = false (16 >= 18)
  
  // 3. Check result (false)
  throw new ValidationError(
    formatErrorMessage(testyScript, withContext),
    testyScript,
    withContext
  );
} catch (error) {
  // 4. Error handling
  if (error instanceof ValidationError) {
    // This is an expected validation failure - bubble up
    throw error;
  }

  // For all other errors (whether user or internal)
  // we log appropriately but don't break app flow
  handleNonValidationError(error, testyScript, context);
  return true;
}
```

## Optimization Benefits

The TestyScript format and its evaluation process provide several performance benefits:

1. **Memory Efficiency**: The tuple-based node representation `[parent, loc, eval]` is more memory-efficient than the object-based representation.

2. **Bottom-Up Evaluation**: The evaluation process uses a bottom-up approach, evaluating nodes in reverse ID order to ensure all children are evaluated before their parents. This is more efficient than recursive traversal.

3. **Reduced Property Access**: Accessing tuple elements by index is faster than accessing object properties by name.

4. **Specialized Evaluators**: Each node has a specialized evaluator function that is optimized for its specific type.

5. **Result Caching**: The results of evaluating each node are cached to avoid redundant computation.

## See Also

- [Testy Target Schema](./testy-target-schema.md)
- [Expression Node Generator](./testy-expression-node-generator.md)
- [Transformation Architecture](./testy-domain-transformation-model.md)
