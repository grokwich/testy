# validation: Runtime Expression Verification

This document details the runtime validation process (Layer 6, `packages/runtime/src/layer6/validation.ts`, exported as `__testy_validate` from `@cmdr-dev/testy-runtime`) that evaluates TestyScript structures.

## Overview

The runtime validation system evaluates a TestyScript by:
1. Building the evaluation context from with expressions
2. Evaluating the main expression using an optimized bottom-up approach
3. Handling validation failures with detailed context information (context and all intermediate node results)
4. Formatting error messages with template substitution

The transformed code calls `__testy_validate(testyScript)` with the TestyScript only; the optional `context` parameter defaults to `{}`, so the context consists of the with() values. Regular identifiers in evaluators read the lexical scope directly (closures), not the context.

`__testy_validate` throws the `ValidationError`; it does not itself call a `Formatter` or `Reporter`. Rendering a `ValidationError` is done by the formatters in the same package (`DefaultFormatter`, `GraphFormatter`, see [Graph Formatter](./testy-graph-formatter.md)).

## Entry Point

```typescript
export function __testy_validate(
  testyScript: TestyScript | undefined,
  context: Record<string, any> = {}
): boolean {
  // Invalid script (likely a transformation bug)
  if (!testyScript || !testyScript.testy || !testyScript.testy.nodes) {
    throw new Error(
      'Testy validation called with invalid target. This is likely a bug in the Babel ' +
      'transformation. Please report this issue with a reproducible example.'
    );
  }

  // Skip if disabled
  if (testyScript.enabled === false) return true;
  
  try {
    // First evaluate with expressions to build context (and collect their node results)
    const { context: withContext, results: withResults } = buildWithContextAndResults(testyScript, context);
    
    // Then evaluate main expression with results tracking
    const { result, results: mainResults } = evaluateScriptNodesWithResults(
      testyScript.testy.nodes,
      withContext
    );

    // Combine all results for error reporting
    const allResults = { ...withResults, ...mainResults };
    
    // Check result
    if (!result) {
      throw new ValidationError(
        formatErrorMessage(testyScript, withContext),
        testyScript,
        withContext,
        allResults
      );
    }
    
    return true;
  } catch (err) {
    // Primary validation failures bubble up
    if (err instanceof ValidationError) {
      throw err;
    }

    // Internal errors (including NodeEvaluationError and ContextEvaluationError) propagate
    if (err instanceof InternalError) {
      throw err;
    }

    // User errors are reported but don't throw
    if (err instanceof UserError) {
      reportUserError(err);
      return true;
    }

    // Any other error is wrapped, reported, and re-thrown
    const wrappedError = err instanceof Error ? err : new Error(String(err));
    const unexpectedError = new UnexpectedError(
      `An unexpected error occurred during validation: ${wrappedError.message}`,
      {
        cause: err,
        details: {
          source: testyScript?.testy?.code || 'unknown',
          context
        }
      });

    reportUnexpectedError(unexpectedError);
    throw unexpectedError;
  }
}

// Specialized error reporting functions (via the shared logger)
function reportUserError(error: UserError): void {
  logger.error('Testy Usage Error:', {
    message: error.message,
    code: error.code,
    details: error.details,
    // Add helpful guidance based on error type
    help: getErrorGuidance(error)
  });
}

function reportUnexpectedError(error: InternalError): void {
  logger.error('Testy Internal Error:', {
    message: error.message,
    code: error.code,
    details: error.details,
    stack: error.stack
  });
}

// Helper to get user-friendly guidance for common errors
function getErrorGuidance(error: UserError): string {
  switch (error.code) {
    case ErrorCodes.DSL_SYNTAX_USER_ERROR:
      return 'Check the order of your chain methods. The correct order is: testy() → msg() → with() → throws()';
    case ErrorCodes.EXPRESSION_SYNTAX_USER_ERROR:
      return 'The expression contains syntax errors. Check for missing parentheses, operators, or typos.';
    case ErrorCodes.CONTEXT_USER_ERROR:
      return 'Check that all variables referenced in your template are properly defined with .with() calls.';
    default:
      return 'See the documentation for correct usage.';
  }
}
```

