# Testy: AST Transformation and Technical Implementation

## Overview

The Testy babel plugin transforms verification expressions to enable detailed error reporting. The transformation handles both the main `verify()` expression and any chained `with()` expressions, creating a comprehensive trace of all evaluated expressions.

Key features:
- Transforms both `verify()` and `with()` expressions
- Preserves evaluation order and semantics
- Captures intermediate values for detailed reporting
- Maintains expression dependencies and relationships
- Automatically converts all expressions to lazy evaluation

## Runtime vs. Babel-Transformed Mode

Testy can operate in two modes:

1. **Runtime Mode**: No Babel plugin, simpler implementation with potential for re-evaluation of expressions.
   - Pro: No build step required
   - Con: May evaluate expressions twice, which could cause issues with non-idempotent operations

2. **Transformed Mode**: Uses Babel plugin, guarantees single evaluation of expressions.
   - Pro: Accurate handling of all expressions, including non-idempotent ones
   - Con: Requires build-time transformation

The Testy API works the same way in both modes, making it easy to start in runtime mode and add transformation later when needed.

## Babel Plugin Implementation Strategy

The Babel plugin transforms code at build time to enable Power Assert capabilities. The transformation process handles both the main `verify()` expression and any chained `with()` expressions, ensuring all expressions are evaluated exactly once in the correct order.

### Expression Chain Detection and Evaluation Order

The plugin identifies verification chains in the AST and ensures proper evaluation order:

```javascript
// Original code
verify(userAge >= minAge)
  .with("userAge", user.profile.settings.age)
  .with("minAge", config.requirements.minAge);

// The plugin detects and processes in this order:
// 1. First with() expression (user.profile.settings.age)
// 2. Second with() expression (config.requirements.minAge)
// 3. Finally the verify() expression (userAge >= minAge)

// Variables in with() override variables in closure scope:
// - userAge in verify() resolves to value from with() context
// - Later with() expressions can reference values from earlier ones
```

### Lazy Expression Transformation

The Babel plugin automatically transforms all expressions passed to `verify()` and `with()` methods to be lazily evaluated, regardless of whether they were originally written as direct expressions or function expressions:

```javascript
// Original code written by developer
verify(x > 5);
verify(user.age >= minAge).with("userAge", user.profile.age);

// Transformed by the Babel plugin
_testy_verify(() => {
  // Transform main expression
  const _expr_bin_1 = x > 5;
  
  // Build results object
  const _results = {
    result: _expr_bin_1,
    // ...other metadata
  };
  
  return _results;
}, metadata);

_testy_verify(() => {
  // Transform main expression
  const _expr_left_1 = user.age;
  const _expr_right_1 = minAge;
  const _expr_bin_1 = _expr_left_1 >= _expr_right_1;
  
  // Transform with expression
  const _expr_with_1_obj_1 = user;
  const _expr_with_1_obj_2 = _expr_with_1_obj_1.profile;
  const _expr_with_1_1 = _expr_with_1_obj_2.age;
  
  // Build context
  const _withContext_1 = {
    "userAge": _expr_with_1_1
  };
  
  // Build results object
  const _results = {
    result: _expr_bin_1,
    with: _withContext_1,
    // ...other metadata
  };
  
  return _results;
}, metadata);
```

This transformation ensures:

1. **Zero-Cost Disabling**: When verifications are disabled (e.g., in production), none of the expressions are ever evaluated
2. **Single Evaluation**: Each part of the expression is evaluated exactly once in the correct order
3. **Side Effect Safety**: Expressions with side effects won't execute when verifications are disabled
4. **Consistent Behavior**: Both direct expressions and function expressions behave identically

The transformation wraps all expressions in a function that is only called by the runtime verification function (`_testy_verify`) when verifications are enabled. This applies to both the main `verify()` expression and any `with()` expressions in the chain.

For function expressions that were already lazy:

```javascript
// Original code with already-lazy function
verify(() => expensiveComputation() > threshold);

// Transformed code preserves the lazy behavior
_testy_verify(() => {
  const _expr_fn_1 = () => expensiveComputation() > threshold;
  const _expr_call_1 = _expr_fn_1();  // Only called during verification
  
  const _results = {
    result: _expr_call_1,
    // ...other metadata
  };
  
  return _results;
}, metadata);
```

