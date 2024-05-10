# Testy Development Plan - Phase 2 (Revised): Complete Transformation & Chain Integration

## Overview

Phase 2 focuses on completing the transformation system and integrating it with the verification chain API. Building on the core transform functionality from Phase 1, this phase expands support to all expression types and implements a full verification chain that leverages the transformation system.

## Timeline

Weeks 4-6

## Key Objectives

1. **Complete Transformation System**: Expand expression transformation to handle all JavaScript expression types.

2. **Chain Integration**: Connect the verification chain API with the transformation system.

3. **Full Error Reporting**: Implement comprehensive error reporting with transformation metadata.

4. **Runtime Type Detection**: Implement runtime type detection for specialized chains.

5. **Chain-Aware Transformation**: Make transformation support the full chain API.

## Implementation Approach

### 1. Complete Transformation System

- Expand node type support for all expression types:
  - Call expressions (`fn()`, `obj.method()`)
  - Conditional expressions (`a ? b : c`)
  - Logical expressions (`a && b`, `a || b`)
  - Assignment expressions (`a = b`)
  - Unary expressions (`!a`, `-b`)
  - Array expressions (`[a, b, c]`)
  - Object expressions (`{ a, b }`)
  - Arrow functions (`() => {}`)
  - Special operators (optional chaining, nullish coalescing)
- Add full metadata generation
- Support source location tracking
- Ensure proper evaluation order for all expressions

```typescript
// Add support for complex expressions
function transformCallExpression(node: CallExpressionNode): TransformResult {
  // Transform callee (function or method)
  const callee = transformExpression(node.callee);
  
  // Transform arguments
  const args = node.arguments.map(arg => transformExpression(arg));
  
  // Create call declaration
  const id = generateUniqueId();
  const varName = `_expr_call_${id}`;
  const callDecl = createCallDeclaration(varName, callee.reference, args.map(a => a.reference));
  
  return {
    declarations: [
      ...callee.declarations,
      ...args.flatMap(a => a.declarations),
      callDecl
    ],
    reference: createIdentifier(varName),
    metadata: {
      id,
      type: 'CallExpression',
      code: getSourceFromNode(node),
      varName,
      children: [callee.metadata, ...args.map(a => a.metadata)]
    }
  };
}

// Add similar implementations for other complex types
```

### 2. Chain Transformation Integration

- Modify `verify()` function to use transformation
- Create chain detection in transformation
- Support `with()` calls on transformed expressions
- Connect chain methods with transformation results
- Preserve chain method order in transformation

```typescript
export function verify(expression: any): VerifyChain<any> {
  // Check if verification is enabled
  if (!config.enabled) {
    return new NoOpChain();
  }
  
  if (typeof expression === 'function') {
    // Create wrapper that will use transformation
    return new TransformVerifyChain(expression, config);
  } else {
    // Direct value - no need for transformation
    return createChainForValue(expression, config);
  }
}

class TransformVerifyChain<T> implements VerifyChain<T> {
  private _expression: () => T;
  private _config: VerifyConfig;
  private _withExpressions: Array<{ name: string, expression: any }> = [];
  private _message?: string;
  
  constructor(expression: () => T, config: VerifyConfig) {
    this._expression = expression;
    this._config = config;
  }
  
  with(name: string, expression: any): VerifyChain<T> {
    this._withExpressions.push({ name, expression });
    return this;
  }
  
  msg(template: string): VerifyChain<T> {
    this._message = template;
    return this;
  }
  
  protected _satisfies(result: ValidationResult): VerifyChain<T> {
    // Transform the expression and with expressions
    const transformed = transformChain(
      this._expression,
      this._withExpressions,
      this._message
    );
    
    // Execute the transformed code
    _testy_verify(transformed.fn, transformed.metadata);
    
    return this;
  }
  
  // Additional methods based on runtime type...
}
```

### 3. Comprehensive Error Reporting

- Enhance error formatting with transformation metadata
- Support detailed message templating
- Create tree visualization of expression structure
- Add source location tracking in errors
- Support custom error formatters

