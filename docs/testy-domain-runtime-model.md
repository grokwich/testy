# Testy Runtime Model

## Introduction

The Testy runtime model describes how validation expressions are evaluated at runtime, how the validation process works, and how errors are handled. This document details the runtime execution model, expression evaluation, validation process, and error handling model of the Testy system.

## Runtime Execution Model

The runtime execution of Testy validations involves several components working together to evaluate invariants and report violations.

### Execution Flow

```mermaid
sequenceDiagram
    participant App as Application Code
    participant Testy as __testy_validate
    participant Context as Context Builder
    participant Evaluator as Expression Evaluator
    participant Reporter as Error Reporter

    App->>Testy: Call __testy_validate(testyTarget)
    Testy->>Testy: Check if validation is enabled
    alt Validation is disabled
        Testy-->>App: Return true (skip validation)
    else Validation is enabled
        Testy->>Context: Build context from with expressions
        Context->>Evaluator: Evaluate with expressions
        Evaluator-->>Context: Return with expression results
        Context-->>Testy: Return combined context
        Testy->>Evaluator: Evaluate validation expression
        alt Expression evaluates to true
            Evaluator-->>Testy: Return true
            Testy-->>App: Return true (validation passed)
        else Expression evaluates to false
            Evaluator-->>Testy: Return false
            Testy->>Reporter: Create ValidationError
            Reporter-->>Testy: Return formatted error
            Testy->>App: Throw ValidationError (validation failed)
        end
    end
```

### Components

1. **Application Code**: The code that calls `__testy_validate` with a TestyTarget
2. **__testy_validate**: The main validation function that orchestrates the validation process
3. **Context Builder**: Builds the execution context from with expressions
4. **Expression Evaluator**: Evaluates expressions in the given context
5. **Error Reporter**: Formats and reports errors

## Expression Evaluation

Expression evaluation is the core of the runtime validation process. It involves evaluating the invariant expression and any with expressions in the appropriate context.

### Expression Nodes

Expression nodes are the building blocks of expression evaluation. Each node represents a part of the expression and has an evaluator function that computes its value.

#### Node Structure

```typescript
interface ExprNode {
  code: string;
  parent: number | null;
  eval: (ctx: any, res: Record<number, any>) => any;
}
```

#### Node Types

- **Root Node**: The top-level node with no parent
- **Identifier Node**: Represents a variable or property name
- **Literal Node**: Represents a literal value (number, string, boolean, etc.)
- **Binary Operation Node**: Represents a binary operation (e.g., `+`, `-`, `*`, `/`, `>`, `<`, etc.)
- **Logical Operation Node**: Represents a logical operation (e.g., `&&`, `||`)
- **Member Expression Node**: Represents a property access (e.g., `obj.prop`)
- **Call Expression Node**: Represents a function call (e.g., `func()`)

### Evaluation Process

The evaluation process starts from the root node and recursively evaluates all child nodes:

1. Check if the node's result is already cached; if so, return it
2. Find all child nodes (nodes that have this node as their parent)
3. Recursively evaluate each child node and cache its result
4. Evaluate this node using its evaluator function and the cached child results
5. Cache and return the result

```typescript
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

  // Find child nodes
  const children = Object.entries(nodes)
    .filter(([_, n]) => n.parent === nodeId)
    .map(([id]) => Number(id));

  // Evaluate child nodes first
  for (const childId of children) {
    results[childId] = evaluateNode(childId, nodes, context, results);
  }

  // Evaluate this node
  results[nodeId] = node.eval(context, results);
  return results[nodeId];
}
```

### Context Propagation

The execution context is built from the with expressions and passed to the expression evaluator. Each with expression is evaluated in order, with each expression having access to the results of previous expressions.

```typescript
function buildWithContext(
  testyTarget: TestyTarget,
  outerContext: Record<string, any>
): Record<string, any> {
  const context = { ...outerContext };

  // Evaluate each with expression
  for (const withExpr of testyTarget.with) {
    const result = evaluateExpression(withExpr.nodes, context);
    context[withExpr.name] = result;
  }

  return context;
}
```

### Optimized Evaluation Strategies

Testy uses several strategies to optimize expression evaluation:

#### Result Caching

The results of evaluating each node are cached to avoid redundant computation. This is particularly important for complex expressions with shared subexpressions.

#### Specialized Evaluators

Different types of expressions have specialized evaluator functions that are optimized for their specific semantics:

- **Identifier Evaluator**: Looks up the identifier in the context
- **Literal Evaluator**: Returns the literal value
- **Binary Operation Evaluator**: Evaluates the left and right operands and applies the operator
- **Logical Operation Evaluator**: Evaluates the left operand and, if necessary, the right operand (short-circuit evaluation)
- **Member Expression Evaluator**: Evaluates the object and accesses the property
- **Call Expression Evaluator**: Evaluates the function and arguments and calls the function

#### Short-Circuit Evaluation

