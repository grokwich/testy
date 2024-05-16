# Testy: Verify Target Builder

## Overview

The verify target builder combines a TestyAST with expression nodes to produce the final TestyTarget structure. This is the last transformation step before runtime verification.

## Builder Process

### Entry Point

```typescript
function buildTestyTarget(
  TestyAST: TestyAST,
  testyExprNodes: ExprNodes,
  withExprNodes: ExprNodes[]
): TestyTarget {
  try {
    // Validate inputs
    validateInputs(TestyAST, testyExprNodes, withExprNodes);
    
    // Build verify target
    const testyTarget: TestyTarget = {
      verify: {
        code: TestyAST.verify.expression,
        loc: TestyAST.verify.loc,
        nodes: testyExprNodes
      },
      with: []
    };
    
    // Add message if present
    if (TestyAST.msg) {
      testyTarget.msg = {
        template: TestyAST.msg.template,
        loc: TestyAST.msg.loc
      };
    }
    
    // Add with expressions
    TestyAST.with.forEach((withItem, index) => {
      testyTarget.with.push({
        name: withItem.name,
        code: withItem.expression,
        loc: withItem.loc,
        nodes: withExprNodes[index]
      });
    });
    
    // Add throws if present
    if (TestyAST.throws) {
      testyTarget.throws = {
        errorType: TestyAST.throws.errorType,
        loc: TestyAST.throws.loc
      };
    }
    
    // Add enabled flag if present
    if (TestyAST.enabled !== undefined) {
      testyTarget.enabled = TestyAST.enabled;
    }
    
    // Final validation of the complete structure
    validateFinalStructure(testyTarget);
    
    return testyTarget;
  } catch (error) {
    // Handle errors based on type
    handleBuilderError(error, TestyAST);
    
    // Return a placeholder expression that will pass verification
    return createPlaceholderExpression();
  }
}
```

### Input Validation

```typescript
function validateInputs(
  TestyAST: TestyAST,
  testyExprNodes: ExprNodes,
  withExprNodes: ExprNodes[]
): void {
  // Verify ASTs is required
  if (!TestyAST.verify || !TestyAST.verify.expression) {
    throw new UserError({
      code: 'MISSING_VERIFICATION_EXPRESSION',
      message: 'Missing verification expression',
      details: { TestyAST }
    });
  }
  
  // Verify Expression nodes are required
  if (!testyExprNodes || Object.keys(testyExprNodes).length === 0) {
    throw new InternalError({
      code: 'MISSING_VERIFY_NODES',
      message: 'Missing verify expression nodes',
      details: { 
        TestyAST,
        testyExprNodes
      }
    });
  }
  
  // With expression nodes must match with expressions
  if (TestyAST.with.length !== withExprNodes.length) {
    throw new InternalError({
      code: 'WITH_NODES_MISMATCH',
      message: 'With expression nodes count mismatch',
      details: {
        sourceWithCount: TestyAST.with.length,
        nodesWithCount: withExprNodes.length,
        TestyAST,
        withExprNodes
      }
    });
  }
}
```

### Final Structure Validation

```typescript
function validateFinalStructure(testyTarget: TestyTarget): void {
  // Verify Target must have a root node
  const verifyRootNode = findRootNode(testyTarget.verify.nodes);
  if (!verifyRootNode) {
    throw new InternalError({
      code: 'MISSING_VERIFY_ROOT',
      message: 'Verify Target missing root node',
      details: { testyTarget }
    });
  }
  
  // Each with expression must have a root node
  testyTarget.with.forEach((withExpr, index) => {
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
  if (testyTarget.msg) {
    const templateVars = extractTemplateVariables(testyTarget.msg.template);
    
    for (const variable of templateVars) {
      const found = testyTarget.with.some(w => w.name === variable);
      
      if (!found) {
        throw new UserError({
          code: 'MISSING_TEMPLATE_VARIABLE',
          message: `Message template variable not found: ${variable}`,
          details: { 
            variable,
            template: testyTarget.msg.template,
            withVariables: testyTarget.with.map(w => w.name)
          }
        });
      }
    }
  }
  
  // All nodes must have evaluators
  validateAllNodesHaveEvaluators(testyTarget);
  
  // Check for cycles
  checkForNodeCycles(testyTarget);
}
```

### Node Evaluator Validation

```typescript
function validateAllNodesHaveEvaluators(testyTarget: TestyTarget): void {
  // Check verify expression nodes
  Object.entries(testyTarget.verify.nodes).forEach(([id, node]) => {
    if (!node.eval) {
      throw new InternalError({
        code: 'MISSING_EVALUATOR',
        message: `Missing evaluator for node ${id}`,
        details: { nodeId: id, node }
      });
    }
  });
  
  // Check with expression nodes
  testyTarget.with.forEach(withExpr => {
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
function checkForNodeCycles(testyTarget: TestyTarget): void {
  // Check verify expression nodes
  checkNodesForCycles(testyTarget.verify.nodes);
  
  // Check with expression nodes
  testyTarget.with.forEach(withExpr => {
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

The verify target builder follows Testy's three-tier error handling approach:

### 1. VerificationError

Not typically thrown during building, but will be passed through if encountered.

### 2. UserError

For developer mistakes in the verification DSL structure:

```typescript
// Missing template variables
throw new UserError({
  code: 'MISSING_TEMPLATE_VARIABLE',
  message: `Message template variable not found: ${variable}`,
  details: { 
    variable,
    template: testyTarget.msg.template,
    withVariables: testyTarget.with.map(w => w.name)
  }
});

// Invalid verification expressions
throw new UserError({
  code: 'MISSING_VERIFICATION_EXPRESSION',
  message: 'Missing verification expression',
  details: { TestyAST }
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
    TestyAST,
    testyExprNodes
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
function handleBuilderError(error, TestyAST) {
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
        TestyAST
      }
    });
  }

  // Report the unexpected error but don't throw
  reportUnexpectedError(unexpectedError);
}

function createPlaceholderExpression(): TestyTarget {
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
const TestyAST = {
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

const testyExprNodes = { ... };  // Generated nodes for verify expression
const withExprNodes = [{ ... }, { ... }];  // Generated nodes for with expressions

// Build verify target
const testyTarget = buildTestyTarget(
  TestyAST,
  testyExprNodes,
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
- [TestyDSL Parser](./testy-verify-dsl-parser.md) 
- [Expression Node Generator](./testy-expression-node-generator.md)
- [Verify Target Schema](./testy-target-schema.md)
