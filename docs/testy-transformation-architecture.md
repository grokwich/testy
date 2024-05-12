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
- Responsibility: Parse expressions into optimized node structures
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
  // Phase 1: Parse chain
  const sourceChain = parseVerifyChain(astNode);
  
  // Phase 2: Generate nodes
  const verifyExprNodes = generateExpressionNodes(sourceChain.verify.expression);
  const withExprNodes = sourceChain.with.map(w => 
    generateExpressionNodes(w.expression)
  );
  
  // Phase 3: Assemble final structure
  return generateVerifyExpression(sourceChain, verifyExprNodes, withExprNodes);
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
- Error handling is explicit

### 3. Separation of Concerns
- Chain parsing is separate from expression parsing
- Node generation is independent of chain structure
- Final assembly validates the complete structure

### 4. Optimization Focus
- Expression nodes are optimized for evaluation
- Parent references enable efficient traversal
- Evaluators are generated for minimal runtime overhead

## Error Handling

Errors are handled at each phase boundary:

1. **Chain Parsing**
   - Invalid chain structure
   - Missing required elements
   - Syntax errors

2. **Node Generation**
   - Invalid expressions
   - Unsupported operations
   - Parse errors

3. **Final Assembly**
   - Structural validation
   - Type checking
   - Consistency verification

Each error includes:
- Phase identifier
- Error type
- Source location
- Detailed message
- Context information

## Extension Points

The architecture supports several extension points:

1. **Expression Types**
   - Add new expression patterns
   - Custom evaluator generation
   - Specialized optimizations

2. **Chain Elements**
   - New chain methods
   - Additional metadata
   - Custom validations

3. **Optimizations**
   - Node structure optimization
   - Evaluator optimization
   - Runtime optimizations

## Performance Considerations

1. **Memory Efficiency**
   - Numeric node IDs
   - Minimal metadata
   - Efficient data structures

2. **Runtime Performance**
   - Optimized evaluator functions
   - Efficient node traversal
   - Result caching

3. **Build Time**
   - Single-pass transformations
   - Minimal intermediate structures
   - Efficient validation

## See Also

- [Source Chain Parser](./testy-source-chain-parser.md)
- [Expression Node Generator](./testy-expression-node-generator.md)
- [Verify Expression Builder](./testy-verify-expression-builder.md)
- [Verify Expression Schema](./testy-verify-expr-schema.md)
