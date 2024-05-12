# Testy: Transformation Architecture

## Overview

The transformation system converts verify() method chains into optimized VerifyExpression structures through a series of focused, functional transformations. Each transformation step produces an immutable data structure that feeds into the next step.

## Transformation Pipeline

```mermaid
graph TD
    A[AST Node] --> B[SourceChain]
    B --> C[Expression Nodes]
    C --> D[VerifyExpression]
    
    subgraph "Phase 1: Chain Parsing"
        B
    end
    
    subgraph "Phase 2: Node Generation"
        C
    end
    
    subgraph "Phase 3: Final Assembly"
        D
    end
```

### Phase 1: Chain Parsing
- Input: Babel AST node representing a verify() call chain
- Output: SourceChain structure
- Responsibility: Extract chain information from AST
- See: `docs/testy-source-chain-parser.md`

### Phase 2: Node Generation
- Input: Expression strings from SourceChain
- Output: Expression nodes with evaluators
- Responsibility: Parse expressions into node structures
- See: `docs/testy-expression-node-generator.md`

### Phase 3: Final Assembly
- Input: SourceChain and expression nodes
- Output: Complete VerifyExpression
- Responsibility: Combine and validate final structure
- See: `docs/testy-verify-expression-builder.md`

## Core Functions

```typescript
// Phase 1: Parse verify chain from AST
function parseVerifyChain(astNode: BabelNodePath): SourceChain;

// Phase 2: Generate expression nodes
function generateExpressionNodes(expression: string): ExprNodes;

// Phase 3: Build final structure
function generateVerifyExpression(
  sourceChain: SourceChain,
  verifyExprNodes: ExprNodes,
  withExprNodes: ExprNodes[]
): VerifyExpression;
```

## Orchestration

The transformation is orchestrated through a simple functional pipeline:

```typescript
function transformVerifyCall(astNode: BabelNodePath): VerifyExpression {
  try {
    // Phase 1: Parse chain
    const sourceChain = parseVerifyChain(astNode);
    if (!sourceChain) {
      throw new UserError({
        code: 'INVALID_CHAIN',
        message: 'Invalid verification chain structure',
        details: { node: astNode.toString() }
      });
    }
    
    // Phase 2: Generate nodes
    const verifyExprNodes = generateExpressionNodes(sourceChain.verify.expression);
    const withExprNodes = sourceChain.with.map(w => 
      generateExpressionNodes(w.expression)
    );
    
    // Phase 3: Assemble final structure
    return generateVerifyExpression(sourceChain, verifyExprNodes, withExprNodes);
  } catch (error) {
    // Handle errors according to type
    handleTransformationError(error, astNode);
    
    // Return a placeholder expression that will pass verification
    return createPlaceholderExpression();
  }
}

function handleTransformationError(error, astNode) {
  // Primary verification errors bubble up
  if (error instanceof VerificationError) {
    throw error;
  }

  // User errors are reported but don't throw
  if (error instanceof UserError) {
    reportUserError(error);
    return;
  }

  // Handle unexpected errors
  let unexpectedError;
  
  if (error instanceof InternalError) {
    unexpectedError = error;
  } else {
    // Wrap unknown errors
    unexpectedError = new TransformationError({
      code: 'TRANSFORMATION_FAILED',
      message: 'An unexpected error occurred during transformation',
      details: {
        originalError: error,
        source: astNode.toString()
      }
    });
  }

  // Report the unexpected error but don't throw
  reportUnexpectedError(unexpectedError);
}
```

## Design Principles

### 1. Functional Transformations
- Each phase produces an immutable output
- Functions are pure with no side effects
- Data flows in one direction

### 2. Clear Boundaries
- Each phase has well-defined input/output types
- Validation occurs at phase boundaries
- Error handling is explicit and consistent

### 3. Separation of Concerns
- Chain parsing is separate from expression parsing
- Node generation is independent of chain structure
- Final assembly validates the complete structure

## Error Handling

Testy's transformation pipeline uses a consistent three-tier error handling approach:

### 1. VerificationError

Represents a legitimate verification failure during runtime. These errors bubble up to the application code.

- Not typically thrown during transformation
- Will be passed through if encountered

### 2. UserError

Represents developer mistakes in using the Testy API.

```typescript
// Invalid chain structure
throw new UserError({
  code: 'INVALID_CHAIN_STRUCTURE',
  message: 'Verification chain cannot contain multiple verify() calls',
  details: { chainSource: 'verify(x > 5).msg("Error").verify(y < 10)' }
});

// Invalid expression syntax
throw new ExpressionSyntaxError({
  code: 'INVALID_SYNTAX',
  message: 'Invalid expression syntax',
  details: { 
    expression: 'x >',
    parseError: error
  }
});
```

### 3. InternalError

Represents bugs in Testy's implementation.

```typescript
// AST traversal failure
throw new ChainParserError({
  code: 'AST_TRAVERSAL_FAILED',
  message: 'Unable to traverse AST node',
  details: { 
    nodeType: node.type,
    source: node.source,
    originalError: error
  }
});

// Expression generation failure
throw new NodeGenerationError({
  code: 'NODE_GENERATION_FAILED',
  message: 'Failed to generate expression nodes',
  details: {
    expression,
    originalError: error
  }
});
```

### Error Handling Strategy

1. **VerificationError**: Allow to propagate up to application code.
2. **UserError**: Report with clear guidance but continue execution.
3. **InternalError**: Log with detailed context but don't break transformation.

```typescript
try {
  // Transformation code
} catch (error) {
  if (error instanceof VerificationError) {
    // Let it bubble up
    throw error;
  }

  // For UserError and InternalError
  handleNonVerificationError(error, sourceContext);
  
  // Return a placeholder that will pass verification
  return createPlaceholderExpression();
}
```

## Phase-Specific Error Handling

### Phase 1: Chain Parsing
- **UserError**: Invalid chain structure, missing required elements, duplicate names
- **InternalError**: AST traversal issues, unexpected node types

### Phase 2: Node Generation
- **UserError**: Invalid expression syntax, unsupported operations
- **InternalError**: AST parsing failures, evaluator generation issues

### Phase 3: Final Assembly
- **UserError**: Inconsistent chain structure, missing required components
- **InternalError**: Node reference issues, missing evaluators

## Extension Points

The architecture supports several extension points:

1. **Expression Types**
   - Add new expression patterns
   - Custom evaluator generation

2. **Chain Elements**
   - New chain methods
   - Additional metadata
   - Custom validations

## Memory Efficiency

The transformation pipeline is designed for memory efficiency:

1. **Node Identifiers**
   - Numeric node IDs
   - Minimal metadata

2. **Immutable Structures**
   - Each phase produces a clean data structure
   - No mutation of inputs

## See Also

- [Source Chain Parser](./testy-source-chain-parser.md)
- [Expression Node Generator](./testy-expression-node-generator.md)
- [Verify Expression Builder](./testy-verify-expression-builder.md)
- [Verify Expression Schema](./testy-verify-expr-schema.md)
