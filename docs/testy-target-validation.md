# validation: Runtime Expression Verification

This document details the runtime validation process (Layer 6, `packages/runtime/src/layer6/validation.ts`, exported as `__testy_validate` from `@cmdr-dev/testy-runtime`) that evaluates TestyScript structures.

## Overview

The runtime validation system evaluates a TestyScript by:
1. Resolving the calling instance's mode and skipping the check if it is disabled
2. Building the evaluation context from with expressions
3. Evaluating the main expression lazily from the root, with JavaScript short-circuit semantics
4. Handling validation failures with detailed context information (context and the intermediate results of all evaluated nodes)
5. Formatting error messages with template substitution
6. Throwing the failure (`fail-fast`) or reporting it through a reporter (`report-fast`, or an instance `reporter`)

The transformed code calls `__testy_validate(testyScript)` with the TestyScript only; the optional `context` parameter defaults to `{}`, so the context consists of the with() values. Regular identifiers in evaluators read the lexical scope directly (closures), not the context.

The Babel plugin adds `instance: <callee>` to the TestyScript when the called Testy instance is bound in scope (`TestyScript.instance?: { config?: TestyConfig }`). `__testy_validate` reads that instance's live configuration: its `name` (to look up the mode with `getInstanceConfig(name)`), `enabled`, `formatter` and `reporter`.

In the default `fail-fast` mode `__testy_validate` throws the `ValidationError` without formatting or printing it. When a reporter applies (the instance `reporter`, else `LogOnlyReporter` in mode `report-fast`), it formats the error (instance `formatter`, else `GraphFormatter` if `format.formatter` is `'graph'`, else `DefaultFormatter`; see [Graph Formatter](./testy-graph-formatter.md)), calls `reporter.report(formatted, error)` and returns `false`.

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

  // Resolve the calling instance's configuration (live: environment and overrides apply)
  const instanceConfig = testyScript.instance?.config;
  const mode = instanceConfig?.name
    ? getInstanceConfig(instanceConfig.name).mode
    : getRuntimeConfig().mode;

  // Skip if disabled
  if (testyScript.enabled === false ||
      mode === 'disabled' || mode === 'erased' ||
      (instanceConfig && !instanceConfig.enabled)) {
    return true;
  }

  let failure: ValidationError | null = null;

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
      failure = new ValidationError(
        formatErrorMessage(testyScript, withContext),
        testyScript,
        withContext,
        allResults
      );
    }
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

  if (failure) {
    return reportFailure(failure, instanceConfig, mode);
  }
  return true;
}

