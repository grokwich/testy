# Testy: Babel Transformation Process

This document describes how the Babel plugin transforms verification chains into runtime verification calls.

## Overview

The transformation process consists of three main layers:

1. Chain Building Layer - Collects and validates chain structure
2. Expression Building Layer - Processes expressions into AST nodes and evaluators
3. Chain Transformation Layer - Combines everything into the final VerifyInput structure

## Chain Building Layer

The chain building layer uses `VerifyChainBuilder` to collect and validate chain information:

```typescript
interface VerifyChain<T> {
  msg(template: string, location?: Location): VerifyChain<T>;
  with(name: string, expression: any, location?: Location): VerifyChain<T>;
  throws(errorType: any, location?: Location): VerifyChain<T>;
  toChainData(): VerifyChainData;
}

// When the plugin finds a verify() call:
const builder = new VerifyChainBuilder(
  'user.age >= minAge',
  { line: 1, column: 7 }
);

// Process each chain method:
builder
  .msg('User age must be at least #{minAge}')
  .with('age', user.profile.age)
  .with('minAge', config.minAge);

// Get the validated chain data:
const chainData = builder.toChainData();
```

## Expression Building Layer

The expression building layer handles converting expressions into AST nodes and evaluator functions:

```typescript
interface ExpressionBuilder {
  buildNodes(expression: Expression): {
    nodes: Record<string, ExpressionNode>;
    rootNode: string;
    evalOrder: string[];
  };
  
  buildEvaluator(expression: Expression): string;
}

// Process main expression:
const mainAst = expressionBuilder.buildNodes('user.age >= minAge');
const mainEval = expressionBuilder.buildEvaluator('user.age >= minAge');

// Process with expressions:
const withAsts = chainData.withValues.map(w => ({
  name: w.name,
  ast: expressionBuilder.buildNodes(w.code),
  evaluator: expressionBuilder.buildEvaluator(w.code)
}));
```

## Chain Transformation Layer

The chain transformer combines everything into the final VerifyInput structure:

```typescript
interface ChainTransformer {
  transformChain(chainData: VerifyChainData): {
    verifyInput: VerifyInput;
    ast: Expression;
  };
}

// Transform chain data into final structure:
const { verifyInput, ast } = chainTransformer.transformChain(chainData);
```

## Babel Plugin Implementation

The plugin's visitor pattern implementation:

```typescript
export default function babelPlugin() {
  return {
    visitor: {
      CallExpression(path) {
        if (isVerifyCall(path)) {
          // Find the top-most call in the chain
          const chainPath = findTopOfChain(path);
          
          // Build chain data from AST nodes
          const chainBuilder = new VerifyChainBuilder(/*...*/);
          
          // Process each chain step
          processChainSteps(chainPath, chainBuilder);
          
          // Transform chain to VerifyInput
          const { ast } = transformChain(chainBuilder.toChainData());
          
          // Replace entire chain with transformed AST
          chainPath.replaceWith(ast);
        }
      }
    }
  };
}
```

## AST Node Building

The expression builder creates AST nodes for expressions:

```typescript
function buildNodes(expression: Expression): Record<string, ExpressionNode> {
  const nodes = {};
  
  switch (expression.type) {
    case 'BinaryExpression':
      // Add nodes for left and right operands
      const leftNodes = buildNodes(expression.left);
      const rightNodes = buildNodes(expression.right);
      
      // Add node for the binary operation
      return {
        ...leftNodes,
        ...rightNodes,
        [`n${Object.keys(nodes).length + 1}`]: {
          code: expression.toString(),
          dependencies: [
            Object.keys(leftNodes)[0],
            Object.keys(rightNodes)[0]
          ]
        }
      };
      
    case 'MemberExpression':
      // Add node for object
      const objNodes = buildNodes(expression.object);
      
      // Add node for member access
      return {
        ...objNodes,
        [`n${Object.keys(nodes).length + 1}`]: {
          code: expression.toString(),
          dependencies: [Object.keys(objNodes)[0]]
        }
      };
      
    case 'Identifier':
      // Add leaf node
      return {
        [`n${Object.keys(nodes).length + 1}`]: {
          code: expression.name,
          dependencies: []
        }
      };
  }
}
```

## Evaluator Function Generation

The expression builder generates evaluator functions:

```typescript
function buildEvaluator(expression: Expression): string {
  switch (expression.type) {
    case 'BinaryExpression':
      const left = buildEvaluator(expression.left);
      const right = buildEvaluator(expression.right);
      return `${left} ${expression.operator} ${right}`;
      
    case 'MemberExpression':
      const object = buildEvaluator(expression.object);
      return `${object}?.${expression.property.name}`;
      
    case 'Identifier':
      return `(context.${expression.name} !== undefined ? context.${expression.name} : ${expression.name})`;
  }
}
```

## Chain Step Processing

The plugin processes each step in the chain:

```typescript
function processChainSteps(path: NodePath, builder: VerifyChainBuilder) {
  let current = path;
  
  while (current) {
    if (t.isCallExpression(current.node)) {
      if (t.isMemberExpression(current.node.callee)) {
        const method = current.node.callee.property.name;
        
        switch (method) {
          case 'msg':
            builder.msg(
              current.node.arguments[0].value,
              getLocation(current)
            );
            break;
            
          case 'with':
            builder.with(
              current.node.arguments[0].value,
              current.node.arguments[1],
              getLocation(current)
            );
            break;
            
          case 'throws':
            builder.throws(
              current.node.arguments[0],
              getLocation(current)
            );
            break;
        }
      }
    }
    
    current = current.parentPath;
  }
}
```

## Error Handling

The transformation process includes error handling at each layer:

1. Chain Building Layer:
   - Validates chain method order
   - Checks for required arguments
   - Ensures valid expressions

2. Expression Building Layer:
   - Validates expression syntax
   - Checks for unsupported expressions
   - Validates dependencies

3. Chain Transformation Layer:
   - Ensures complete transformation
   - Validates final structure
   - Checks for runtime requirements

## Performance Considerations

The plugin is designed for optimal performance:

1. **Single Pass**: Processes the entire chain in one traversal
2. **Minimal AST**: Creates only necessary nodes
3. **Efficient Evaluators**: Generates optimized functions
4. **Lazy Evaluation**: Defers expression evaluation to runtime

See `testy-chain-examples.md` for detailed examples of the transformation process.