Logical operations (`&&` and `||`) use short-circuit evaluation to avoid unnecessary computation:

- For `&&`, if the left operand is falsy, the right operand is not evaluated
- For `||`, if the left operand is truthy, the right operand is not evaluated

## Validation Process

The validation process is the high-level workflow that orchestrates the evaluation of invariants and the reporting of violations.

### __testy_validate Function

The `__testy_validate` function is the entry point for the validation process. It takes a TestyTarget and an optional context object, and returns true if the validation passes or throws a ValidationError if it fails.

```typescript
function __testy_validate(
  testyTarget: TestyTarget,
  context: Record<string, any> = {}
): boolean {
  // Skip if disabled
  if (testyTarget.enabled === false) {
    return true;
  }

  try {
    // First evaluate with expressions to build context
    const withContext = buildWithContext(testyTarget, context);

    // Then evaluate main expression
    const result = evaluateExpression(testyTarget.validation.nodes, withContext);

    // Check result
    if (!result) {
      throw new ValidationError(
        formatErrorMessage(testyTarget, withContext),
        testyTarget
      );
    }
    return true;
  } catch (err) {
    // Handle errors based on their type
    // ...
  }
}
```

### Validation Workflow

The validation workflow consists of the following steps:

1. **Check if validation is enabled**: If validation is disabled, return true
2. **Build context from with expressions**: Evaluate with expressions and build the execution context
3. **Evaluate the validation expression**: Evaluate the invariant expression in the built context
4. **Check the result**: If the result is true, validation passes; if false, validation fails
5. **Handle errors**: If an error occurs during validation, handle it based on its type

### Success and Failure Paths

#### Success Path

If the invariant holds true, the `__testy_validate` function returns true, and execution continues normally.

```typescript
// Invariant holds true
const result = __testy_validate(testyTarget, context);
// result === true
```

#### Failure Path

If the invariant is violated, the `__testy_validate` function throws a ValidationError with detailed information about the failure.

```typescript
try {
  __testy_validate(testyTarget, context);
} catch (err) {
  if (err instanceof ValidationError) {
    // Handle validation failure
    console.error(err.message);
    // Access detailed information
    console.error(err.failedTarget);
    console.error(err.details);
  }
}
```

### Error Generation and Propagation

When a validation fails, a ValidationError is generated with detailed information about the failure:

```typescript
throw new ValidationError(
  formatErrorMessage(testyTarget, withContext),
  testyTarget,
  {
    details: {
      context: withContext
    }
  }
);
```

The error message is formatted using the message template (if provided) and the context values:

```typescript
function formatErrorMessage(
  testyTarget: TestyTarget,
  context: Record<string, any>
): string {
  if (!testyTarget.msg) {
    return "Validation failed";
  }

  return formatMessage(testyTarget.msg.template, context);
}
```

## Error Handling Model

The error handling model of Testy is designed to provide detailed, actionable information about validation failures and other errors that may occur during the validation process.

### Error Hierarchy

Testy uses a hierarchical error model to categorize errors based on their source and severity:

```mermaid
graph TD
    A[Error] --> B[TestyError]
    B --> C[UserError]
    B --> D[InternalError]
    C --> E[ValidationError]
    C --> F[DslSyntaxError]
    C --> G[ExpressionSyntaxError]
    C --> H[ContextError]
    D --> I[NodeEvaluationError]
    D --> J[ContextEvaluationError]
    D --> K[TransformationError]
    D --> L[BadValidationExpressionError]
    D --> M[UnexpectedError]
```

#### TestyError

The base class for all Testy-specific errors. It extends the standard Error class and adds Testy-specific properties.

```typescript
class TestyError extends Error {
  code: string;
  details?: Record<string, any>;

  constructor(
    message: string,
    code: string,
    options?: { cause?: unknown; details?: Record<string, any> }
  ) {
    super(message, options);
    this.name = this.constructor.name;
    this.code = code;
    this.details = options?.details;
  }
}
```

#### UserError

The base class for errors caused by incorrect usage of the Testy API. These errors indicate that the developer needs to fix their code.

```typescript
class UserError extends TestyError {
  constructor(
    message: string,
    code: string,
    options?: { cause?: unknown; details?: Record<string, any> }
  ) {
    super(message, code, options);
  }
}
```

#### InternalError

The base class for errors caused by internal issues in the Testy system. These errors indicate that there may be a bug in Testy itself.

```typescript
class InternalError extends TestyError {
  constructor(
    message: string,
    code: string,
    options?: { cause?: unknown; details?: Record<string, any> }
  ) {
    super(message, code, options);
  }
}
```

### Error Categorization

Errors in Testy are categorized into two main types:

#### User Errors

User errors are caused by incorrect usage of the Testy API. They include:

- **ValidationError**: The invariant was violated
- **DslSyntaxError**: The DSL usage is incorrect
- **ExpressionSyntaxError**: The expression syntax is invalid
- **ContextError**: There is an issue with the context (e.g., missing variable)