This approach guarantees that expressions are never evaluated when verifications are disabled, regardless of how they were originally written.

### Transform Result Structure

```typescript
interface TransformedVerifyChain {
  // Function that executes all expressions and returns results
  evaluationFunction: () => ChainEvaluationResult;
  
  // Metadata for all expressions in the chain
  metadata: {
    source: string;
    location: SourceLocation;
    
    // Main verify expression
    mainExpression: ExpressionMetadata;
    
    // With expressions (if any), in evaluation order
    withExpressions: Array<{
      name: string;
      expression: ExpressionMetadata;
    }>;
    
    // Track context building order
    contextOrder: string[];  // Names of with() expressions in order
  };
}

interface ChainEvaluationResult {
  // Main expression result
  main: {
    values: Record<string, any>;
    result: any;
    error?: Error;
  };
  
  // With expression results
  withResults: Array<{
    name: string;
    values: Record<string, any>;
    result: any;
    error?: Error;
  }>;
  
  // Context built from with values
  context: Record<string, any>;
  
  // Overall verification result
  verifyResult: boolean;
}

interface ExpressionMetadata {
  source: string;
  rootNode: ExpressionNode;
  evaluationOrder: string[];
}
```

## Recursive AST Transformation

The core of the transformation is a recursive function that processes each expression in the verification chain. This includes both the main `verify()` expression and any `with()` expressions:

```javascript
interface TransformResult {
  declarations: Declaration[];
  reference: Identifier;
  node: ExpressionNode;  // Complete tree structure
}

interface ExpressionNode {
  id: string;
  type: string;
  code: string;
  varName: string;
  
  // Tree structure
  children: ExpressionNode[];
  parent?: string;  // Parent ID for easy traversal
  
  // Expression-specific metadata
  operator?: string;     // For binary/logical/unary
  property?: string;     // For member expressions
  computed?: boolean;    // For computed properties
  callee?: ExpressionNode;  // For call expressions
  arguments?: ExpressionNode[];  // For call expressions
  
  // Evaluation metadata
  evaluationOrder: number;  // Order in which this should be evaluated
  dependencies: string[];   // Direct dependencies (for quick lookup)
}

function transformExpression(node, parent = null) {
  // Process based on node type, returning:
  // 1. An array of variable declarations
  // 2. A reference to the result
  // 3. A complete node tree structure with metadata
}

function transformVerifyChain(verifyCall, chainedCalls) {
  // Transform the main verify expression
  const mainExpression = transformExpression(verifyCall.arguments[0]);
  
  // Identify and transform with() calls
  const withExpressions = [];
  const otherCalls = [];
  
  for (const call of chainedCalls) {
    if (call.callee.property.name === 'with') {
      const name = call.arguments[0].value;
      const expression = transformExpression(call.arguments[1]);
      withExpressions.push({ name, expression });
    } else {
      otherCalls.push(call);
    }
  }
  
  // Generate combined transformation
  return generateCombinedTransformation(mainExpression, withExpressions, otherCalls);
}
```

### Key Algorithm Features

1. **Bottom-Up Construction**: 
   - Starts with terminal nodes (literals, identifiers)
   - Builds complex expressions using results from sub-expressions

2. **Declaration Accumulation**:
   - Each node returns all declarations needed for its evaluation
   - Parent nodes combine declarations from child nodes

3. **Reference Passing**:
   - Each node returns a reference to its result
   - Parent nodes use these references to build their expressions

4. **Complete Tree Structure**:
   - Each node maintains parent-child relationships
   - Full expression graph preserved for visualization
   - Dependencies explicitly tracked

5. **Evaluation Order Tracking**:
   - Post-order traversal establishes execution sequence
   - Enables precise error attribution

6. **Lazy Evaluation**:
   - All expressions are wrapped in functions
   - Functions are only executed when verifications are enabled
   - Direct expressions and function expressions are treated consistently

## Implementation by Node Type

### Terminal Nodes

Terminal nodes (literals, identifiers) form the base case of the recursion:

