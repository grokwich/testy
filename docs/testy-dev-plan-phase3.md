# Testy Development Plan - Phase 3: AST Transformation and Babel Plugin

## Overview

Phase 3 focuses on implementing the AST transformation system that powers Testy's detailed error reporting capabilities. This includes creating the Babel plugin that transforms verification expressions to capture intermediate values.

## Timeline

Weeks 4-6

## Key Objectives

1. **Babel Plugin Development**: Create the core Babel plugin that transforms verify() calls
2. **AST Transformation Logic**: Implement recursive expression transformation
3. **Chain Detection**: Detect and transform verify().with().msg() chains
4. **Metadata Generation**: Generate comprehensive metadata for error reporting

## Implementation Details

### 1. Babel Plugin Package Setup

```bash
mkdir -p packages/babel-plugin/src
cd packages/babel-plugin
pnpm init
```

**packages/babel-plugin/package.json**:
```json
{
  "name": "@cmdr-dev/testy-babel-plugin",
  "version": "0.0.1",
  "type": "module",
  "main": "./dist/index.js",
  "types": "./dist/index.d.ts",
  "scripts": {
    "build": "tsc -b",
    "test": "vitest",
    "clean": "rm -rf dist"
  },
  "dependencies": {
    "@babel/core": "^7.0.0",
    "@babel/types": "^7.0.0"
  },
  "devDependencies": {
    "typescript": "^5.0.0",
    "vitest": "^0.34.0"
  }
}
```

### 2. Plugin Implementation

**packages/babel-plugin/src/index.ts**:
```typescript
import type { NodePath, PluginObj } from '@babel/core';
import type { CallExpression } from '@babel/types';
import { transformExpression } from './transform.js';
import { isVerifyFunction, detectVerifyChain } from './utils.js';

export default function testyBabelPlugin(babel: any): PluginObj {
  const { types: t } = babel;

  return {
    visitor: {
      CallExpression(path: NodePath<CallExpression>) {
        // Check if this is a verify() call
        if (isVerifyFunction(path.node.callee)) {
          // Detect if it's part of a chain (verify().with().msg())
          const chain = detectVerifyChain(path);

          if (chain) {
            transformVerifyChain(chain, t);
          } else {
            transformSingleVerify(path, t);
          }
        }
      }
    }
  };
}

function transformSingleVerify(path: NodePath<CallExpression>, t: any) {
  const expr = path.node.arguments[0];

  // Transform the expression
  const result = transformExpression(expr, t);

  // Create function that returns results
  const resultsFn = t.arrowFunctionExpression(
    [],
    t.blockStatement([
      ...result.declarations,
      createResultsObject(result, t),
      t.returnStatement(t.identifier("_results"))
    ])
  );

  // Create metadata object
  const metadata = createMetadata(expr, result, t);

  // Replace with instrumented call
  path.replaceWith(
    t.callExpression(
      t.identifier("_testy_verify"),
      [resultsFn, metadata]
    )
  );
}

function transformVerifyChain(chain: ChainInfo, t: any) {
  const { verifyCall, withCalls, msgCall } = chain;

  // Transform main verify expression
  const mainExpr = verifyCall.arguments[0];
  const mainResult = transformExpression(mainExpr, t);

  // Transform with expressions
  const withResults = withCalls.map(call => ({
    name: call.arguments[0].value,
    transform: transformExpression(call.arguments[1], t)
  }));

  // Create combined evaluation function
  const evaluationFn = createChainEvaluationFunction(
    mainResult,
    withResults,
    t
  );

  // Create comprehensive metadata
  const metadata = createChainMetadata(
    mainExpr,
    mainResult,
    withResults,
    msgCall,
    t
  );

  // Replace entire chain with instrumented call
  chain.rootPath.replaceWith(
    t.callExpression(
      t.identifier("_testy_verify"),
      [evaluationFn, metadata]
    )
  );
}
```

### 3. Transform Implementation