```typescript
function formatError(results: any, metadata: any): string {
  const lines = [];
  
  lines.push(`FAILED: ${metadata.message || 'Verification failed'}`);
  
  if (metadata.location) {
    const { file, line, column } = metadata.location;
    lines.push(`Location: ${file}:${line}:${column}`);
  }
  
  // Format main expression
  lines.push(`\nverify(${metadata.source}):`);
  formatExpressionTree(lines, metadata.rootNode, results.values);
  
  // Format with expressions
  if (metadata.withExpressions) {
    Object.entries(metadata.withExpressions).forEach(([name, withExpr]) => {
      lines.push(`\nwith("${name}", ${withExpr.source}):`);
      formatExpressionTree(lines, withExpr.rootNode, results.withValues[name]);
    });
  }
  
  // Format final context
  if (results.context) {
    lines.push('\nContext:');
    Object.entries(results.context).forEach(([key, value]) => {
      lines.push(`- ${key}: ${formatValue(value)}`);
    });
  }
  
  return lines.join('\n');
}

function formatExpressionTree(lines: string[], node: any, values: Record<string, any>, indent = '') {
  const value = values[node.id];
  lines.push(`${indent}${node.code} → ${formatValue(value)}`);
  
  for (const child of node.children) {
    formatExpressionTree(lines, child, values, indent + '  ');
  }
}
```

### 4. Runtime Type Detection with Transformation

- Integrate runtime type detection with transformation
- Create specialized chains for different value types
- Implement type-specific verification methods
- Support both direct and transformed verification

```typescript
function createChainForValue<T>(value: T, config: VerifyConfig): VerifyChain<T> {
  if (typeof value === 'string') {
    return new StringVerifyChain<string>(value, config);
  }
  
  if (Array.isArray(value)) {
    return new ArrayVerifyChain<any[]>(value, config);
  }
  
  if (value instanceof Promise) {
    return new PromiseVerifyChain<Promise<any>, any>(value, config);
  }
  
  if (value !== null && typeof value === 'object') {
    return new ObjectVerifyChain<object>(value, config);
  }
  
  return new VerifyChainImpl<T>(value, config);
}

class StringVerifyChain<T extends string> extends TransformVerifyChain<T> {
  matches(pattern: RegExp): StringVerifyChain<T> {
    return this._satisfies({
      valid: pattern.test(value),
      message: `Expected string to match pattern ${pattern}`
    });
  }
  
  startsWith(prefix: string): StringVerifyChain<T> {
    return this._satisfies({
      valid: value.startsWith(prefix),
      message: `Expected string to start with "${prefix}"`
    });
  }
  
  endsWith(suffix: string): StringVerifyChain<T> {
    return this._satisfies({
      valid: value.endsWith(suffix),
      message: `Expected string to end with "${suffix}"`
    });
  }
  
  // More string-specific methods...
}

// Similar implementations for other specialized chains
```

### 5. Chain-Aware Transformation

- Support transformation of entire verification chains
- Handle method calls in the right order
- Apply type-specific methods to transformation
- Connect transformation context with chain methods

```typescript
function transformChain(
  mainExpr: () => any,
  withExprs: Array<{ name: string, expression: any }>,
  message?: string
): TransformedChain {
  // Extract source code using AST parsing
  const mainSrc = extractSourceCode(mainExpr);
  const withSrcs = withExprs.map(w => ({
    name: w.name,
    source: extractSourceCode(w.expression)
  }));
  
  // Transform each expression
  const mainTransform = transformExpression(parse(mainSrc));
  const withTransforms = withSrcs.map(w => ({
    name: w.name,
    transform: transformExpression(parse(w.source))
  }));
  
  // Generate combined code
  const code = generateChainCode(mainTransform, withTransforms);
  
  // Create metadata for error reporting
  const metadata = {
    source: mainSrc,
    message,
    rootNode: mainTransform.metadata,
    withExpressions: Object.fromEntries(
      withTransforms.map(w => [w.name, w.transform.metadata])
    )
  };
  
  return {
    fn: createChainFunction(code),
    metadata
  };
}
```

## Deliverables

### 1. Enhanced Package Structure

```
packages/
├── transform/                   # Complete transformation system
│   ├── src/
│   │   ├── transform.ts         # Expression transformation
│   │   ├── nodes/               # Node-specific transformers
│   │   │   ├── literals.ts      # Literal transformations
│   │   │   ├── expressions.ts   # Expression transformations
│   │   │   ├── statements.ts    # Statement transformations
│   │   │   └── special.ts       # Special operator transformations
│   │   ├── chain.ts             # Chain transformation
│   │   ├── verify.ts            # Runtime verification
│   │   ├── error.ts             # Error handling and formatting
│   │   └── context.ts           # Context building
│   └── package.json
├── core/                        # Core verification API
│   ├── src/
│   │   ├── types.ts             # Core interfaces
│   │   ├── verify.ts            # Main verification function
│   │   ├── chain.ts             # Base chain implementation
│   │   ├── transform-chain.ts   # Transformation-based chain
│   │   └── chains/              # Type-specific chains
│   │       ├── string.ts        # String verification
│   │       ├── array.ts         # Array verification
│   │       ├── object.ts        # Object verification
│   │       └── promise.ts       # Promise verification
│   └── package.json
└── test-utils/                  # Enhanced testing utilities
    ├── src/
    │   ├── transform-helper.ts  # Transformation testing
    │   ├── chain-helper.ts      # Chain testing
    │   └── visualization.ts     # Debug visualization
    └── package.json
```