```javascript
// For literals (numbers, strings, booleans)
case 'NumericLiteral':
case 'StringLiteral':
case 'BooleanLiteral':
  const nodeId = generateUniqueId();
  const varName = `_expr_${nodeId}`;
  
  const exprNode: ExpressionNode = {
    id: nodeId,
    type: node.type,
    code: getSourceFromNode(node),
    varName: varName,
    children: [],
    parent: parent?.id,
    evaluationOrder: -1,  // Set later
    dependencies: []
  };
  
  return {
    declarations: [
      t.variableDeclaration("const", [
        t.variableDeclarator(
          t.identifier(varName),
          node
        )
      ])
    ],
    reference: t.identifier(varName),
    node: exprNode
  };
```

### Composite Nodes

Composite nodes (expressions, operations) combine results from child nodes:

```javascript
case 'BinaryExpression': {
  const nodeId = generateUniqueId();
  const varName = `_expr_${nodeId}`;
  
  // Create node structure first
  const exprNode: ExpressionNode = {
    id: nodeId,
    type: node.type,
    code: getSourceFromNode(node),
    varName: varName,
    children: [],
    parent: parent?.id,
    operator: node.operator,
    evaluationOrder: -1,
    dependencies: []
  };
  
  // Process operands with this node as parent
  const left = transformExpression(node.left, exprNode);
  const right = transformExpression(node.right, exprNode);
  
  // Update node with children and dependencies
  exprNode.children = [left.node, right.node];
  exprNode.dependencies = [left.node.id, right.node.id];
  
  // Create declaration
  const binaryDecl = t.variableDeclaration("const", [
    t.variableDeclarator(
      t.identifier(varName),
      t.binaryExpression(
        node.operator,
        left.reference,
        right.reference
      )
    )
  ]);
  
  return {
    declarations: [
      ...left.declarations,
      ...right.declarations,
      binaryDecl
    ],
    reference: t.identifier(varName),
    node: exprNode
  };
}
```

## Complex Node Type Handling

### Member Expressions

```javascript
case 'MemberExpression': {
  const nodeId = generateUniqueId();
  const varName = `_expr_${nodeId}`;
  
  const exprNode: ExpressionNode = {
    id: nodeId,
    type: node.type,
    code: getSourceFromNode(node),
    varName: varName,
    children: [],
    parent: parent?.id,
    property: node.property.name || node.property.value,
    computed: node.computed,
    evaluationOrder: -1,
    dependencies: []
  };
  
  const object = transformExpression(node.object, exprNode);
  
  exprNode.children = [object.node];
  exprNode.dependencies = [object.node.id];
  
  const memberDecl = t.variableDeclaration("const", [
    t.variableDeclarator(
      t.identifier(varName),
      t.memberExpression(
        object.reference,
        node.property,
        node.computed
      )
    )
  ]);
  
  return {
    declarations: [
      ...object.declarations,
      memberDecl
    ],
    reference: t.identifier(varName),
    node: exprNode
  };
}
```

### Call Expressions

```javascript
case 'CallExpression': {
  const nodeId = generateUniqueId();
  const varName = `_expr_${nodeId}`;
  
  const exprNode: ExpressionNode = {
    id: nodeId,
    type: node.type,
    code: getSourceFromNode(node),
    varName: varName,
    children: [],
    parent: parent?.id,
    evaluationOrder: -1,
    dependencies: []
  };
  
  const callee = transformExpression(node.callee, exprNode);
  const args = node.arguments.map(arg => transformExpression(arg, exprNode));
  
  exprNode.callee = callee.node;
  exprNode.arguments = args.map(a => a.node);
  exprNode.children = [callee.node, ...args.map(a => a.node)];
  exprNode.dependencies = [callee.node.id, ...args.map(a => a.node.id)];
  
  const callDecl = t.variableDeclaration("const", [
    t.variableDeclarator(
      t.identifier(varName),
      t.callExpression(
        callee.reference,
        args.map(a => a.reference)
      )
    )
  ]);
  
  return {
    declarations: [
      ...callee.declarations,
      ...args.flatMap(a => a.declarations),
      callDecl
    ],
    reference: t.identifier(varName),
    node: exprNode
  };
}
```

### Assignment Expressions

