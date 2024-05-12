# Testy: Verify Expression Builder

## Overview

The verify expression builder takes a SourceChain and expression nodes and assembles them into a complete VerifyExpression structure. This is the final phase of the transformation process that produces the runtime verification structure.

## VerifyExpression Structure

```typescript
interface VerifyExpression {
  verify: {
    code: string;              // Source code of expression
    loc: [number, number];     // [line, column]
    nodes: ExprNodes;          // Expression nodes with evaluators
  };
  
  msg?: {
    template: string;          // Message with #{var} placeholders
    loc: [number, number];     // [line, column]
  };
  
  with: Array<{
    name: string;             // Variable name in context
    code: string;             // Source code of expression
    loc: [number, number];    // [line, column]
    nodes: ExprNodes;         // Expression nodes with evaluators
  }>;
  
  enabled?: boolean;          // Whether verification is enabled
}
```

## Assembly Process

### 1. Entry Point

```typescript
function generateVerifyExpression(
  sourceChain: SourceChain,
  verifyExprNodes: ExprNodes,
  withExprNodes: ExprNodes[]
): VerifyExpression {
  // Validate inputs
  validateInputs(sourceChain, verifyExprNodes, withExprNodes);
  
  // Assemble structure
  const verifyExpr = assembleStructure(
    sourceChain,
    verifyExprNodes,
    withExprNodes
  );
  
  // Validate final structure
  validateStructure(verifyExpr);
  
  return verifyExpr;
}
```

### 2. Input Validation

```typescript
function validateInputs(
  sourceChain: SourceChain,
  verifyExprNodes: ExprNodes,
  withExprNodes: ExprNodes[]
): void {
  // Verify expression is required
  if (!sourceChain.verify?.expression) {
    throw new Error('Missing verification expression');
  }
  
  // Verify nodes must be present
  if (!verifyExprNodes || Object.keys(verifyExprNodes).length === 0) {
    throw new Error('Missing verify expression nodes');
  }
  
  // With expressions must match
  if (sourceChain.with.length !== withExprNodes.length) {
    throw new Error(
      `With expression count mismatch: ${sourceChain.with.length} vs ${withExprNodes.length}`
    );
  }
  
  // Each with expression must have nodes
  withExprNodes.forEach((nodes, i) => {
    if (!nodes || Object.keys(nodes).length === 0) {
      throw new Error(`Missing nodes for with expression ${i}`);
    }
  });
}
```

### 3. Structure Assembly

```typescript
function assembleStructure(
  sourceChain: SourceChain,
  verifyExprNodes: ExprNodes,
  withExprNodes: ExprNodes[]
): VerifyExpression {
  return {
    verify: {
      code: sourceChain.verify.expression,
      loc: sourceChain.verify.loc,
      nodes: verifyExprNodes
    },
    
    msg: sourceChain.msg && {
      template: sourceChain.msg.template,
      loc: sourceChain.msg.loc
    },
    
    with: sourceChain.with.map((withExpr, index) => ({
      name: withExpr.name,
      code: withExpr.expression,
      loc: withExpr.loc,
      nodes: withExprNodes[index]
    })),
    
    enabled: sourceChain.enabled
  };
}
```

### 4. Structure Validation

```typescript
function validateStructure(verifyExpr: VerifyExpression): void {
  // Verify expression must have a root node
  const verifyRoot = findRootNode(verifyExpr.verify.nodes);
  if (!verifyRoot) {
    throw new Error('Verify expression missing root node');
  }
  
  // Each with expression must have a root node
  verifyExpr.with.forEach((withExpr, index) => {
    const withRoot = findRootNode(withExpr.nodes);
    if (!withRoot) {
      throw new Error(`With expression ${index} missing root node`);
    }
  });
  
  // Message template variables must exist in with expressions
  if (verifyExpr.msg) {
    const vars = extractTemplateVars(verifyExpr.msg.template);
    const withNames = new Set(verifyExpr.with.map(w => w.name));
    
    for (const v of vars) {
      if (!withNames.has(v)) {
        throw new Error(`Message template variable not found: ${v}`);
      }
    }
  }
}
```

