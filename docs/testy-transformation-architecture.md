# Testy: Transformation Architecture

## Overview

The transformation system converts verify() method chains into optimized VerifyTarget structures through a series of focused, functional transformations. Each transformation step produces an immutable data structure that feeds into the next step.

## Transformation Pipeline

```mermaid
graph TD
    A[VerifyDSL] --> B[VerifyAST]
    B --> C[Expression Nodes]
    C --> D[VerifyTarget]
    
    subgraph "Phase 1: DSL Parsing"
        B
    end
    
    subgraph "Phase 2: Expression Node Generation"
        C
    end
    
    subgraph "Phase 3: Final Assembly"
        D
    end
```

### Phase 1: DSL Parsing
- Input: Babel AST node representing a verify() call chain
- Output: VerifyAST structure
- Responsibility: Extract AST information from source DSL
- See: `docs/testy-verify-dsl-parser.md`

### Phase 2: Node Generation
- Input: Expression strings from VerifyAST
- Output: Expression nodes with evaluators
- Responsibility: Parse expressions into node structures
- See: `docs/testy-expression-node-generator.md`

### Phase 3: Final Assembly
- Input: VerifyAST and expression nodes
- Output: Complete VerifyTarget
- Responsibility: Combine and validate final structure
- See: `docs/testy-verify-expression-builder.md`

## Core Functions

```typescript
// Phase 1: Parse verify DSL (from Babel AST).
function parseVerifyDSL(astNode: BabelNodePath): VerifyAST;

// Phase 2: Generate expression nodes
function buildExpressionNodes(expression: string): ExprNodes;

// Phase 3: Build final structure
function buildVerifyTarget(
  VerifyAST: VerifyAST,
  verifyExprNodes: ExprNodes,
  withExprNodes: ExprNodes[]
): VerifyTarget;
```

## Orchestration

The transformation is orchestrated through a simple functional pipeline:

```typescript
function transformVerifyCall(astNode: BabelNodePath): VerifyTarget {
  try {
    // Phase 1: Parse the Verify DSL
    const verifyAST = parseVerifyDSL(astNode);
    if (!verifyAST) {
      throw new UserError({
        code: 'INVALID_DSL',
        message: 'Invalid verification DSL structure',
        details: { node: astNode.toString() }
      });
    }
    
    // Phase 2: Generate nodes
    const verifyExprNodes = buildExpressionNodes(verifyAST.verify.expression);
    const withExprNodes = verifyAST.with.map(w => 
      buildExpressionNodes(w.expression)
    );
    
    // Phase 3: Assemble final structure
    return buildVerifyTarget(verifyAST, verifyExprNodes, withExprNodes);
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
- DSL parsing is separate from expression parsing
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
// Invalid DSL structure
throw new UserError({
  code: 'INVALID_DSL_STRUCTURE',
  message: 'Verification DSL chain cannot contain multiple verify() calls',
  details: { dslSource: 'verify(x > 5).msg("Error").verify(y < 10)' }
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
throw new DslParserError({
  code: 'BABEL_TRAVERSAL_FAILED',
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

### Phase 1: DSL Parsing
- **UserError**: Invalid DSL structure, missing required elements, duplicate names
- **InternalError**: Babel AST traversal issues, unexpected node types

### Phase 2: Node Generation
- **UserError**: Invalid expression syntax, unsupported operations
- **InternalError**: Babel AST parsing failures, evaluator generation issues

### Phase 3: Final Assembly
- **UserError**: Inconsistent DSL chain structure, missing required components
- **InternalError**: Node reference issues, missing evaluators

## Extension Points

The architecture supports several extension points:

1. **Expression Types**
   - Add new expression patterns
   - Custom evaluator generation

2. **DSL Elements**
   - New DSL methods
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

- [VerifyDSL Parser](./testy-verify-dsl-parser.md)
- [Expression Node Generator](./testy-expression-node-generator.md)
- [Verify Target Builder](./testy-verify-expression-builder.md)
- [Verify Target Schema](./testy-target-schema.md)
