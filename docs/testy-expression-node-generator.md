# Testy: Expression Node Generator

## Overview

The expression node generator takes a JavaScript expression string and produces a node structure with evaluators. This is a pure function that operates independently of the verification chain context.

## Expression Node Structure

```typescript
interface ExprNode {
  code: string;              // Source code for this node
  parent: number | null;     // Parent node ID or null for root
  eval: (ctx: any, res: any) => any;  // Node evaluator function
}

type ExprNodes = Record<number, ExprNode>;
```

## Node Generation Process

### 1. Entry Point

```typescript
function generateExpressionNodes(expression: string): ExprNodes {
  // Parse expression into AST
  const ast = parseExpression(expression);
  
  // Build node structure
  const nodes: ExprNodes = {};
  buildNodes(ast, nodes);
  
  // Add evaluators
  attachEvaluators(nodes);
  
  return nodes;
}
```

### 2. Node Building

```typescript
function buildNodes(ast: Node, nodes: ExprNodes): number {
  let nodeId = Object.keys(nodes).length;
  
  // Process children first
  switch (ast.type) {
    case 'BinaryExpression':
      const leftId = buildNodes(ast.left, nodes);
      const rightId = buildNodes(ast.right, nodes);
      
      // Create node for the binary operation
      nodes[nodeId] = {
        code: ast.getSource(),
        parent: null,  // Will be root
        eval: null     // Added later
      };
      
      // Set parent references
      nodes[leftId].parent = nodeId;
      nodes[rightId].parent = nodeId;
      break;
      
    case 'MemberExpression':
      const objId = buildNodes(ast.object, nodes);
      
      // Create node for the member access
      nodes[nodeId] = {
        code: ast.getSource(),
        parent: null,
        eval: null
      };
      
      nodes[objId].parent = nodeId;
      break;
      
    case 'Identifier':
    case 'Literal':
      nodes[nodeId] = {
        code: ast.getSource(),
        parent: null,
        eval: null
      };
      break;
  }
  
  return nodeId;
}
```

### 3. Evaluator Generation

```typescript
function attachEvaluators(nodes: ExprNodes): void {
  for (const [id, node] of Object.entries(nodes)) {
    node.eval = generateEvaluator(node.code, node.parent, id, nodes);
  }
}

function generateEvaluator(
  code: string,
  parentId: number | null,
  nodeId: string,
  nodes: ExprNodes
): (ctx: any, res: any) => any {
  switch (getExpressionType(code)) {
    case 'BinaryExpression':
      return generateBinaryEvaluator(code, nodeId, nodes);
      
    case 'MemberExpression':
      return generateMemberEvaluator(code, nodeId, nodes);
      
    case 'Identifier':
      return generateIdentifierEvaluator(code);
      
    case 'Literal':
      return generateLiteralEvaluator(code);
  }
}
```

## Expression Types

### 1. Binary Expressions

```typescript
// Expression: x > 5
{
  "0": {
    code: "x",
    parent: 2,
    eval: (ctx, res) => ctx.x !== undefined ? ctx.x : x
  },
  "1": {
    code: "5",
    parent: 2,
    eval: (ctx, res) => 5
  },
  "2": {
    code: "x > 5",
    parent: null,
    eval: (ctx, res) => res[0] > res[1]
  }
}
```

### 2. Member Expressions

```typescript
// Expression: user.profile.age
{
  "0": {
    code: "user",
    parent: 1,
    eval: (ctx, res) => ctx.user !== undefined ? ctx.user : user
  },
  "1": {
    code: "user.profile",
    parent: 2,
    eval: (ctx, res) => propAccess(res[0], 'profile', 'user')
  },
  "2": {
    code: "user.profile.age",
    parent: null,
    eval: (ctx, res) => propAccess(res[1], 'age', 'user.profile')
  }
}
```

### 3. Function Calls

```typescript
// Expression: getData()
{
  "0": {
    code: "getData",
    parent: 1,
    eval: (ctx, res) => ctx.getData !== undefined ? ctx.getData : getData
  },
  "1": {
    code: "getData()",
    parent: null,
    eval: (ctx, res) => res[0]()
  }
}
```

## Evaluator Types

### 1. Context-Aware Evaluators

```typescript
// For identifiers - check context first, then scope
function generateIdentifierEvaluator(name: string) {
  return (ctx: any, res: any) => 
    ctx[name] !== undefined ? ctx[name] : eval(name);
}
```

### 2. Safe Property Access

```typescript
// For member expressions - use propAccess utility
function generateMemberEvaluator(obj: string, prop: string) {
  return (ctx: any, res: any) => 
    propAccess(res[obj], prop, obj);
}
```

### 3. Operation Evaluators

```typescript
// For binary operations - use results from child nodes
function generateBinaryEvaluator(op: string) {
  return (ctx: any, res: any) => {
    switch (op) {
      case '>': return res[0] > res[1];
      case '>=': return res[0] >= res[1];
      case '<': return res[0] < res[1];
      case '<=': return res[0] <= res[1];
      case '===': return res[0] === res[1];
      case '!==': return res[0] !== res[1];
    }
  };
}
```

## Error Handling

The expression node generator follows Testy's three-tier error handling approach:

### 1. Internal Errors

```typescript
// For unexpected errors in the node generation process
throw new NodeGenerationError({
  code: 'INVALID_EXPRESSION_TYPE',
  message: `Unsupported expression type: ${node.type}`,
  details: { node, code: expression }
});
```

### 2. User Errors

```typescript
// For invalid syntax in expressions
throw new ExpressionSyntaxError({
  code: 'INVALID_SYNTAX',
  message: 'Invalid expression syntax',
  details: { 
    expression: code,
    parseError: error
  }
});

// For unsupported operations
throw new ExpressionSyntaxError({
  code: 'UNSUPPORTED_OPERATION',
  message: `Unsupported operation: ${op}`,
  details: { expression: code, operation: op }
});
```

### 3. Runtime Error Handling

During evaluation, any native JavaScript exceptions are caught and wrapped as InternalErrors:

```typescript
try {
  return node.eval(context, results);
} catch (error) {
  // Wrap non-TestyError exceptions
  if (!(error instanceof TestyError)) {
    throw new NodeEvaluationError({
      code: 'NODE_EVALUATION_FAILED',
      message: `Failed to evaluate node: ${node.code}`,
      details: {
        nodeId,
        code: node.code,
        originalError: error
      }
    });
  } else {
    throw error;
  }
}
```

## Usage Example

```typescript
// Input expression
const expr = "user.profile.age >= config.minAge";

// Generated nodes
const nodes = generateExpressionNodes(expr);

// Result
{
  "0": {
    code: "user",
    parent: 1,
    eval: (ctx, res) => ctx.user !== undefined ? ctx.user : user
  },
  "1": {
    code: "user.profile",
    parent: 2,
    eval: (ctx, res) => propAccess(res[0], 'profile', 'user')
  },
  "2": {
    code: "user.profile.age",
    parent: 4,
    eval: (ctx, res) => propAccess(res[1], 'age', 'user.profile')
  },
  "3": {
    code: "config.minAge",
    parent: 4,
    eval: (ctx, res) => propAccess(ctx.config, 'minAge', 'config')
  },
  "4": {
    code: "user.profile.age >= config.minAge",
    parent: null,
    eval: (ctx, res) => res[2] >= res[3]
  }
}
```

## See Also

- [Transformation Architecture](./testy-transformation-architecture.md)
- [Source Chain Parser](./testy-source-chain-parser.md)
- [Verify Expression Schema](./testy-verify-expr-schema.md)