The `throws` entry of a TestyScript is not evaluated by the runtime yet (*planned / not yet implemented*).

## Optimized Expression Evaluation Process

The evaluation process uses a bottom-up approach with tuple-based node representation. `__testy_validate` uses `evaluateScriptNodesWithResults`, which returns the root result together with all intermediate results (a result-less `evaluateScriptNodes` variant with the same logic also exists in the module but is not used):

```typescript
/**
 * Evaluate script nodes in bottom-up order and return both result and all intermediate results.
 * Nodes are evaluated in reverse ID order: the node generator assigns IDs top-down,
 * so every child has a higher ID than its parent and is evaluated first.
 *
 * @param nodes Script nodes in tuple format
 * @param context Context object
 * @returns Object with result and results map
 */
function evaluateScriptNodesWithResults(
    nodes: TestyScriptNodes,
    context: Record<string, any>
): { result: any; results: Record<number, any> } {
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
            // Wrap non-TestyError exceptions and propagate all evaluation errors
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
    }

    return { result: results[rootId], results };
}
```

Every node is evaluated exactly once, including both operands of `&&`, `||` and the branches of method calls. There is no short-circuiting: a guard such as `testy(user && user.name)` with `user === null` fails with a `NodeEvaluationError` (from `res[..].name`) instead of evaluating to `null`.

## Context Building

The context is built by evaluating with expressions first, in chain order. Each with() result is added to the context under its name, so later with() expressions (and context arrow functions) can read earlier ones:

```typescript
/**
 * Build context from with expressions and return both context and all evaluation results.
 *
 * @param testyScript The TestyScript
 * @param outerContext Outer context object
 * @returns Object with context and results
 */
function buildWithContextAndResults(
    testyScript: TestyScript,
    outerContext: Record<string, any>
): { context: Record<string, any>; results: Record<number, any> } {
    const context = { ...outerContext };
    const allResults: Record<number, any> = {};

    // Evaluate each with expression
    for (const withExpr of testyScript.with) {
        try {
            const { result, results } = evaluateScriptNodesWithResults(withExpr.nodes, context);
            context[withExpr.name] = result;
            // Merge results from this with expression
            Object.assign(allResults, results);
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

            // Re-throw TestyError (e.g. NodeEvaluationError from a with() node)
            throw err;
        }
    }

    return { context, results: allResults };
}
```

Because node evaluation errors are already wrapped as `NodeEvaluationError` (a `TestyError`), a failing with() expression normally surfaces as `NodeEvaluationError`, not `ContextEvaluationError`.

## Helper Utilities

### Tuple Access Constants

Defined in `packages/core/src/layer1/constants.ts`:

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
 * This resolves #{context_variables} to their actual values.
 *
 * @param testyScript The TestyScript
 * @param context Context object
 * @returns Formatted message with resolved variables
 */
function formatErrorMessage(testyScript: TestyScript, context: Record<string, any>): string {
    if (!testyScript.msg) {
        return "Test validation failed";
    }

    // Process #{variable} placeholders and resolve to actual values
    return testyScript.msg.template.replace(/#\{([^}]+)\}/g, (match, varName) => {
        if (context.hasOwnProperty(varName)) {
            const value = context[varName];
            return typeof value === 'string' ? value : String(value);
        } else {
            // Return the placeholder as-is if variable not found
            return match;
        }
    });
}
```

`@cmdr-dev/testy-core` also exports a `formatMessage(template, context)` utility (`packages/core/src/layer1/utils.ts`) that renders missing variables as `<name>`; the runtime does not use it.

## Error Handling

Testy uses a three-tier error handling system to clearly distinguish between different types of errors. All classes are defined in `packages/core/src/layer1/errors.ts`:

```typescript
// Base error class for all Testy errors
class TestyError extends Error {
  code: ErrorCode;                  // one of ErrorCodes
  details?: Record<string, any>;

