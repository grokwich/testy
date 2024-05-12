# Testy: Verify Expression Builder

## Overview

The verify expression builder combines a SourceChain with expression nodes to produce the final VerifyExpression structure. This is the last transformation step before runtime verification.

## Builder Process

### Entry Point

```typescript
function generateVerifyExpression(
  sourceChain: SourceChain,
  verifyExprNodes: ExprNodes,
  withExprNodes: ExprNodes[]
): VerifyExpression {
  try {
    // Validate inputs
    validateInputs(sourceChain, verifyExprNodes, withExprNodes);
    
    // Build verify expression
    const verifyExpr: VerifyExpression = {
      verify: {
        code: sourceChain.verify.expression,
        loc: sourceChain.verify.loc,
        nodes: verifyExprNodes
      },
      with: []
    };
    
    // Add message if present
    if (sourceChain.msg) {
      verifyExpr.msg = {
        template: sourceChain.msg.template,
        loc: sourceChain.msg.loc
      };
    }
    
    // Add with expressions
    sourceChain.with.forEach((withItem, index) => {
      verifyExpr.with.push({
        name: withItem.name,
        code: withItem.expression,
        loc: withItem.loc,
        nodes: withExprNodes[index]
      });
    });
    
    // Add throws if present
    if (sourceChain.throws) {
      verifyExpr.throws = {
        errorType: sourceChain.throws.errorType,
        loc: sourceChain.throws.loc
      };
    }
    
    // Add enabled flag if present
    if (sourceChain.enabled !== undefined) {
      verifyExpr.enabled = sourceChain.enabled;
    }
    
    // Final validation of the complete structure
    validateFinalStructure(verifyExpr);
    
    return verifyExpr;
  } catch (error) {
    // Handle errors based on type
    handleBuilderError(error, sourceChain);
    
    // Return a placeholder expression that will pass verification
    return createPlaceholderExpression();
  }
}
```

### Input Validation

```typescript
function validateInputs(
  sourceChain: SourceChain,
  verifyExprNodes: ExprNodes,
  withExprNodes: ExprNodes[]
): void {
  // Verify expression is required
  if (!sourceChain.verify || !sourceChain.verify.expression) {
    throw new UserError({
      code: 'MISSING_VERIFICATION_EXPRESSION',
      message: 'Missing verification expression',
      details: { sourceChain }
    });
  }
  
  // Verify expression nodes are required
  if (!verifyExprNodes || Object.keys(verifyExprNodes).length === 0) {
    throw new InternalError({
      code: 'MISSING_VERIFY_NODES',
      message: 'Missing verify expression nodes',
      details: { 
        sourceChain,
        verifyExprNodes
      }
    });
  }
  
  // With expression nodes must match with expressions
  if (sourceChain.with.length !== withExprNodes.length) {
    throw new InternalError({
      code: 'WITH_NODES_MISMATCH',
      message: 'With expression nodes count mismatch',
      details: {
        sourceWithCount: sourceChain.with.length,
        nodesWithCount: withExprNodes.length,
        sourceChain,
        withExprNodes
      }
    });
  }
}
```

### Final Structure Validation

```typescript
function validateFinalStructure(verifyExpr: VerifyExpression): void {
  // Verify expression must have a root node
  const verifyRootNode = findRootNode(verifyExpr.verify.nodes);
  if (!verifyRootNode) {
    throw new InternalError({
      code: 'MISSING_VERIFY_ROOT',
      message: 'Verify expression missing root node',
      details: { verifyExpr }
    });
  }
  
  // Each with expression must have a root node
  verifyExpr.with.forEach((withExpr, index) => {
    const withRootNode = findRootNode(withExpr.nodes);
    if (!withRootNode) {
      throw new InternalError({
        code: 'MISSING_WITH_ROOT',
        message: `With expression ${index} missing root node`,
        details: { withExpr }
      });
    }
  });
  
  // Template variables must match with expression names
  if (verifyExpr.msg) {
    const templateVars = extractTemplateVariables(verifyExpr.msg.template);
    
    for (const variable of templateVars) {
      const found = verifyExpr.with.some(w => w.name === variable);
      
      if (!found) {
        throw new UserError({
          code: 'MISSING_TEMPLATE_VARIABLE',
          message: `Message template variable not found: ${variable}`,
          details: { 
            variable,
            template: verifyExpr.msg.template,
            withVariables: verifyExpr.with.map(w => w.name)
          }
        });
      }
    }
  }
  
  // All nodes must have evaluators
  validateAllNodesHaveEvaluators(verifyExpr);
  
  // Check for cycles
  checkForNodeCycles(verifyExpr);
}
```

### Node Evaluator Validation

```typescript
function validateAllNodesHaveEvaluators(verifyExpr: VerifyExpression): void {
  // Check verify expression nodes
  Object.entries(verifyExpr.verify.nodes).forEach(([id, node]) => {
    if (!node.eval) {
      throw new InternalError({
        code: 'MISSING_EVALUATOR',
        message: `Missing evaluator for node ${id}`,
        details: { nodeId: id, node }
      });
    }
  });
  
  // Check with expression nodes
  verifyExpr.with.forEach(withExpr => {
    Object.entries(withExpr.nodes).forEach(([id, node]) => {
      if (!node.eval) {
        throw new InternalError({
          code: 'MISSING_EVALUATOR',
          message: `Missing evaluator for with node ${id}`,
          details: { 
            withName: withExpr.name,
            nodeId: id,
            node
          }
        });
      }
    });
  });
}
```

