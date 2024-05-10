# Testy: Babel Plugin Transformation

## Overview

The Testy Babel plugin transforms verification expressions into runtime calls that enable detailed error reporting and efficient evaluation. This document focuses on the technical implementation of the transformation process.

## Transformation Process

### 1. Visitor Pattern

The plugin uses Babel's visitor pattern to identify and transform verification chains:

```typescript
module.exports = function(babel) {
  const { types: t } = babel;
  
  return {
    visitor: {
      CallExpression(path) {
        // Detect verify() calls
        if (isVerifyFunction(path.node.callee)) {
          const chain = collectChainedCalls(path);
          transformVerifyChain(path, chain, state);
        }
      }
    }
  };
};
```

### 2. Chain Collection

The plugin collects all chained method calls to build a complete picture of the verification:

```typescript
function collectChainedCalls(path) {
  const calls = [path.node];
  let current = path.parentPath;
  
  while (current && 
         t.isCallExpression(current.node) && 
         t.isMemberExpression(current.node.callee) &&
         current.node.callee.object === current.parentPath?.node) {
    calls.push(current.node);
    current = current.parentPath;
  }
  
  return calls.reverse();  // Return in execution order
}
```

### 3. Expression Transformation

Each expression in the chain is transformed into a structure that captures evaluation details:

```typescript
function transformExpression(path, state) {
  const node = path.node;
  const nodeId = generateUniqueId();
  
  // Process based on node type
  switch (node.type) {
    case 'BinaryExpression':
      return transformBinaryExpression(node, nodeId, path, state);
    case 'MemberExpression':
      return transformMemberExpression(node, nodeId, path, state);
    case 'CallExpression':
      return transformCallExpression(node, nodeId, path, state);
    // ... other node types
  }
}
```

### 4. Source Location Capture

Source locations are captured during transformation for precise error reporting:

```typescript
function captureSourceLocation(path) {
  const node = path.node;
  const loc = node.loc;
  
  if (!loc) return undefined;
  
  return {
    span: {
      start: { line: loc.start.line, column: loc.start.column },
      end: { line: loc.end.line, column: loc.end.column }
    }
  };
}
```

## Chain Transformation

### 1. Chain Structure

The plugin transforms verification chains into a call to `_testy_verify`:

```typescript
// Original code:
verify(user.age > minAge)
  .msg('User age must be at least #{minAge}')
  .with('userAge', user.profile.age)
  .with('minAge', config.minAge);

// Transformed into:
_testy_verify({
  chainSteps: {
    verifyExpression: {
      code: 'user.age > minAge',
      span: { /* location */ }
    },
    messageTemplate: 'User age must be at least #{minAge}',
    withSteps: [
      {
        name: 'userAge',
        code: 'user.profile.age',
        span: { /* location */ }
      },
      {
        name: 'minAge',
        code: 'config.minAge',
        span: { /* location */ }
      }
    ]
  },
  verifyExpressionAST: { /* ... */ },
  withExpressionASTs: [ /* ... */ ]
});
```

### 2. Expression AST Generation

For each expression, the plugin generates an AST structure and evaluation function:

```typescript
function generateExpressionAST(path, state) {
  const nodeTree = buildNodeTree(path);
  const evaluationCode = generateEvaluationCode(nodeTree);
  
  return {
    evaluationFunction: template.expression(`
      function(context) {
        const values = {};
        const rt = runtime;
        
        try {
          ${evaluationCode}
          
          return rt.createSuccessResult(RESULT, NODE_ORDER, values);
        } catch (error) {
          return rt.createErrorResult(error, values);
        }
      }
    `)(),
    metadata: {
      code: path.getSource(),
      span: captureSourceLocation(path),
      nodeMap: buildNodeMap(nodeTree),
      rootNode: nodeTree,
      nodeOrder: calculateNodeOrder(nodeTree)
    }
  };
}
```

## Node Type Handling

### 1. Binary Expressions

```typescript
function transformBinaryExpression(node, nodeId, path, state) {
  const left = transformExpression(path.get('left'), state);
  const right = transformExpression(path.get('right'), state);
  
  return {
    declarations: [
      ...left.declarations,
      ...right.declarations,
      template.statement(`
        const ${nodeId} = rt.evaluateNode(context, "${nodeId}", values,
          () => ${left.reference} ${node.operator} ${right.reference}
        );
      `)()
    ],
    reference: t.identifier(nodeId),
    node: {
      id: nodeId,
      type: 'BinaryExpression',
      code: path.getSource(),
      operator: node.operator,
      children: [left.node, right.node],
      dependencies: [left.node.id, right.node.id]
    }
  };
}
```

### 2. Member Expressions

```typescript
function transformMemberExpression(node, nodeId, path, state) {
  const object = transformExpression(path.get('object'), state);
  
  return {
    declarations: [
      ...object.declarations,
      template.statement(`
        const ${nodeId} = rt.evaluateNode(context, "${nodeId}", values,
          () => ${object.reference}.${node.property.name}
        );
      `)()
    ],
    reference: t.identifier(nodeId),
    node: {
      id: nodeId,
      type: 'MemberExpression',
      code: path.getSource(),
      property: node.property.name,
      children: [object.node],
      dependencies: [object.node.id]
    }
  };
}
```

### 3. Call Expressions

```typescript
function transformCallExpression(node, nodeId, path, state) {
  const callee = transformExpression(path.get('callee'), state);
  const args = path.get('arguments').map(arg => transformExpression(arg, state));
  
  return {
    declarations: [
      ...callee.declarations,
      ...args.flatMap(arg => arg.declarations),
      template.statement(`
        const ${nodeId} = rt.evaluateNode(context, "${nodeId}", values,
          () => ${callee.reference}.call(null, ${args.map(arg => arg.reference).join(', ')})
        );
      `)()
    ],
    reference: t.identifier(nodeId),
    node: {
      id: nodeId,
      type: 'CallExpression',
      code: path.getSource(),
      children: [callee.node, ...args.map(arg => arg.node)],
      dependencies: [callee.node.id, ...args.map(arg => arg.node.id)]
    }
  };
}
```

## Optimization Techniques

### 1. Node Reuse

The plugin identifies and reuses common subexpressions:

```typescript
function reuseNode(path, state) {
  const source = path.getSource();
  if (state.nodes.has(source)) {
    const existing = state.nodes.get(source);
    return {
      declarations: [],
      reference: t.identifier(existing.nodeId),
      node: existing.node
    };
  }
  return null;
}
```

### 2. Dependency Ordering

Node evaluation order is calculated to minimize redundant computations:

```typescript
function calculateNodeOrder(rootNode) {
  const order = [];
  const visited = new Set();
  
  function visit(node) {
    if (visited.has(node.id)) return;
    
    // Visit dependencies first
    for (const depId of node.dependencies) {
      const dep = findNodeById(rootNode, depId);
      visit(dep);
    }
    
    visited.add(node.id);
    order.push(node.id);
  }
  
  visit(rootNode);
  return order;
}
```

## Plugin Configuration

The plugin can be configured in babel configuration:

```javascript
// babel.config.js
module.exports = {
  plugins: [
    ['@cmdr-dev/testy/babel', {
      // Plugin options
      sourceMaps: true,  // Generate source maps for transformed code
      importRuntime: true,  // Auto-import runtime functions
      runtimeModule: '@cmdr-dev/testy/runtime'  // Runtime module path
    }]
  ]
};
```

See `testy-babel-transform-examples.md` for detailed transformation examples.