User errors are reported to the developer with helpful guidance on how to fix the issue.

#### Internal Errors

Internal errors are caused by issues within the Testy system itself. They include:

- **NodeEvaluationError**: Failed to evaluate an expression node
- **ContextEvaluationError**: Failed to evaluate a with expression
- **TransformationError**: Failed to transform the DSL
- **BadValidationExpressionError**: The validation expression is malformed
- **UnexpectedError**: An unexpected error occurred

Internal errors are reported with detailed diagnostic information to help identify and fix the issue.

### Error Details and Context Capture

Testy errors include detailed information about the context in which the error occurred:

#### ValidationError

```typescript
class ValidationError extends UserError {
  failedTarget: TestyTarget;

  constructor(
    message: string,
    failedTarget: TestyTarget,
    options?: { cause?: unknown; details?: Record<string, any> }
  ) {
    super(message, ErrorCodes.VALIDATION_USER_ERROR, options);
    this.failedTarget = failedTarget;
  }
}
```

The ValidationError includes:

- The error message (formatted using the message template)
- The TestyTarget that failed validation
- The context in which the validation failed
- The cause of the error (if applicable)
- Additional details about the error

#### NodeEvaluationError

```typescript
class NodeEvaluationError extends InternalError {
  constructor(
    message: string,
    options?: { cause?: unknown; details?: Record<string, any> }
  ) {
    super(message, ErrorCodes.NODE_EVALUATION_INTERNAL_ERROR, options);
  }
}
```

The NodeEvaluationError includes:

- The error message
- The node ID that failed evaluation
- The code of the node
- The error that caused the evaluation to fail
- The results of evaluating other nodes (if available)

### Debugging Capabilities

Testy provides several features to aid in debugging validation failures:

#### Detailed Error Messages

Error messages are designed to be informative and actionable. They include:

- The invariant expression that failed
- The values of relevant variables at the time of failure
- The location in the source code where the invariant was defined
- Guidance on how to fix the issue (for user errors)

#### Error Codes

Each error type has a unique error code that can be used to identify the type of error:

```typescript
enum ErrorCodes {
  // User errors
  VALIDATION_USER_ERROR = "VALIDATION_USER_ERROR",
  DSL_SYNTAX_USER_ERROR = "DSL_SYNTAX_USER_ERROR",
  EXPRESSION_SYNTAX_USER_ERROR = "EXPRESSION_SYNTAX_USER_ERROR",
  CONTEXT_USER_ERROR = "CONTEXT_USER_ERROR",

  // Internal errors
  NODE_EVALUATION_INTERNAL_ERROR = "NODE_EVALUATION_INTERNAL_ERROR",
  CONTEXT_EVALUATION_INTERNAL_ERROR = "CONTEXT_EVALUATION_INTERNAL_ERROR",
  TRANSFORMATION_INTERNAL_ERROR = "TRANSFORMATION_INTERNAL_ERROR",
  BAD_VALIDATION_EXPRESSION_INTERNAL_ERROR = "BAD_VALIDATION_EXPRESSION_INTERNAL_ERROR",
  UNEXPECTED_INTERNAL_ERROR = "UNEXPECTED_INTERNAL_ERROR"
}
```

#### Error Reporting

Errors are reported through a configurable reporting system. By default, errors are logged to the console, but custom reporters can be provided to integrate with other logging systems or error tracking services.

```typescript
interface Reporter {
  report(error: Error): void;
}

class ConsoleReporter implements Reporter {
  report(error: Error): void {
    if (error instanceof UserError) {
      console.error("Testy Usage Error:", {
        message: error.message,
        code: error.code,
        details: error.details,
        help: getErrorGuidance(error)
      });
    } else if (error instanceof InternalError) {
      console.error("Testy Internal Error:", {
        message: error.message,
        code: error.code,
        details: error.details,
        stack: error.stack
      });
    } else {
      console.error("Unexpected Error:", error);
    }
  }
}
```

#### Error Guidance

For user errors, Testy provides guidance on how to fix the issue:

```typescript
function getErrorGuidance(error: UserError): string {
  switch (error.code) {
    case ErrorCodes.DSL_SYNTAX_USER_ERROR:
      return "Check the order of your chain methods. The correct order is: testy() → msg() → with() → throws()";
    case ErrorCodes.EXPRESSION_SYNTAX_USER_ERROR:
      return "The expression contains syntax errors. Check for missing parentheses, operators, or typos.";
    case ErrorCodes.CONTEXT_USER_ERROR:
      return "Check that all variables referenced in your template are properly defined with .with() calls.";
    default:
      return "See the documentation for correct usage.";
  }
}
```

## Conclusion

The runtime model of Testy provides a robust, efficient system for evaluating invariants and reporting violations. By using a hierarchical error model, detailed context capture, and optimized evaluation strategies, Testy ensures that validation failures are reported with actionable information to help developers fix issues quickly.