### 2. Enhanced Transformation Types

```typescript
interface TransformResult {
  declarations: any[];
  reference: any;
  metadata: ExpressionMetadata;
}

interface ExpressionMetadata {
  id: string;
  type: string;
  code: string;
  varName: string;
  location?: SourceLocation;
  children: ExpressionMetadata[];
  evaluationOrder: number;
  dependencies: string[];
  
  // Type-specific metadata
  operator?: string;          // For binary/logical/unary
  property?: string;          // For member expressions
  computed?: boolean;         // For computed properties
  arguments?: ExpressionMetadata[]; // For call expressions
}

interface TransformedChain {
  fn: () => any;
  metadata: ChainMetadata;
}

interface ChainMetadata {
  source: string;
  message?: string;
  location?: SourceLocation;
  rootNode: ExpressionMetadata;
  withExpressions?: Record<string, ExpressionMetadata>;
  evaluationOrder: string[];
}
```

### 3. Enhanced Chain API

```typescript
interface VerifyChain<T> {
  with(name: string, expression: any): VerifyChain<T>;
  msg(template: string): VerifyChain<T>;
  context(description: string): VerifyChain<T>;
  
  // Utility methods (available at any point)
  context(): Record<string, unknown>;
  throws(errorType?: Constructor<Error>): boolean;
}

interface StringVerifyChain<T extends string> extends VerifyChain<T> {
  matches(pattern: RegExp): StringVerifyChain<T>;
  startsWith(prefix: string): StringVerifyChain<T>;
  endsWith(suffix: string): StringVerifyChain<T>;
  includes(substring: string): StringVerifyChain<T>;
  length(len: number): StringVerifyChain<T>;
}

interface ArrayVerifyChain<T extends any[]> extends VerifyChain<T> {
  includes(item: any): ArrayVerifyChain<T>;
  length(len: number): ArrayVerifyChain<T>;
  contains(predicate: (item: any) => boolean): ArrayVerifyChain<T>;
  every(predicate: (item: any) => boolean): ArrayVerifyChain<T>;
  some(predicate: (item: any) => boolean): ArrayVerifyChain<T>;
}

// Similar interfaces for other specialized chains
```

## Implementation Details

### 1. Complete Transformation Implementation

```typescript
// Transform all supported expression types
export function transformExpression(node: Node): TransformResult {
  switch (node.type) {
    case 'Literal':
      return transformLiteral(node);
    case 'Identifier':
      return transformIdentifier(node);
    case 'BinaryExpression':
      return transformBinaryExpression(node);
    case 'MemberExpression':
      return transformMemberExpression(node);
    case 'CallExpression':
      return transformCallExpression(node);
    case 'ConditionalExpression':
      return transformConditionalExpression(node);
    case 'LogicalExpression':
      return transformLogicalExpression(node);
    case 'AssignmentExpression':
      return transformAssignmentExpression(node);
    case 'UnaryExpression':
      return transformUnaryExpression(node);
    case 'ArrayExpression':
      return transformArrayExpression(node);
    case 'ObjectExpression':
      return transformObjectExpression(node);
    case 'ArrowFunctionExpression':
      return transformArrowFunctionExpression(node);
    case 'ChainExpression': // Optional chaining
      return transformChainExpression(node);
    default:
      throw new Error(`Unsupported expression type: ${node.type}`);
  }
}

// Handle specific cases like optional chaining
function transformChainExpression(node: ChainExpressionNode): TransformResult {
  const expression = transformExpression(node.expression);
  
  // Create wrapping conditional to handle nullish values
  const id = generateUniqueId();
  const varName = `_expr_opt_${id}`;
  
  const nullCheckDecl = createNullCheckDeclaration(
    varName,
    expression.reference,
    createUndefinedLiteral()
  );
  
  return {
    declarations: [
      ...expression.declarations,
      nullCheckDecl
    ],
    reference: createIdentifier(varName),
    metadata: {
      id,
      type: 'ChainExpression',
      code: getSourceFromNode(node),
      varName,
      children: [expression.metadata]
    }
  };
}
```

### 2. Chain Integration Implementation