```javascript
case 'AssignmentExpression': {
  const nodeId = generateUniqueId();
  const varName = `_expr_${nodeId}`;
  
  const exprNode: ExpressionNode = {
    id: nodeId,
    type: node.type,
    code: getSourceFromNode(node),
    varName: varName,
    children: [],
    parent: parent?.id,
    operator: node.operator,
    evaluationOrder: -1,
    dependencies: []
  };
  
  // Process right side first
  const right = transformExpression(node.right, exprNode);
  
  // Handle left side - special handling for destructuring
  let left;
  if (node.left.type === 'ObjectPattern' || node.left.type === 'ArrayPattern') {
    // For destructuring, create a minimal node
    left = {
      declarations: [],
      reference: node.left,
      node: {
        id: generateUniqueId(),
        type: node.left.type,
        code: getSourceFromNode(node.left),
        varName: '',
        children: [],
        evaluationOrder: -1,
        dependencies: []
      }
    };
  } else {
    left = transformExpression(node.left, exprNode);
  }
  
  exprNode.children = [left.node, right.node];
  exprNode.dependencies = [left.node.id, right.node.id];
  
  const assignDecl = t.variableDeclaration("const", [
    t.variableDeclarator(
      t.identifier(varName),
      t.assignmentExpression(
        node.operator,
        left.reference,
        right.reference
      )
    )
  ]);
  
  return {
    declarations: [
      ...right.declarations,
      ...left.declarations,
      assignDecl
    ],
    reference: t.identifier(varName),
    node: exprNode
  };
}
```

## Evaluation Order

After building the tree structure, we establish the evaluation order through post-order traversal:

```javascript
function setEvaluationOrder(root: ExpressionNode): string[] {
  const order: string[] = [];
  let counter = 0;
  
  function visit(node: ExpressionNode) {
    // Visit children first (post-order traversal)
    for (const child of node.children) {
      visit(child);
    }
    node.evaluationOrder = counter++;
    order.push(node.id);
  }
  
  visit(root);
  return order;
}
```

## Enhanced Transform Result

The final transformation produces a rich structure that supports flexible reporting:

```typescript
interface TransformedVerify {
  // The function that will be executed
  evaluationFunction: () => EvaluationResult;
  
  // Complete metadata about the expression
  metadata: {
    source: string;
    location: SourceLocation;
    rootNode: ExpressionNode;
    evaluationOrder: string[];  // Ordered list of node IDs for evaluation
  };
}

interface EvaluationResult {
  values: Record<string, any>;  // id -> evaluated value
  result: any;  // Final result
  error?: Error;  // If evaluation failed
  errorNodeId?: string;  // Which node caused the error
}
```

## Example Transformation

Let's trace through a complete example to illustrate the transformation:

### Original Code:
```javascript
verify(user.age > 18);
```

### AST Structure:
```
BinaryExpression (>)
├── MemberExpression (user.age)
│   └── Identifier (user)
└── NumericLiteral (18)
```

### Transformation Process:

1. **Process `user` (Identifier)**:
   ```javascript
   const _expr_user_1 = user;
   ```
   Returns: `{ declarations: [decl], reference: _expr_user_1, meta: {...} }`

2. **Process `user.age` (MemberExpression)**:
   ```javascript
   const _expr_member_1 = _expr_user_1.age;
   ```
   Returns: `{ declarations: [userDecl, memDecl], reference: _expr_member_1, meta: {...} }`

3. **Process `18` (NumericLiteral)**:
   ```javascript
   const _expr_num_1 = 18;
   ```
   Returns: `{ declarations: [numDecl], reference: _expr_num_1, meta: {...} }`

4. **Process `user.age > 18` (BinaryExpression)**:
   ```javascript
   const _expr_bin_1 = _expr_member_1 > _expr_num_1;
   ```
   Returns: `{ declarations: [userDecl, memDecl, numDecl, binDecl], reference: _expr_bin_1, meta: {...} }`

### Final Transformed Code:

