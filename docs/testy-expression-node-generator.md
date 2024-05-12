# Testy: Expression Node Generator

## Overview

The expression node generator takes a JavaScript expression string and produces an optimized node structure with evaluators. This is a pure function that operates independently of the verification chain context.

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

## Optimization Techniques

### 1. Node Reuse

```typescript
// Before optimization
user.profile.age > user.profile.minAge

// After optimization (reusing user.profile nodes)
{
  "0": { code: "user" },
  "1": { code: "user.profile", parent: "0" },
  "2": { code: "user.profile.age", parent: "1" },
  "3": { code: "user.profile.minAge", parent: "1" },
  "4": { code: "user.profile.age > user.profile.minAge", parent: null }
}
```

### 2. Constant Folding

```typescript
// Before optimization
1 + 2 > value

// After optimization
{
  "0": { 
    code: "1 + 2",
    parent: 2,
    eval: (ctx, res) => 3  // Pre-computed
  },
  "1": {
    code: "value",
    parent: 2,
    eval: (ctx, res) => ctx.value !== undefined ? ctx.value : value
  },
  "2": {
    code: "1 + 2 > value",
    parent: null,
    eval: (ctx, res) => res[0] > res[1]
  }
}
```

### 3. Dead Code Elimination

```typescript
// Before optimization
!!(x > 5)

// After optimization
{
  "0": {
    code: "x",
    parent: 1,
    eval: (ctx, res) => ctx.x !== undefined ? ctx.x : x
  },
  "1": {
    code: "x > 5",
    parent: null,
    eval: (ctx, res) => res[0] > 5  // Double negation removed
  }
}
```

## Error Handling

```typescript
// Invalid expression syntax
throw new ParseError({
  phase: 'node-generation',
  code: 'INVALID_SYNTAX',
  message: 'Invalid expression syntax',
  expression: code
});

// Unsupported operation
throw new ParseError({
  phase: 'node-generation',
  code: 'UNSUPPORTED_OPERATION',
  message: `Unsupported operation: ${op}`,
  expression: code
});

// Invalid member access
throw new ParseError({
  phase: 'node-generation',
  code: 'INVALID_MEMBER',
  message: 'Invalid member access',
  expression: code
});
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