```typescript
export function verify(expression: any): VerifyChain<any> {
  if (!config.enabled) {
    return new NoOpChain();
  }
  
  // Handle expressions that need transformation
  if (typeof expression === 'function') {
    // Use transformation-based chain
    return new TransformVerifyChain(expression, config);
  }
  
  // Direct values use runtime type detection
  const value = expression;
  
  if (typeof value === 'string') {
    return new StringVerifyChain<string>(value, config);
  }
  
  if (Array.isArray(value)) {
    return new ArrayVerifyChain<any[]>(value, config);
  }
  
  if (value instanceof Promise) {
    return new PromiseVerifyChain<Promise<any>, any>(value, config);
  }
  
  if (value !== null && typeof value === 'object') {
    return new ObjectVerifyChain<object>(value, config);
  }
  
  return new VerifyChainImpl<any>(value, config);
}
```

### 3. Enhanced Error Formatting

```typescript
function formatError(results: any, metadata: any): string {
  const lines = [];
  
  // Format error header
  const message = metadata.message
    ? interpolateTemplate(metadata.message, results.context)
    : 'Verification failed';
  
  lines.push(`FAILED: ${message}`);
  
  if (metadata.location) {
    lines.push(`Location: ${formatLocation(metadata.location)}`);
  }
  
  // Format main expression
  lines.push(`\nverify(${metadata.source}):`);
  
  // Get evaluation order
  const evaluationOrder = metadata.evaluationOrder || 
    Object.keys(results.values).sort((a, b) => {
      const nodeA = findNodeById(metadata.rootNode, a);
      const nodeB = findNodeById(metadata.rootNode, b);
      return (nodeA?.evaluationOrder || 0) - (nodeB?.evaluationOrder || 0);
    });
  
  // Display in evaluation order
  evaluationOrder.forEach((nodeId, index) => {
    const node = findNodeById(metadata.rootNode, nodeId);
    const value = results.values[nodeId];
    if (node) {
      // Mark the final result with a check or x
      const isResult = node.id === metadata.rootNode.id;
      const mark = isResult && !value ? ' ✗' : '';
      lines.push(`${index + 1}. ${node.code} → ${formatValue(value)}${mark}`);
    }
  });
  
  // Format with expressions
  if (metadata.withExpressions) {
    Object.entries(metadata.withExpressions).forEach(([name, withExpr]) => {
      lines.push(`\nwith("${name}", ${withExpr.source}):`);
      
      // Get with expression evaluation order
      const withEvalOrder = withExpr.evaluationOrder || 
        Object.keys(results.withValues[name] || {}).sort();
      
      // Display in evaluation order
      withEvalOrder.forEach((nodeId, index) => {
        const node = findNodeById(withExpr.rootNode, nodeId);
        const value = results.withValues[name]?.[nodeId];
        if (node) {
          lines.push(`${index + 1}. ${node.code} → ${formatValue(value)}`);
        }
      });
    });
  }
  
  // Format context
  if (results.context && Object.keys(results.context).length > 0) {
    lines.push('\nContext:');
    Object.entries(results.context).forEach(([key, value]) => {
      lines.push(`- ${key}: ${formatValue(value)}`);
    });
  }
  
  return lines.join('\n');
}

function interpolateTemplate(template: string, context: Record<string, any>): string {
  return template.replace(/#{([^}]+)}/g, (_, key) => {
    return String(getPropByPath(context, key));
  });
}

function getPropByPath(obj: any, path: string): any {
  const parts = path.split('.');
  let value = obj;
  
  for (const part of parts) {
    if (value == null) return undefined;
    value = value[part];
  }
  
  return value;
}
```

## Success Criteria

### 1. Complete Transformation System
- Support for all JavaScript expression types
- Proper handling of complex expressions
- Special operator support (optional chaining, nullish coalescing)
- Comprehensive metadata for error reporting
- Source location tracking

### 2. Chain Integration
- Verification chain API using transformation
- Proper with() expression handling
- Message templating with context values
- Type-specific chains with appropriate methods
- Zero-cost disable mechanism

### 3. Error Reporting
- Detailed error messages with step-by-step evaluation
- Expression tree visualization
- Source location in error messages
- Context values in error messages
- Customizable error formatting

### 4. Runtime Type Detection
- Appropriate chain methods based on runtime type
- Type-specific validations using transformation
- Support for extension mechanism
- Promise handling with transformation

### 5. Testing
- Comprehensive test coverage for all expression types
- Chain integration testing
- Error reporting validation
- Performance benchmarking

## Phase 2 Completion Checklist

- [ ] Support for all expression types in transformation
- [ ] Source location tracking in transformation
- [ ] Comprehensive metadata generation
- [ ] Chain API integration with transformation
- [ ] with() expression handling in chains
- [ ] Enhanced error formatting with templates
- [ ] Runtime type detection with appropriate chains
- [ ] Type-specific verification methods
- [ ] Complete documentation
- [ ] Test coverage for all components