```javascript
_testy_verify(() => {
  const _expr_1 = user;
  const _expr_2 = _expr_1.age;
  const _expr_3 = 18;
  const _expr_4 = _expr_2 > _expr_3;

  // Store values for reporting
  const _results = {
    values: {
      "node_1": _expr_1,
      "node_2": _expr_2,
      "node_3": _expr_3,
      "node_4": _expr_4
    },
    result: _expr_4
  };
  
  return _results;
}, {
  source: "user.age > 18",
  location: { file: "test.js", line: 42, column: 10 },
  rootNode: {
    id: "node_4",
    type: "BinaryExpression",
    code: "user.age > 18",
    varName: "_expr_4",
    operator: ">",
    evaluationOrder: 3,
    children: [
      {
        id: "node_2",
        type: "MemberExpression",
        code: "user.age",
        varName: "_expr_2",
        property: "age",
        evaluationOrder: 1,
        children: [
          {
            id: "node_1",
            type: "Identifier",
            code: "user",
            varName: "_expr_1",
            evaluationOrder: 0,
            children: [],
            dependencies: []
          }
        ],
        dependencies: ["node_1"]
      },
      {
        id: "node_3",
        type: "NumericLiteral",
        code: "18",
        varName: "_expr_3",
        evaluationOrder: 2,
        children: [],
        dependencies: []
      }
    ],
    dependencies: ["node_2", "node_3"]
  },
  evaluationOrder: ["node_1", "node_2", "node_3", "node_4"]
});
```

## Complex Example

Let's see a more complex example:

### Original Code:
```javascript
verify(({ name, age } = getUser()).age >= 18);
```

### Final Transformed Code:

```javascript
_testy_verify(() => {
  const _expr_1 = getUser;
  const _expr_2 = _expr_1();
  const _expr_3 = ({ name, age } = _expr_2);
  const _expr_4 = _expr_3.age;
  const _expr_5 = 18;
  const _expr_6 = _expr_4 >= _expr_5;

  // Store values for reporting
  const _results = {
    values: {
      "node_1": _expr_1,
      "node_2": _expr_2,
      "node_3": _expr_3,
      "node_4": _expr_4,
      "node_5": _expr_5,
      "node_6": _expr_6
    },
    result: _expr_6
  };
  
  return _results;
}, {
  source: "({ name, age } = getUser()).age >= 18",
  location: { file: "test.js", line: 55, column: 3 },
  rootNode: {
    id: "node_6",
    type: "BinaryExpression",
    code: "({ name, age } = getUser()).age >= 18",
    varName: "_expr_6",
    operator: ">=",
    evaluationOrder: 5,
    children: [
      {
        id: "node_4",
        type: "MemberExpression",
        code: "({ name, age } = getUser()).age",
        varName: "_expr_4",
        property: "age",
        evaluationOrder: 3,
        children: [
          {
            id: "node_3",
            type: "AssignmentExpression",
            code: "({ name, age } = getUser())",
            varName: "_expr_3",
            operator: "=",
            evaluationOrder: 2,
            children: [
              {
                id: "node_2",
                type: "CallExpression",
                code: "getUser()",
                varName: "_expr_2",
                evaluationOrder: 1,
                children: [
                  {
                    id: "node_1",
                    type: "Identifier",
                    code: "getUser",
                    varName: "_expr_1",
                    evaluationOrder: 0,
                    children: [],
                    dependencies: []
                  }
                ],
                dependencies: ["node_1"]
              }
            ],
            dependencies: ["node_2"]
          }
        ],
        dependencies: ["node_3"]
      },
      {
        id: "node_5",
        type: "NumericLiteral",
        code: "18",
        varName: "_expr_5",
        evaluationOrder: 4,
        children: [],
        dependencies: []
      }
    ],
    dependencies: ["node_4", "node_5"]
  },
  evaluationOrder: ["node_1", "node_2", "node_3", "node_4", "node_5", "node_6"]
});
```

## Implementation in Babel Plugin

The transformation algorithm is implemented as a Babel plugin that detects and transforms verification chains:

