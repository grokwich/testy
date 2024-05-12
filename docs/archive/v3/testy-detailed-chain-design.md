# Testy: Verification Chain Design

## Overview

The verification chain system provides a fluent API for building verifications while maintaining lazy evaluation and efficient execution. The system is built in layers, with clear separation of concerns between chain building, transformation, and runtime verification.

## System Architecture

### 1. Chain Building Layer (`@cmdr-dev/testy-core`)

The chain building layer provides the core interfaces and classes for constructing verification chains:

```typescript
interface VerifyChain<T> {
  msg(template: string, location?: Location): VerifyChain<T>;
  with(name: string, expression: any, location?: Location): VerifyChain<T>;
  throws(errorType: any, location?: Location): VerifyChain<T>;
  toChainData(): VerifyChainData;
}

class VerifyChainBuilder<T> implements VerifyChain<T> {
  private chainData: VerifyChainData;
  
  constructor(expression: string, location: Location) {
    this.chainData = {
      expression: { code: expression, location },
      withValues: []
    };
  }
  
  // Implementation of chain methods...
}
```

### 2. Expression Building Layer (`@cmdr-dev/testy-babel-plugin`)

The expression building layer handles converting expressions into AST nodes and evaluator functions:

```typescript
interface ExpressionBuilder {
  buildNodes(expression: Expression): {
    nodes: Record<string, ExpressionNode>;
    rootNode: string;
    evalOrder: string[];
  };
  
  buildEvaluator(expression: Expression): string;
}
```

### 3. Chain Transformation Layer (`@cmdr-dev/testy-babel-plugin`)

The transformation layer converts chain data into the final VerifyInput structure:

```typescript
interface ChainTransformer {
  transformChain(chainData: VerifyChainData): {
    verifyInput: VerifyInput;
    ast: Expression;
  };
}
```

## Core Types

### Chain Data Structure

```typescript
interface VerifyChainData {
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
}
```

### Verification Input Structure

```typescript
interface VerifyInput {
  chain: {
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
  
  evaluators: {
    main: (context: Record<string, any>) => any;
    withExpressions: Array<{
      name: string;
      evaluate: (context: Record<string, any>) => any;
    }>;
  };
  
  ast: {
    code: string;
    nodes: Record<string, ExpressionNode>;
    rootNode: string;
    evalOrder: string[];
  };
}
```

### AST Node Structure

```typescript
interface ExpressionNode {
  code: string;
  dependencies: string[];
}
```

## Processing Pipeline

### 1. Chain Building

When the developer writes a verification chain:

```typescript
verify(user.age > minAge)
  .msg('User age must be at least #{minAge}')
  .with('userAge', user.profile.age)
  .with('minAge', config.minAge);
```

The Babel plugin creates a VerifyChainBuilder:

```typescript
const builder = new VerifyChainBuilder(
  'user.age > minAge',
  { line: 1, column: 1 }
);

builder
  .msg('User age must be at least #{minAge}')
  .with('userAge', user.profile.age)
  .with('minAge', config.minAge);

const chainData = builder.toChainData();
```

### 2. Expression Building

The expression builder processes each expression:

```typescript
const mainAst = expressionBuilder.buildNodes(chainData.expression.code);
const mainEval = expressionBuilder.buildEvaluator(chainData.expression.code);

const withAsts = chainData.withValues.map(w => ({
  name: w.name,
  ast: expressionBuilder.buildNodes(w.code),
  evaluator: expressionBuilder.buildEvaluator(w.code)
}));
```

### 3. Chain Transformation

The chain transformer combines everything into the final structure:

```typescript
const { verifyInput, ast } = chainTransformer.transformChain(chainData);
```

### 4. Runtime Verification

The `_testy_verify` function executes the transformed chain:

```typescript
function _testy_verify(input: VerifyInput): boolean {
  if (!config.enabled) return true;
  
  const context = {};
  
  // Process with expressions
  for (const withExpr of input.evaluators.withExpressions) {
    context[withExpr.name] = withExpr.evaluate(context);
  }
  
  // Evaluate main expression
  const result = input.evaluators.main(context);
  
  if (!result) {
    throw new VerificationError(
      formatError(input.chain, context)
    );
  }
  
  return true;
}
```

## Error Handling

The error handling system is integrated throughout the pipeline:

1. **Chain Building**: Validates chain structure and method order
2. **Expression Building**: Validates expression syntax and dependencies
3. **Chain Transformation**: Ensures complete and valid transformation
4. **Runtime**: Handles evaluation errors and throws configuration

## Message Formatting

Message templates are processed with context values:

```typescript
function formatMessage(template: string, context: Record<string, any>): string {
  return template.replace(/#{([^}]+)}/g, (_, path) => {
    return resolvePath(context, path) ?? 'undefined';
  });
}
```

## Chain Grammar Rules

The chain must follow this grammar:

```
verify_chain = verify(<expression>) -> msg(<template>)? -> with(<name>, <value>)* -> throws(<type>)?
```

The VerifyChainBuilder enforces this order during construction.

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

The layered architecture supports future additions:

1. **Async Verification**: Support for Promise-based expressions via explicit await
2. **Custom Formatters**: Pluggable message formatting
3. **Chain Visualization**: Dependency tree visualization
4. **Performance Tracing**: Detailed evaluation timing

See `testy-chain-examples.md` for detailed usage examples.