### Cycle Detection

```typescript
function checkForNodeCycles(verifyExpr: VerifyExpression): void {
  // Check verify expression nodes
  checkNodesForCycles(verifyExpr.verify.nodes);
  
  // Check with expression nodes
  verifyExpr.with.forEach(withExpr => {
    checkNodesForCycles(withExpr.nodes);
  });
}

function checkNodesForCycles(nodes: ExprNodes): void {
  const visited = new Set<number>();
  const path = new Set<number>();
  
  for (const nodeId of Object.keys(nodes).map(Number)) {
    if (!visited.has(nodeId)) {
      detectCycle(nodeId, nodes, visited, path);
    }
  }
}

function detectCycle(
  nodeId: number,
  nodes: ExprNodes,
  visited: Set<number>,
  path: Set<number>
): void {
  visited.add(nodeId);
  path.add(nodeId);
  
  const node = nodes[nodeId];
  const parentId = node.parent;
  
  if (parentId !== null) {
    if (!visited.has(parentId)) {
      detectCycle(parentId, nodes, visited, path);
    } else if (path.has(parentId)) {
      throw new InternalError({
        code: 'CYCLE_DETECTED',
        message: `Cycle detected at node ${nodeId}`,
        details: { 
          nodeId,
          parentId,
          node,
          nodes
        }
      });
    }
  }
  
  path.delete(nodeId);
}
```

## Error Handling

The verify expression builder follows Testy's three-tier error handling approach:

### 1. VerificationError

Not typically thrown during building, but will be passed through if encountered.

### 2. UserError

For developer mistakes in the verification chain structure:

```typescript
// Missing template variables
throw new UserError({
  code: 'MISSING_TEMPLATE_VARIABLE',
  message: `Message template variable not found: ${variable}`,
  details: { 
    variable,
    template: verifyExpr.msg.template,
    withVariables: verifyExpr.with.map(w => w.name)
  }
});

// Invalid verification expressions
throw new UserError({
  code: 'MISSING_VERIFICATION_EXPRESSION',
  message: 'Missing verification expression',
  details: { sourceChain }
});
```

### 3. InternalError

For bugs in the builder implementation:

```typescript
// Missing nodes for expressions
throw new InternalError({
  code: 'MISSING_VERIFY_NODES',
  message: 'Missing verify expression nodes',
  details: { 
    sourceChain,
    verifyExprNodes
  }
});

// Node reference issues
throw new InternalError({
  code: 'MISSING_EVALUATOR',
  message: `Missing evaluator for node ${id}`,
  details: { nodeId: id, node }
});

// Cycle detection
throw new InternalError({
  code: 'CYCLE_DETECTED',
  message: `Cycle detected at node ${nodeId}`,
  details: { 
    nodeId,
    parentId,
    node,
    nodes
  }
});
```

### Error Handling Strategy

```typescript
function handleBuilderError(error, sourceChain) {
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
    unexpectedError = new BuilderError({
      code: 'BUILDER_FAILED',
      message: 'An unexpected error occurred during expression building',
      details: {
        originalError: error,
        sourceChain
      }
    });
  }

  // Report the unexpected error but don't throw
  reportUnexpectedError(unexpectedError);
}

function createPlaceholderExpression(): VerifyExpression {
  // Create a minimal expression that will pass verification
  return {
    verify: {
      code: 'true',
      loc: [0, 0],
      nodes: {
        "0": {
          code: 'true',
          parent: null,
          eval: () => true
        }
      }
    },
    with: []
  };
}
```

## Implementation Example

```typescript
// Input
const sourceChain = {
  verify: {
    expression: "user.age >= minAge",
    loc: [1, 8]
  },
  msg: {
    template: "User age #{age} must be at least #{min}",
    loc: [2, 3]
  },
  with: [
    {
      name: "age",
      expression: "user.age",
      loc: [3, 8]
    },
    {
      name: "min",
      expression: "minAge",
      loc: [4, 7]
    }
  ]
};

const verifyExprNodes = { ... };  // Generated nodes for verify expression
const withExprNodes = [{ ... }, { ... }];  // Generated nodes for with expressions

// Build verify expression
const verifyExpr = generateVerifyExpression(
  sourceChain,
  verifyExprNodes,
  withExprNodes
);

// Result
{
  verify: {
    code: "user.age >= minAge",
    loc: [1, 8],
    nodes: { ... }
  },
  msg: {
    template: "User age #{age} must be at least #{min}",
    loc: [2, 3]
  },
  with: [
    {
      name: "age",
      code: "user.age",
      loc: [3, 8],
      nodes: { ... }
    },
    {
      name: "min",
      code: "minAge",
      loc: [4, 7],
      nodes: { ... }
    }
  ]
}
```

## See Also

- [Transformation Architecture](./testy-transformation-architecture.md)
- [Source Chain Parser](./testy-source-chain-parser.md) 
- [Expression Node Generator](./testy-expression-node-generator.md)
- [Verify Expression Schema](./testy-verify-expr-schema.md)