```javascript
module.exports = function(babel) {
  const { types: t } = babel;
  
  return {
    visitor: {
      CallExpression(path) {
        // Detect verify() calls with potential chains
        if (isVerifyFunction(path.node.callee)) {
          const chain = collectChainedCalls(path);
          
          if (chain.length > 1) {
            // Transform entire chain
            transformVerifyChain(path, chain);
          } else {
            // Transform single verify call
            transformSingleVerify(path);
          }
        }
      }
    }
  };
};

function collectChainedCalls(path) {
  const calls = [path.node];
  let current = path.parentPath;
  
  // Walk up the AST to find chained method calls
  while (current && current.isCallExpression() && 
         current.node.callee.type === 'MemberExpression' &&
         current.node.callee.object === current.parentPath?.node) {
    calls.push(current.node);
    current = current.parentPath;
  }
  
  return calls.reverse(); // Return in execution order
}

function transformVerifyChain(path, chain) {
  const verifyCall = chain[0];
  const chainedCalls = chain.slice(1);
  
  // Transform main verify expression
  const mainTransform = transformExpression(verifyCall.arguments[0]);
  
  // Transform with expressions
  const withTransforms = [];
  for (const call of chainedCalls) {
    if (call.callee.property.name === 'with') {
      const name = call.arguments[0].value;
      const expr = call.arguments[1];
      withTransforms.push({
        name,
        transform: transformExpression(expr)
      });
    }
  }
  
  // Generate combined evaluation function
  const evaluationFn = createChainEvaluationFunction(mainTransform, withTransforms);
  
  // Generate metadata
  const metadata = createChainMetadata(mainTransform, withTransforms, verifyCall);
  
  // Replace entire chain with instrumented call
  path.parentPath.replaceWith(
    t.callExpression(
      t.identifier("_testy_verify"),
      [evaluationFn, metadata]
    )
  );
}

function createChainEvaluationFunction(mainTransform, withTransforms) {
  const statements = [];
  
  // Initialize with results array
  statements.push(
    t.variableDeclaration("const", [
      t.variableDeclarator(
        t.identifier("_with_results"),
        t.arrayExpression([])
      )
    ])
  );
  
  // Add declarations for each with expression
  withTransforms.forEach((withTransform, index) => {
    // Add variable declarations
    statements.push(...withTransform.transform.declarations);
    
    // Capture results
    statements.push(
      t.expressionStatement(
        t.callExpression(
          t.memberExpression(
            t.identifier("_with_results"),
            t.identifier("push")
          ),
          [createWithResultObject(withTransform)]
        )
      )
    );
  });
  
  // Build context object
  statements.push(createContextBuilder());
  
  // Add main expression evaluation
  statements.push(...mainTransform.declarations);
  
  // Return combined results
  statements.push(createReturnStatement(mainTransform));
  
  return t.arrowFunctionExpression([], t.blockStatement(statements));
}
```

## Handling Edge Cases

### Optional Chaining

For expressions with optional chaining (`?.`), the transformation preserves the short-circuit behavior:

```javascript
// Original: user?.profile?.address
// Transformed:
const _expr_user_1 = user;
const _expr_opt_1 = _expr_user_1 == null ? undefined : _expr_user_1.profile;
const _expr_opt_2 = _expr_opt_1 == null ? undefined : _expr_opt_1.address;
```

### Nullish Coalescing

For nullish coalescing (`??`), the transformation preserves the semantics:

```javascript
// Original: value ?? defaultValue
// Transformed:
const _expr_val_1 = value;
const _expr_default_1 = defaultValue;
const _expr_null_1 = _expr_val_1 == null ? _expr_default_1 : _expr_val_1;
```

### Logical Operations

Short-circuit evaluation in logical operators (`&&`, `||`) is preserved:

```javascript
// Original: condition && doSomething()
// Transformed:
const _expr_cond_1 = condition;
const _expr_logical_1 = _expr_cond_1 ? (() => {
  const _expr_call_1 = doSomething();
  return _expr_call_1;
})() : _expr_cond_1;
```

## CLI Implementation

The CLI tool provides a convenient way to apply the Babel transformation to projects that don't use Babel directly:

```bash
# Transform JavaScript files (post-build)
npx @cmdr-dev/testy transform 'dist/**/*.js'
```

This command will:
1. Find all JavaScript files matching the pattern
2. Transform them using the Babel plugin
3. Update files in place, preserving source maps

The CLI offers several configuration options:
```bash
# Get help
npx @cmdr-dev/testy --help

# Specify output directory (instead of in-place)
npx @cmdr-dev/testy transform 'dist/**/*.js' --outDir build

# Preserve original files
npx @cmdr-dev/testy transform 'dist/**/*.js' --keep-originals

# Enable verbose logging
npx @cmdr-dev/testy transform 'dist/**/*.js' --verbose
```