  constructor(message: string, code: ErrorCode, options: { cause?: unknown; details?: Record<string, any> } = {}) {
    super(message, options);
    this.name = this.constructor.name;
    this.code = code;
    this.details = options?.details;
  }
}
```

### 1. ValidationError

This is the primary error type representing a legitimate validation failure:

```typescript
// For when testy() expression evaluates to a falsy value
class ValidationError extends TestyError {
  readonly failedTarget: TestyScript;          // The TestyScript that failed
  readonly context: Record<string, any>;       // Context at failure (with() values)
  readonly results: Record<number, any>;       // Intermediate result per node ID

  constructor(
    message: string,
    failedTarget: TestyScript,
    context: Record<string, any>,
    results: Record<number, any> = {},
    options: { cause?: unknown; details?: Record<string, any> } = {}
  ) {
    // context and results are also merged into details
    super(message, ErrorCodes.VALIDATION_ERROR, { ...options, details: { ...options.details, context, results } });
  }
}
```

**Purpose**: These errors should bubble up to application code since they represent actual business rule violations that the application needs to handle.

**Example**: When `age >= minAge` evaluates to false.

### 2. UserError

For mistakes in using the Testy API:

```typescript
// Abstract base class for all user errors
abstract class UserError extends TestyError {}

// Specific user error types (constructor: (message, options))
class DslSyntaxError extends UserError {}        // DSL_SYNTAX_USER_ERROR
class ExpressionSyntaxError extends UserError {} // EXPRESSION_SYNTAX_USER_ERROR
class ContextError extends UserError {}          // CONTEXT_USER_ERROR
```

**Purpose**: These errors indicate the developer is using Testy incorrectly. They should be reported with clear guidance on how to fix the issue. In practice they are raised at build time by the Babel plugin (Layers 3-4); the runtime handles them if they occur.

**Examples**:
- Template variable that is not a valid identifier (e.g. `#{user.age}`)
- Invalid JavaScript syntax in a testy() expression
- Template variable without a matching `.with()`, or a `.with()` that references a later `.with()`

```typescript
// Example of throwing a user error
throw new ContextError(
  `Message template variable not found: ${variable}`,
  {
    details: { variable, template, withVariables }
  }
);
```

### 3. InternalError

For Testy implementation bugs:

```typescript
// Abstract base class for all internal errors
abstract class InternalError extends TestyError {}

// Specific internal error types (constructor: (message, options))
class NodeEvaluationError extends InternalError {}          // NODE_EVALUATION_INTERNAL_ERROR
class DslParserError extends InternalError {}               // DSL_PARSER_INTERNAL_ERROR
class TransformationError extends InternalError {}          // TRANSFORMATION_INTERNAL_ERROR
class ContextEvaluationError extends InternalError {}       // CONTEXT_EVALUATION_INTERNAL_ERROR
class BadValidationExpressionError extends InternalError {} // BAD_VALIDATION_EXPRESSION_INTERNAL_ERROR
class UnexpectedError extends InternalError {}              // UNEXPECTED_INTERNAL_ERROR
```

**Purpose**: These errors indicate bugs in Testy itself or an exception thrown while evaluating an expression node (e.g. reading a property of `null`). They carry detailed debugging information.

**Examples**:
- Failed to evaluate expression node
- Failed to evaluate a with() expression
- Expression without a root node

```typescript
// Example of throwing an internal error
throw new NodeEvaluationError(
  `Failed to evaluate node ${id}`,
  {
    cause: error,
    details: { 
      nodeId: id,
      originalError: error
    }
  }
);
```

### Error Handling Strategy

At runtime:

1. **ValidationError**: Propagate to application code.
2. **InternalError**: Propagate to application code (evaluation failures are not swallowed).
3. **UserError**: Report with clear guidance (logged as `Testy Usage Error`) and return `true`.
4. **Any other error**: Wrap in `UnexpectedError`, report (logged as `Testy Internal Error`), and re-throw.

(At build time the Babel plugin instead logs user and internal errors and continues; see [Transformation Architecture](./testy-transformation-architecture.md).)

## Implementation Example

Here's a complete example of the validation process:

```typescript
// Original code
const user = { profile: { age: 16 } };
const minAge = 18;
const config = { minAge: 18 };

testy(user.profile.age >= minAge)
  .msg('User age #{age} must be at least #{required}')
  .with('age', user.profile.age)
  .with('required', config.minAge);

// Transformed TestyScript (the testy() line is line 5)
__testy_validate({
  testy: {
    code: "user.profile.age >= minAge",
    loc: [5, 6],
    nodes: {
      1: [null, null, (ctx, res) => res[2] >= res[5]],
      2: [1, [0, 16], (ctx, res) => res[3].age],
      3: [2, [0, 12], (ctx, res) => res[4].profile],
      4: [3, [0, 4], (ctx, res) => user],
      5: [1, [20, 6], (ctx, res) => minAge]
    }
  },
  with: [
    {
      name: "age",
      code: "user.profile.age",
      loc: [7, 15],
      nodes: {
        6: [null, null, (ctx, res) => res[7].age],
        7: [6, [0, 12], (ctx, res) => res[8].profile],
        8: [7, [0, 4], (ctx, res) => user]
      }
    },
    {
      name: "required",
      code: "config.minAge",
      loc: [8, 20],
      nodes: {
        9: [null, null, (ctx, res) => res[10].minAge],
        10: [9, [0, 6], (ctx, res) => config]
      }
    }
  ],
  msg: {
    template: "User age #{age} must be at least #{required}",
    loc: [6, 7]
  }
});

// Verification process inside __testy_validate (context defaults to {})
// 1. Build with context
//    withContext = { age: 16, required: 18 }
//    withResults = { 6: 16, 7: { age: 16 }, 8: user, 9: 18, 10: config }
//
// 2. Evaluate main expression bottom-up (5, 4, 3, 2, 1)
//    result = false (16 >= 18)
//
// 3. Throw ValidationError
//    message:      "User age 16 must be at least 18"
//    failedTarget: the TestyScript above
//    context:      { age: 16, required: 18 }
//    results:      { 1: false, 2: 16, 3: { age: 16 }, 4: user, 5: 18, 6: 16, ... }
//
// 4. The ValidationError propagates to the application code
```

## Optimization Benefits

The TestyScript format and its evaluation process provide several performance benefits:

1. **Memory Efficiency**: The tuple-based node representation `[parent, loc, eval]` is more memory-efficient than the object-based representation.

2. **Bottom-Up Evaluation**: The evaluation process uses a bottom-up approach, evaluating nodes in reverse ID order to ensure all children are evaluated before their parents. This is more efficient than recursive traversal. (Trade-off: no short-circuit evaluation, see above.)

3. **Reduced Property Access**: Accessing tuple elements by index is faster than accessing object properties by name.

4. **Specialized Evaluators**: Each node has a specialized evaluator function that is optimized for its specific type.

5. **Result Caching**: The results of evaluating each node are stored in `results` and reused by parent nodes, so no node is evaluated twice; the same map is attached to the `ValidationError` for error reporting.

## See Also

- [Testy Target Schema](./testy-target-schema.md)
- [Expression Node Generator](./testy-expression-node-generator.md)
- [Transformation Architecture](./testy-transformation-architecture.md)
- [Transformation Domain Model](./testy-domain-transformation-model.md)
- [Graph Formatter](./testy-graph-formatter.md)
