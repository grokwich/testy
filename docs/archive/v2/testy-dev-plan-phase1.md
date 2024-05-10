# Testy Development Plan - Phase 1 (Revised): Core Transformation & Foundation

## Overview

Phase 1 establishes the foundational components of Testy with a priority on the transformation system, which is the most complex and risky part of the library. By implementing the core transformation logic early, we can validate the technical approach before building the full verification API.

## Timeline

Weeks 1-3

## Key Objectives

1. **Core Transformation Logic**: Implement the essential transformation system for expressions.

2. **Basic Runtime Evaluation**: Create the runtime verification function that executes transformed code.

3. **Initial With Expression Support**: Implement context building from `with()` expressions.

4. **Zero-Cost Disable Mechanism**: Implement the NoOpChain for disabled verifications.

5. **Test Infrastructure**: Set up testing for transformation and minimal chain functionality.

## Revised Implementation Approach

### 1. Core Transformation System

- Implement a dedicated transform module independent of chain API
- Start with essential expression types:
  - Literals (numbers, strings, booleans)
  - Identifiers (variable references)
  - Binary expressions (a + b, x > y, etc.)
  - Member expressions (obj.prop)
- Build metadata for detailed error reporting
- Create sequential evaluation with value capture

```typescript
interface TransformResult {
  declarations: any[]; // Variable declarations
  reference: any;      // Reference to result
  metadata: {
    source: string;    // Original expression
    tree: any;         // Expression tree
    nodes: any[];      // Flattened nodes
  };
}

function transformExpression(expression: any): TransformResult {
  // Transform based on node type
  // Return declarations, reference, and metadata
}
```

### 2. Runtime Evaluation Function

- Implement `_testy_verify()` function to execute transformed code
- Capture all intermediate values for error reporting
- Support both main expression and with() expressions
- Create error formatting for clear, detailed messages

```typescript
function _testy_verify(fn: () => any, metadata: any): void {
  try {
    const results = fn();
    
    if (!results.result) {
      throw new VerificationError({
        metadata,
        values: results,
        message: formatError(results, metadata)
      });
    }
  } catch (error) {
    // Handle errors
  }
}
```

### 3. With Expression Handling

- Transform with() expressions separately
- Implement context building between expressions
- Support cross-referencing between with expressions
- Ensure with() expressions evaluate in order from top to bottom
- Ensure verify() expression evaluates last, after all with() expressions
- Implement variable resolution where with-context variables override scope variables

```typescript
function transformWithExpressions(
  mainExpr: string,
  withExprs: Array<{ name: string, expression: string }>
): any {
  // Transform each with expression in order (top to bottom)
  // Build context progressively, allowing later with() expressions to reference earlier ones
  // Transform main expression with complete context
  // Ensure variables in main expression resolve from context first, then scope
  // Return combined transformation
}
```

### 4. Simplified Chain API

- Create minimal VerifyChain interface with core methods
- Implement basic verify() function that will eventually use transformation
- Support message templating with context values
- Create NoOpChain for disabled verifications

```typescript
interface VerifyChain<T> {
  with(name: string, expression: any): VerifyChain<T>;
  msg(template: string): VerifyChain<T>;
  
  // Utility methods (available at any point)
  context(): Record<string, unknown>;
  throws(errorType?: Constructor<Error>): boolean;
}

class NoOpChain implements VerifyChain<any> {
  with() { return this; }
  msg() { return this; }
  context() { return {}; }
  throws() { return false; }
}
```

### 5. Basic Transformation Testing

- Create isolated test framework for transformation
- Test each expression type and combination
- Validate correct evaluation of transformed code
- Test with() expressions and context building

```typescript
interface TestCase {
  expression: string;
  withExpressions?: Array<{ name: string, expression: string }>;
  context: Record<string, any>;
  expected: {
    result: any;
    nodes?: Array<{ code: string, value: any }>;
  };
}

class TransformTestHelper {
  async runTest(testCase: TestCase) {
    // Transform the expressions
    // Execute with context
    // Validate results
  }
}
```

## Deliverables

### 1. Core Package Structure

```
packages/
├── transform/             # Core transformation logic
│   ├── src/
│   │   ├── transform.ts   # Expression transformation
│   │   ├── verify.ts      # Runtime verification
│   │   └── error.ts       # Error handling
│   └── package.json
├── transform-test/        # Transformation testing
│   ├── src/
│   │   ├── helper.ts      # Test utilities
│   │   ├── cases/         # Test cases
│   │   └── index.test.ts  # Test runner
│   └── package.json
├── core/                  # Core verification API
│   ├── src/
│   │   ├── types.ts       # Core interfaces
│   │   ├── chain.ts       # Chain implementation
│   │   ├── no-op-chain.ts # Zero-cost disable
│   │   └── verify.ts      # Main verification function
│   └── package.json
└── test-utils/            # Shared testing utilities
    ├── src/
    │   └── index.ts       # Test helpers
    └── package.json
```

### 2. Core Transform Interface

```typescript
interface TransformMetadata {
  source: string;
  location?: SourceLocation;
  rootNode: ExpressionNode;
  evaluationOrder: string[];
}

interface ExpressionNode {
  id: string;
  type: string;
  code: string;
  varName: string;
  children: ExpressionNode[];
  evaluationOrder: number;
  dependencies: string[];
  operator?: string;
  property?: string;
}
```

### 3. Core API Interfaces