## Benefits of Enhanced Model

The tree-based transformation model provides several advantages:

1. **Flexible Reporting**: Supports both linear step-by-step reporting and tree visualization
2. **Precise Error Attribution**: Knows exactly which node in the expression failed
3. **Complete Expression Graph**: Preserves all relationships for debugging
4. **Future-Proof**: Can support new visualization formats without retransforming code
5. **Dependency Tracking**: Makes it easy to understand expression evaluation flow
6. **Zero-Cost Disabling**: Ensures expressions never execute when verification is disabled

### Example: Multiple Reporting Formats

With the same transformed code, we can generate different reports:

```javascript
// Linear step-by-step (current style)
function generateLinearReport(metadata, values) {
  return metadata.evaluationOrder.map((id, index) => {
    const node = findNodeById(metadata.rootNode, id);
    return `${index + 1}. ${node.code} → ${formatValue(values[id])}`;
  }).join('\n');
}

// Tree visualization
function generateTreeReport(node, values, indent = '') {
  const value = values[node.id];
  let output = `${indent}${node.code} = ${formatValue(value)}\n`;
  
  for (const child of node.children) {
    output += generateTreeReport(child, values, indent + '  ');
  }
  
  return output;
}

// Error path tracing
function traceErrorPath(metadata, errorNodeId) {
  const path = [];
  let current = findNodeById(metadata.rootNode, errorNodeId);
  
  while (current) {
    path.unshift(current);
    current = current.parent ? findNodeById(metadata.rootNode, current.parent) : null;
  }
  
  return path.map(node => node.code).join(' → ');
}
```

## Performance Considerations

1. **Minimal Overhead**: Transformations are applied only to verification expressions, not all code.

2. **Conditional Evaluation**: Runtime processing of detailed results occurs only on verification failure.

3. **Selective Transformation**: Can be applied only in development/test environments.

4. **Tree Structure**: The complete tree is only built during transformation, not at runtime.

5. **Zero-Cost Disabling**: When verifications are disabled, expressions are never evaluated.

## Error Reporting

When a verification fails, the runtime function uses the comprehensive metadata to generate detailed error reports that include all expressions:

```
FAILED: Age verification failed
Location: src/user/validate.ts:42:10

verify(userAge >= minAge):
1. userAge → 16
2. minAge → 18
3. 16 >= 18 → false ✗

with("userAge", user.profile.settings.age):
1. user → {profile: {settings: {age: 16, ...}}}
2. user.profile → {settings: {age: 16, ...}}
3. user.profile.settings → {age: 16, ...}
4. user.profile.settings.age → 16

with("minAge", config.requirements.minAge):
1. config → {requirements: {minAge: 18, ...}}
2. config.requirements → {minAge: 18, ...}
3. config.requirements.minAge → 18

Context:
- userAge: 16
- minAge: 18
```

The error report shows:
1. The main expression evaluation with step-by-step breakdown
2. Each with expression evaluation with its own steps
3. The final context values used in the verification

This comprehensive reporting helps developers quickly understand:
- Which expression failed
- How each value was computed
- The exact values that led to the failure

## Conclusion

The enhanced transformation approach provides a comprehensive solution for Testy's verification system by:

1. **Handling Complex Chains**: Transforms both `verify()` and `with()` expressions in a single pass
2. **Preserving Semantics**: Evaluates all expressions exactly once in the correct order
3. **Building Context**: Creates a context object from `with()` values for use in the main expression
4. **Detailed Reporting**: Provides step-by-step evaluation traces for all expressions
5. **Error Attribution**: Pinpoints exactly where errors occur in the expression chain
6. **Zero-Cost Disabling**: Automatically transforms all expressions to be lazily evaluated

Key benefits:
- **Decomposition of Complex Expressions**: `with()` allows breaking down large expressions into named parts
- **Comprehensive Debugging**: All sub-expressions are traced and reported
- **Flexible Architecture**: Supports future extensions like additional chain methods
- **Accurate Error Location**: Identifies which expression (main or with) caused failures
- **Production Safety**: Ensures expressions with side effects don't execute when disabled

This transformation strategy ensures that Testy provides developers with the most detailed and helpful error reporting possible, making it easier to understand and fix verification failures in complex codebases.