// Throw (fail-fast) or format and report a validation failure
function reportFailure(error: ValidationError, instanceConfig: TestyConfig | undefined, mode: string | undefined): boolean {
  const reporter = instanceConfig?.reporter ?? (mode === 'report-fast' ? LogOnlyReporter : undefined);

  // Default fail-fast behavior: throw the error itself
  if (!reporter) {
    throw error;
  }

  const formatter: Formatter = instanceConfig?.formatter ??
    (getRuntimeConfig().format?.formatter === 'graph' ? GraphFormatter : DefaultFormatter);

  reporter.report(formatter.format(error), error);   // may throw (e.g. FailFastReporter)
  return false;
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

The evaluation process is lazy and top-down, using the tuple-based node representation. `__testy_validate` uses `evaluateScriptNodesWithResults`, which returns the root result together with the intermediate results of every node that was evaluated. Only the root node is evaluated directly; evaluators read their children through `res[id]`, a `Proxy` that evaluates node `id` on first access and memoizes the value:

```typescript
/**
 * Evaluate script nodes and return both result and all intermediate results.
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

    // Results of the nodes that were actually evaluated
    const results: Record<number, any> = {};
    const inProgress = new Set<number>();

    // Evaluate a node on first access. Evaluators read child values through `res[id]`,
    // so operands JavaScript would skip (the right side of a short-circuited &&, ||, ??,
    // or the untaken branch of a ? b : c) are never evaluated and stay absent from `results`.
    const evaluateNode = (id: number): any => {
        if (id in results) {
            return results[id];
        }
        if (!(id in nodes)) {
            return undefined;
        }
        if (inProgress.has(id)) {
            throw new BadValidationExpressionError(`Cyclic reference while evaluating node ${id}`, {
                details: { nodeId: id }
            });
        }

        inProgress.add(id);
        try {
            // Access the eval function at index 2 of the tuple
            const evalFn = nodes[id][EVAL];
            if (typeof evalFn !== 'function') {
                throw new Error(`Node ${id} has invalid eval function`);
            }

            const value = evalFn(context, lazyResults);
            results[id] = value;
            return value;
        } catch (err) {
            // Wrap non-TestyError exceptions; errors from nested nodes are already wrapped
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
        } finally {
            inProgress.delete(id);
        }
    };

    // The `res` argument handed to evaluators: numeric keys evaluate nodes on demand
    const lazyResults = new Proxy(results, {
        get(target, key) {
            if (typeof key === 'string' && /^\d+$/.test(key)) {
                return evaluateNode(Number(key));
            }
            return Reflect.get(target, key);
        }
    });

    evaluateNode(rootId);
    return { result: results[rootId], results };
}
```

Every node is evaluated at most once. Because the generated evaluators use JavaScript's own operators on `res[...]` (`res[2] && res[3]`, `res[2] ?? res[3]`, `res[2] ? res[3] : res[4]`), `&&`, `||`, `??` and `?:` short-circuit: skipped operands, and their sub-expressions, are never evaluated and are absent from `results` and from `error.results`. A guard such as `testy(user && user.name)` with `user === null` therefore fails with a normal `ValidationError` (result `null`), and the formatters show the skipped operand as not evaluated:

```
testy(user && user.name):
1. user && user.name → null ✗
2. user → null ✗
3. user.name → (not evaluated)
```

`DefaultFormatter` prints a skipped operand as `N. <expr> → (not evaluated)` (no `✗`, its sub-expressions omitted); `GraphFormatter` prints `└─ <expr> (not evaluated)` without children.

Method calls (`obj.method(...)` and computed `obj[k](...)`) are generated as `res[calleeId].call(res[objectId], ...args)`, so the callee node (`obj.method`) is evaluated too and `this` is preserved. Expression types without an evaluator (*planned / not yet implemented*) fail when evaluated, which surfaces as a `NodeEvaluationError` (`Failed to evaluate node <id>`, with the original error as `cause`): array and object literals, sequence and `new` expressions throw `Unsupported expression: [ArrayExpression]` (the node's placeholder code, e.g. `[ObjectExpression]`).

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
        // Check if variable exists in context
        if (Object.hasOwn(context, varName)) {
            const value = context[varName];
            return typeof value === 'string' ? value : String(value);
        } else {
            // Return the placeholder as-is if variable not found
            return match;
        }
    });
}
```

A placeholder without a matching context entry is left as-is. In transformed code this does not happen: the Babel plugin rejects a template variable without a matching `.with()` at build time (`ContextError`, `Message template variable not found: <name>`).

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

**Purpose**: These errors should bubble up to application code since they represent actual business rule violations that the application needs to handle. They are thrown in `fail-fast` mode (the default); in `report-fast` mode or with an instance `reporter` they are passed to the reporter instead.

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

**Purpose**: These errors indicate the developer is using Testy incorrectly. They should be reported with clear guidance on how to fix the issue. In practice they are raised at build time (Layers 2-4) and fail the build; the runtime handles them if they occur.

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

(At build time the Babel plugin instead fails the build with a code frame for user and internal errors; see [Transformation Architecture](./testy-transformation-architecture.md).)

## Implementation Example

Here's a complete example of the validation process:

```typescript
// Original code
import { testy } from '@cmdr-dev/testy';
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
  },
  instance: testy
});

// Verification process inside __testy_validate (context defaults to {})
// 1. Build with context
//    withContext = { age: 16, required: 18 }
//    withResults = { 6: 16, 7: { age: 16 }, 8: user, 9: 18, 10: config }
//
// 2. Evaluate main expression lazily from the root: node 1 reads res[2]
//    (which reads res[3], which reads res[4]) and then res[5]
//    result = false (16 >= 18)
//
// 3. Throw ValidationError (the `testy` instance runs in the default fail-fast mode)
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

2. **Lazy Evaluation**: Only the root node is evaluated directly; children are evaluated on first access through `res[id]`. Operands skipped by `&&`, `||`, `??` and `?:` are never evaluated, matching JavaScript semantics.

3. **Reduced Property Access**: Accessing tuple elements by index is faster than accessing object properties by name.

4. **Specialized Evaluators**: Each node has a specialized evaluator function that is optimized for its specific type.

5. **Result Caching**: The results of evaluating each node are memoized in `results`, so no node is evaluated twice; the same map (evaluated nodes only) is attached to the `ValidationError` for error reporting.

## See Also

- [Testy Target Schema](./testy-target-schema.md)
- [Expression Node Generator](./testy-expression-node-generator.md)
- [Transformation Architecture](./testy-transformation-architecture.md)
- [Transformation Domain Model](./testy-domain-transformation-model.md)
- [Graph Formatter](./testy-graph-formatter.md)