**packages/babel-plugin/src/transform.ts**:
```typescript
import type { Node } from '@babel/types';
import { generateUniqueId, getSourceFromNode } from './utils.js';

export interface TransformResult {
  declarations: any[];
  reference: any;
  meta: TransformMeta;
}

export interface TransformMeta {
  id: string;
  code: string;
  varName: string;
  type: string;
  children?: TransformMeta[];
  operator?: string;
  property?: string;
}

export function transformExpression(
  node: Node,
  t: any,
  prefix = "_expr"
): TransformResult {
  switch (node.type) {
    case 'NumericLiteral':
    case 'StringLiteral':
    case 'BooleanLiteral': {
      const literalId = generateUniqueId();
      const varName = `${prefix}_${literalId}`;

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
        meta: {
          id: literalId,
          code: getSourceFromNode(node),
          varName,
          type: node.type
        }
      };
    }

    case 'Identifier': {
      const identifierId = generateUniqueId();
      const varName = `${prefix}_${identifierId}`;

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
        meta: {
          id: identifierId,
          code: getSourceFromNode(node),
          varName,
          type: 'Identifier'
        }
      };
    }

    case 'BinaryExpression': {
      const left = transformExpression(node.left, t, `${prefix}_left`);
      const right = transformExpression(node.right, t, `${prefix}_right`);

      const binaryId = generateUniqueId();
      const binaryVarName = `${prefix}_${binaryId}`;

      const binaryDecl = t.variableDeclaration("const", [
        t.variableDeclarator(
          t.identifier(binaryVarName),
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
        reference: t.identifier(binaryVarName),
        meta: {
          id: binaryId,
          code: getSourceFromNode(node),
          varName: binaryVarName,
          type: 'BinaryExpression',
          operator: node.operator,
          children: [left.meta, right.meta]
        }
      };
    }

    case 'MemberExpression': {
      const object = transformExpression(node.object, t, `${prefix}_obj`);

      const memberId = generateUniqueId();
      const memberVarName = `${prefix}_${memberId}`;

      const memberDecl = t.variableDeclaration("const", [
        t.variableDeclarator(
          t.identifier(memberVarName),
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
        reference: t.identifier(memberVarName),
        meta: {
          id: memberId,
          code: getSourceFromNode(node),
          varName: memberVarName,
          type: 'MemberExpression',
          property: node.property.name || node.property.value,
          children: [object.meta]
        }
      };
    }

    case 'CallExpression': {
      const callee = transformExpression(node.callee, t, `${prefix}_callee`);
      const args = node.arguments.map((arg, index) =>
        transformExpression(arg, t, `${prefix}_arg${index}`)
      );

      const callId = generateUniqueId();
      const callVarName = `${prefix}_${callId}`;

      const callDecl = t.variableDeclaration("const", [
        t.variableDeclarator(
          t.identifier(callVarName),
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
        reference: t.identifier(callVarName),
        meta: {
          id: callId,
          code: getSourceFromNode(node),
          varName: callVarName,
          type: 'CallExpression',
          children: [callee.meta, ...args.map(a => a.meta)]
        }
      };
    }

    // Add more node types as needed...

    default:
      throw new Error(`Unsupported node type: ${node.type}`);
  }
}
```

### 4. Chain Detection and Utilities

**packages/babel-plugin/src/utils.ts**:
```typescript
import type { Node, CallExpression } from '@babel/types';
import type { NodePath } from '@babel/core';

let idCounter = 0;

export function generateUniqueId(): string {
  return `${++idCounter}`;
}

export function getSourceFromNode(node: Node): string {
  // Implementation to extract source code from node
  // This might use the node's loc property or source map
  return ''; // Placeholder
}

export function isVerifyFunction(node: Node): boolean {
  if (node.type === 'Identifier') {
    return ['verify', 'assert', 'expect', 'testy'].includes(node.name);
  }
  return false;
}

export interface ChainInfo {
  verifyCall: CallExpression;
  withCalls: CallExpression[];
  msgCall?: CallExpression;
  rootPath: NodePath;
}

export function detectVerifyChain(path: NodePath<CallExpression>): ChainInfo | null {
  const chain: ChainInfo = {
    verifyCall: path.node,
    withCalls: [],
    msgCall: undefined,
    rootPath: path
  };

  let current = path.parentPath;
  let root = path;

  // Walk up the AST to find chained calls
  while (current && current.isCallExpression() &&
         current.node.callee.type === 'MemberExpression') {
    const memberExpr = current.node.callee;

    if (memberExpr.property.type === 'Identifier') {
      const methodName = memberExpr.property.name;

      if (methodName === 'with') {
        chain.withCalls.push(current.node);
      } else if (methodName === 'msg') {
        chain.msgCall = current.node;
      }
    }

    root = current;
    current = current.parentPath;
  }

  // Only return chain info if we found chained methods
  if (chain.withCalls.length > 0 || chain.msgCall) {
    chain.rootPath = root;
    return chain;
  }

  return null;
}
```

### 5. Metadata Creation