```typescript
interface VerifyChain<T> {
  with(name: string, expression: any): VerifyChain<T>;
  msg(template: string): VerifyChain<T>;
  
  // Utility methods (available at any point)
  context(): Record<string, unknown>;
  throws(errorType?: Constructor<Error>): boolean;
}

interface VerificationError {
  metadata: TransformMetadata;
  values: Record<string, any>;
  message: string;
  context?: string;
}
```

## Implementation Details

### 1. Transform Implementation

```typescript
export function transformExpression(expression: Node): TransformResult {
  if (isLiteral(expression)) {
    return transformLiteral(expression);
  } else if (isIdentifier(expression)) {
    return transformIdentifier(expression);
  } else if (isBinaryExpression(expression)) {
    return transformBinaryExpression(expression);
  } else if (isMemberExpression(expression)) {
    return transformMemberExpression(expression);
  } else {
    throw new Error(`Unsupported expression type: ${expression.type}`);
  }
}

function transformLiteral(literal: LiteralNode): TransformResult {
  const id = generateUniqueId();
  const varName = `_expr_${id}`;
  
  const decl = createVariableDeclaration(varName, literal.value);
  
  return {
    declarations: [decl],
    reference: createIdentifier(varName),
    metadata: {
      id,
      varName,
      type: 'Literal',
      code: getSourceFromNode(literal),
      children: []
    }
  };
}

// Similar implementations for other node types...
```

### 2. Runtime Verify Function

```typescript
export function _testy_verify(fn: () => any, metadata: any): void {
  try {
    const results = fn();
    
    if (!results.result) {
      throw new VerificationError({
        metadata,
        values: results,
        message: formatError(results, metadata)
      });
    }
  } catch (error) {
    if (error instanceof VerificationError) {
      throw error;
    }
    
    throw new VerificationError({
      metadata,
      values: {},
      message: `Runtime error: ${error.message}`,
      originalError: error
    });
  }
}

function formatError(results: any, metadata: any): string {
  const lines = [];
  
  lines.push(`FAILED: Verification failed`);
  
  // Format main expression
  lines.push(`verify(${metadata.source}):`);
  metadata.nodes.forEach((node, index) => {
    const value = results[node.id];
    lines.push(`${index + 1}. ${node.code} → ${formatValue(value)}`);
  });
  
  // Format with expressions if present
  if (metadata.withExpressions) {
    Object.entries(metadata.withExpressions).forEach(([name, withExpr]) => {
      lines.push(`\nwith("${name}", ${withExpr.source}):`);
      withExpr.nodes.forEach((node, index) => {
        const value = results[`with_${name}_${node.id}`];
        lines.push(`${index + 1}. ${node.code} → ${formatValue(value)}`);
      });
    });
  }
  
  // Format context values
  if (results.context) {
    lines.push('\nContext:');
    Object.entries(results.context).forEach(([key, value]) => {
      lines.push(`- ${key}: ${formatValue(value)}`);
    });
  }
  
  return lines.join('\n');
}
```

### 3. Test Case Implementation

```typescript
export interface TestCase {
  name: string;
  expression: string;
  withExpressions?: Array<{
    name: string;
    expression: string;
  }>;
  context: Record<string, any>;
  expected: {
    result: any;
    mainValues?: Record<string, any>;
    withValues?: Record<string, Record<string, any>>;
    finalContext?: Record<string, any>;
    error?: {
      type: string;
      message: string | RegExp;
    };
  };
}

export class TransformTestHelper {
  async runTest(testCase: TestCase): Promise<TestResult> {
    // Transform the main expression
    const mainTransform = transformExpression(parse(testCase.expression));
    
    // Transform with expressions if present
    const withTransforms = [];
    if (testCase.withExpressions) {
      for (const withExpr of testCase.withExpressions) {
        withTransforms.push({
          name: withExpr.name,
          transform: transformExpression(parse(withExpr.expression))
        });
      }
    }
    
    // Generate combined code
    const code = generateCode(mainTransform, withTransforms);
    
    // Execute with context
    try {
      const result = await executeCode(code, testCase.context);
      
      // Validate against expected values
      return validateResult(result, testCase.expected);
    } catch (error) {
      // Handle execution errors
      return validateError(error, testCase.expected);
    }
  }
}
```

## Success Criteria

### 1. Transformation System
- Successfully transforms basic expressions (literals, identifiers, binary, member)
- Generates correct declarations and references
- Creates comprehensive metadata for error reporting
- Handles with() expressions and context building
- Preserves evaluation order and dependencies

### 2. Runtime Verification
- Executes transformed code correctly
- Captures intermediate values for all expressions
- Generates detailed error messages
- Handles runtime errors gracefully
- Supports context values in error messages

### 3. Core Chain API
- Implements basic VerifyChain interface
- Provides zero-cost disable mechanism (NoOpChain)
- Supports with() for named values
- Implements message templating

### 4. Testing
- Comprehensive test framework for transformation
- Test cases for all supported expression types
- Validation for with() expressions and context building
- Error scenario testing
- Performance validation

### 5. Integration Path
- Clear plan for connecting transformation with chain API
- Hooks in chain API for future transformation integration
- Compatible interfaces between components
- Documented integration approach

## Phase 1 Completion Checklist

- [ ] Core transformation function for basic expressions
- [ ] With expression transformation and context building
- [ ] Runtime verification function
- [ ] Detailed error formatting
- [ ] Transformation test framework and cases
- [ ] Basic VerifyChain interface and NoOpChain
- [ ] Minimal verification function
- [ ] Message templating with context support
- [ ] Documentation for transformation system
- [ ] Integration plan for Phase 2
