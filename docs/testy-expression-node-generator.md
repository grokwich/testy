# validation: Expression Node Generator

## Overview

The expression node generator takes a JavaScript expression string and produces a node structure with evaluators. This is a pure function that operates independently of the testy DSL context. The generator now supports two types of expressions:

1. **Regular Expressions**: Standard JavaScript expressions that are evaluated in the lexical scope
2. **Context Arrow Functions**: Arrow functions with a single `ctx` parameter that access context values

## Expression Node Structure

```typescript
interface ExprNode {
  code: string;              // Source code for this node
  parent: number | null;     // Parent node ID or null for root
  eval: (ctx: any, res: any) => any;  // Node evaluator function
  loc?: [number, number];    // Source location [start, length]
}

type ExprNodes = Record<number, ExprNode>;

interface ExpressionTarget {
  code: string;              // Original expression code
  loc: [number, number];     // Source location [line, column]
  nodes: ExprNodes;          // Node structure
  isContextArrow?: boolean;  // Whether this is a context arrow function
}
```

## Node Generation Process

### 1. Entry Point

```typescript
function buildExpressionNodes(
  expression: string, 
  isContextArrow: boolean = false
): ExpressionTarget {
  // Parse expression into expression AST
  const ast = parseExpression(expression, isContextArrow);
  
  // Build node structure
  const nodes: ExprNodes = {};
  buildNodes(ast, nodes, isContextArrow);
  
  // Add evaluators
  attachEvaluators(nodes, isContextArrow);
  
  return {
    code: expression,
    loc: getSourceLocation(ast),
    nodes,
    isContextArrow
  };
}
```

### 2. Context Arrow Function Handling

For context arrow functions, the parser extracts the function body and processes it differently:

```typescript
function parseExpression(expression: string, isContextArrow: boolean): Node {
  try {
    if (isContextArrow) {
      // Extract the body from arrow function: ctx => ctx.user.age > 18
      const arrowMatch = expression.match(/^\s*ctx\s*=>\s*(.+)$/);
      if (!arrowMatch) {
        throw new ExpressionSyntaxError({
          code: 'INVALID_CONTEXT_ARROW',
          message: 'Invalid context arrow function format',
          details: { expression }
        });
      }
      
      // Parse just the body expression
      const bodyExpr = arrowMatch[1];
      return parseExpressionBody(bodyExpr);
    } else {
      // Regular expression parsing
      return parseExpressionBody(expression);
    }
  } catch (error) {
    // Error handling...
  }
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
function generateIdentifierEvaluator(name: string, isContextArrow: boolean) {
  if (isContextArrow) {
    // For context arrow functions, all identifiers starting with 'ctx.' are context lookups
    if (name === 'ctx') {
      return (ctx: any, res: any) => ctx;
    } else {
      // For other identifiers in context arrow functions, use eval to access lexical scope
      return (ctx: any, res: any) => eval(name);
    }
  } else {
    // For regular expressions, check context first, then lexical scope
    return (ctx: any, res: any) => 
      ctx[name] !== undefined ? ctx[name] : eval(name);
  }
}
```

### 2. Safe Property Access

```typescript
// For member expressions - use propAccess utility
function generateMemberEvaluator(obj: string, prop: string, isContextArrow: boolean) {
  if (isContextArrow && obj === 'ctx') {
    // For ctx.property in context arrow functions, access directly from context
    return (ctx: any, res: any) => 
      propAccess(ctx, prop, 'ctx');
  } else {
    // For other member expressions, use results from child nodes
    return (ctx: any, res: any) => 
      propAccess(res[obj], prop, obj);
  }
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

## Usage Examples

### Example 1: Regular Expression

```typescript
// Input expression
const expr = "user.profile.age >= config.minAge";
const isContextArrow = false;

// Generated nodes
const target = buildExpressionNodes(expr, isContextArrow);

// Result
{
  code: "user.profile.age >= config.minAge",
  loc: [1, 10],
  isContextArrow: false,
  nodes: {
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
}
```

### Example 2: Context Arrow Function

```typescript
// Input expression
const expr = "ctx => ctx.user.age >= ctx.config.minAge";
const isContextArrow = true;

// Generated nodes
const target = buildExpressionNodes(expr, isContextArrow);

// Result
{
  code: "ctx => ctx.user.age >= ctx.config.minAge",
  loc: [1, 10],
  isContextArrow: true,
  nodes: {
    "0": {
      code: "ctx",
      parent: 1,
      eval: (ctx, res) => ctx
    },
    "1": {
      code: "ctx.user",
      parent: 2,
      eval: (ctx, res) => propAccess(ctx, 'user', 'ctx')
    },
    "2": {
      code: "ctx.user.age",
      parent: 5,
      eval: (ctx, res) => propAccess(res[1], 'age', 'ctx.user')
    },
    "3": {
      code: "ctx",
      parent: 4,
      eval: (ctx, res) => ctx
    },
    "4": {
      code: "ctx.config",
      parent: 5,
      eval: (ctx, res) => propAccess(ctx, 'config', 'ctx')
    },
    "5": {
      code: "ctx.user.age >= ctx.config.minAge",
      parent: null,
      eval: (ctx, res) => res[2] >= propAccess(res[4], 'minAge', 'ctx.config')
    }
  }
}
```

## See Also

- [Transformation Architecture](./testy-transformation-architecture.md)
- [TestyDSL Parser](./testy-testy-dsl-parser.md)
- [Testy Target Schema](./testy-target-schema.md)