**packages/babel-plugin/src/metadata.ts**:
```typescript
import type { Node } from '@babel/types';
import { TransformResult } from './transform.js';

export function createMetadata(
  node: Node,
  result: TransformResult,
  t: any
): any {
  return t.objectExpression([
    t.objectProperty(
      t.identifier("source"),
      t.stringLiteral(getSourceFromNode(node))
    ),
    t.objectProperty(
      t.identifier("tree"),
      createMetaTree(result.meta, t)
    ),
    t.objectProperty(
      t.identifier("parts"),
      createPartsArray(result.meta, t)
    )
  ]);
}

export function createChainMetadata(
  mainExpr: Node,
  mainResult: TransformResult,
  withResults: Array<{ name: string; transform: TransformResult }>,
  msgCall: CallExpression | undefined,
  t: any
): any {
  return t.objectExpression([
    t.objectProperty(
      t.identifier("source"),
      t.stringLiteral(getSourceFromNode(mainExpr))
    ),
    t.objectProperty(
      t.identifier("message"),
      msgCall ? msgCall.arguments[0] : t.nullLiteral()
    ),
    t.objectProperty(
      t.identifier("tree"),
      createMetaTree(mainResult.meta, t)
    ),
    t.objectProperty(
      t.identifier("parts"),
      createPartsArray(mainResult.meta, t)
    ),
    t.objectProperty(
      t.identifier("withExpressions"),
      t.objectExpression(
        withResults.map(({ name, transform }) =>
          t.objectProperty(
            t.stringLiteral(name),
            t.objectExpression([
              t.objectProperty(
                t.identifier("source"),
                t.stringLiteral(getSourceFromNode(transform.meta))
              ),
              t.objectProperty(
                t.identifier("tree"),
                createMetaTree(transform.meta, t)
              ),
              t.objectProperty(
                t.identifier("parts"),
                createPartsArray(transform.meta, t)
              )
            ])
          )
        )
      )
    ),
    t.objectProperty(
      t.identifier("contextOrder"),
      t.arrayExpression(
        withResults.map(({ name }) => t.stringLiteral(name))
      )
    )
  ]);
}

function createMetaTree(meta: TransformMeta, t: any): any {
  // Convert the meta tree to an AST representation
  return t.objectExpression([
    t.objectProperty(t.identifier("id"), t.stringLiteral(meta.id)),
    t.objectProperty(t.identifier("code"), t.stringLiteral(meta.code)),
    t.objectProperty(t.identifier("varName"), t.stringLiteral(meta.varName)),
    t.objectProperty(t.identifier("type"), t.stringLiteral(meta.type)),
    // Add more properties as needed...
  ]);
}

function createPartsArray(meta: TransformMeta, t: any): any {
  // Flatten the meta tree into a parts array for linear reporting
  const parts: any[] = [];

  function traverse(node: TransformMeta, path: string = '') {
    parts.push(
      t.objectExpression([
        t.objectProperty(t.identifier("code"), t.stringLiteral(node.code)),
        t.objectProperty(t.identifier("path"), t.stringLiteral(path || 'result')),
        t.objectProperty(t.identifier("varName"), t.stringLiteral(node.varName))
      ])
    );

    if (node.children) {
      node.children.forEach((child, index) => {
        traverse(child, `${path}${path ? '.' : ''}${index}`);
      });
    }
  }

  traverse(meta);
  return t.arrayExpression(parts);
}
```

## Key Implementation Points

### 1. Chain Detection

The plugin detects verify chains by:
1. Identifying verify() calls
2. Walking up the AST to find chained method calls
3. Collecting with() and msg() calls in order
4. Transforming the entire chain as a unit

### 2. Expression Transformation

Each expression is transformed to:
1. Create unique variable assignments for each sub-expression
2. Preserve evaluation order and dependencies
3. Generate metadata for error reporting
4. Maintain semantic equivalence

### 3. Metadata Structure

The metadata includes:
- Source code for each expression
- Tree structure showing dependencies
- Flattened parts array for linear reporting
- Context order for with() expressions

### 4. Error Prevention

The transformation ensures:
- Non-idempotent operations are evaluated only once
- Side effects are preserved
- Exception handling is maintained
- Source maps are updated correctly

## Testing

### Transform Tests

```typescript
describe('AST Transformation', () => {
  it('transforms simple expressions', () => {
    const source = 'verify(x > 5)';
    const result = transform(source);

    expect(result).toContain('_testy_verify');
    expect(result).toContain('const _expr_');
  });

  it('transforms verify chains', () => {
    const source = `
      verify(value > threshold)
        .with('value', user.score)
        .with('threshold', 10)
        .msg('Score too low');
    `;

    const result = transform(source);

    expect(result).toContain('withExpressions');
    expect(result).toContain('contextOrder');
  });

  it('preserves evaluation order', () => {
    const source = 'verify(++counter > 5)';
    const result = transform(source);

    // Should evaluate ++counter exactly once
    expect(countOccurrences(result, '++counter')).toBe(1);
  });
});
```

## Success Criteria

1. **Complete AST Transformation**
   - All JavaScript expression types handled
   - Verify chains properly detected and transformed
   - Metadata structure comprehensive and correct

2. **Semantic Preservation**
   - Transformed code behaves identically to original
   - Side effects and evaluation order preserved
   - Non-idempotent operations evaluated exactly once

3. **Error Reporting Support**
   - Metadata enables detailed error reports
   - Source locations accurately preserved
   - Expression dependencies clearly represented

4. **Performance**
   - Transformation completes quickly
   - Generated code is efficient
   - Minimal runtime overhead

## Dependencies

This phase builds on:
- Phase 1's core types and interfaces
- Phase 2's chain implementation
- Requires understanding of Babel's AST structure

## Integration Points

The Babel plugin integrates with:
- Build tools (webpack, rollup, etc.)
- TypeScript compilation pipeline
- Source map generation
- Runtime verification function (Phase 4)

## Next Steps

After Phase 3, the project will need:
- Runtime implementation to consume transformed code
- CLI tools for non-Babel environments
- Integration with various build systems
- Performance optimization and testing