## Node Validation

### 1. Root Node Check

```typescript
function findRootNode(nodes: ExprNodes): number | null {
  // Find node with null parent
  return Object.entries(nodes)
    .find(([_, node]) => node.parent === null)?.[0] || null;
}
```

### 2. Node Graph Validation

```typescript
function validateNodeGraph(nodes: ExprNodes): void {
  // Check for cycles
  const visited = new Set<number>();
  const stack = new Set<number>();
  
  function visit(nodeId: number) {
    if (stack.has(nodeId)) {
      throw new Error(`Cycle detected at node ${nodeId}`);
    }
    if (visited.has(nodeId)) return;
    
    visited.add(nodeId);
    stack.add(nodeId);
    
    const node = nodes[nodeId];
    if (node.parent !== null) {
      visit(node.parent);
    }
    
    stack.delete(nodeId);
  }
  
  // Start from leaf nodes
  Object.keys(nodes).forEach(id => {
    if (!visited.has(Number(id))) {
      visit(Number(id));
    }
  });
}
```

### 3. Evaluator Validation

```typescript
function validateEvaluators(nodes: ExprNodes): void {
  for (const [id, node] of Object.entries(nodes)) {
    // Every node must have an evaluator
    if (!node.eval || typeof node.eval !== 'function') {
      throw new Error(`Missing evaluator for node ${id}`);
    }
    
    // Parent references must be valid
    if (node.parent !== null && !nodes[node.parent]) {
      throw new Error(
        `Invalid parent reference ${node.parent} in node ${id}`
      );
    }
  }
}
```

## Message Template Handling

### 1. Variable Extraction

```typescript
function extractTemplateVars(template: string): string[] {
  const vars = new Set<string>();
  const regex = /#{([^}]+)}/g;
  let match;
  
  while ((match = regex.exec(template)) !== null) {
    vars.add(match[1]);
  }
  
  return Array.from(vars);
}
```

### 2. Template Validation

```typescript
function validateTemplate(
  template: string,
  withExpressions: Array<{ name: string }>
): void {
  const vars = extractTemplateVars(template);
  const withNames = new Set(withExpressions.map(w => w.name));
  
  for (const v of vars) {
    if (!withNames.has(v)) {
      throw new Error(
        `Template variable ${v} not found in with expressions`
      );
    }
  }
}
```

## Usage Example

```typescript
// Source chain
const sourceChain = {
  verify: {
    expression: "user.age >= minAge",
    loc: [1, 7]
  },
  msg: {
    template: "User age #{age} must be at least #{required}",
    loc: [2, 3]
  },
  with: [
    {
      name: "age",
      expression: "user.profile.age",
      loc: [3, 3]
    },
    {
      name: "required",
      expression: "config.minAge",
      loc: [4, 3]
    }
  ]
};

// Expression nodes
const verifyNodes = generateExpressionNodes(sourceChain.verify.expression);
const withNodes = sourceChain.with.map(w => 
  generateExpressionNodes(w.expression)
);

// Generate final structure
const verifyExpr = generateVerifyExpression(
  sourceChain,
  verifyNodes,
  withNodes
);
```

## Error Handling

```typescript
// Input validation errors
throw new BuildError({
  phase: 'verify-expression',
  code: 'INVALID_INPUT',
  message: 'Invalid input structure',
  details: error
});

// Node validation errors
throw new BuildError({
  phase: 'verify-expression',
  code: 'INVALID_NODES',
  message: 'Invalid node structure',
  details: error
});

// Template validation errors
throw new BuildError({
  phase: 'verify-expression',
  code: 'INVALID_TEMPLATE',
  message: 'Invalid message template',
  details: error
});
```

## See Also

- [Transformation Architecture](./testy-transformation-architecture.md)
- [Source Chain Parser](./testy-source-chain-parser.md)
- [Expression Node Generator](./testy-expression-node-generator.md)
- [Verify Expression Schema](./testy-verify-expr-schema.md)
