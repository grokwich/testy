# validation: Expression Node Generator

## Overview

The expression node generator (Layer 3, `packages/babel-plugin/src/layer3/expr-generator.ts`) takes a JavaScript expression string and produces a flat node structure with parent references, node types and metadata. It operates independently of the testy DSL context. Evaluator functions are **not** created here: they are generated later, as Babel AST arrow functions, by the script generator (Layer 5, `packages/babel-plugin/src/layer5/testy-script-generator.ts`) from each node's `nodeType`, `meta` and child IDs.

The generator supports two types of expressions:

1. **Regular Expressions**: Standard JavaScript expressions that are evaluated in the lexical scope
2. **Context Arrow Functions**: Arrow functions with a single `ctx` parameter that access context values. Layer 2 already strips the `ctx =>` part, so the generator receives only the arrow body plus an `isContextArrow` flag.

## Expression Node Structure

Defined in `packages/core/src/layer1/types.ts`:

```typescript
interface ExprNode {
  code: string;              // Source code for this node (regenerated, see below)
  parent: number | null;     // Parent node ID or null for root
  loc?: [number, number];    // Source location [start_index, length] within the expression; omitted for the root
  absLoc?: {                 // Absolute location from the Babel AST of the expression string
    start: { line: number; column: number };
    end: { line: number; column: number };
  };
  nodeType: string;          // Babel node type, e.g. "BinaryExpression", "Identifier"
  meta: {
    operator?: string;       // Binary, logical and unary expressions
    property?: string;       // Non-computed member expressions
    computed?: boolean;      // Member expressions
    arguments?: number[];    // Call expressions (currently always [])
    isMethodCall?: boolean;  // Call expressions whose callee is a member expression
    methodName?: string;     // Non-computed method name for method calls
    objectNodeId?: number;   // ID of the object node for method calls (set in a second pass)
    pattern?: string;        // RegExpLiteral pattern
    flags?: string;          // RegExpLiteral flags
    value?: string;          // BigIntLiteral digits
    quasis?: Array<{ raw: string; cooked?: string | null }>; // TemplateLiteral string parts
    // Declared in the type but not populated yet:
    alternate?: number; consequent?: number; test?: number;
    elements?: number[]; properties?: Record<string, number>; expressions?: number[];
  };
  babelExpr?: any;           // Babel AST node (used during transformation only)
}

type ExprNodes = Record<number, ExprNode>;
```

The expression-level wrapper (code, loc, nodes, isContextArrow) is not produced by the generator; it is assembled by the target builder as `TestyTarget.validation` / `TestyTarget.with[i]` (see [Testy Target Schema](./testy-target-schema.md)).

## Node Generation Process

### 1. Entry Point

```typescript
// layer3/index.ts – convenience wrapper with a fresh generator (IDs start at 1)
export function buildExpressionNodes(
  source: string,
  options: { isContextArrow?: boolean } = {}
): { nodes: Record<number, ExprNode>; rootId: number } {
  const generator = new ExprNodeGenerator();
  return generator.generateNodes(source, options);
}

// layer3/expr-generator.ts
export class ExprNodeGenerator {
  private nodes: Record<number, ExprNode> = {};
  private nextId = 1;   // NOT reset between generateNodes() calls

  generateNodes(source: string, options: { isContextArrow?: boolean } = {}) {
    // Parse with @babel/parser parseExpression (plugins: typescript, jsx)
    const ast = parseExpression(source);

    // Reset nodes, but keep nextId for global ID sequencing
    this.nodes = {};

    // Pre-order traversal: the root gets the lowest ID, children follow
    this.rootId = this.processNode(ast, null, options.isContextArrow || false);

    // Second pass: link method-call object references
    this.linkMethodCallReferences();

    return { nodes: this.nodes, rootId: this.rootId };
  }
}
```

The target builder's `compileTestyAST` uses a **single** `ExprNodeGenerator` for the validation expression and all with() expressions, so node IDs are unique across a whole testy() chain (e.g. validation nodes 1-4, first with() nodes 5-6, ...).

### 2. Context Arrow Function Handling

The generator does not parse `ctx => ...` itself. Layer 2 passes the arrow body (e.g. `ctx.user.age > 18`) with `isContextArrow: true`. The `ctx` parameter is not treated specially during node generation: every `ctx` identifier becomes an ordinary `Identifier` node with its own (pre-order) ID, so `ctx.user` is a member node whose object child is the `ctx` node. Only the evaluator of that `ctx` node differs: Layer 5 emits `(ctx, res) => ctx` for it (see Evaluator Generation).

### 3. Node Building

Each node is created **before** its children (pre-order), so parents always have lower IDs than their descendants:

```typescript
const exprNode: ExprNode = {
  code: this.nodeToString(node),
  parent: parentId,
  nodeType: node.type,
  meta: this.extractNodeMetadata(node),
  babelExpr: node
};
// absLoc from node.loc; loc = [startOffset, length] only for non-root nodes
```

Children are processed per node type (`processChildren`):

| Node type | Child nodes (in ID order) |
|-----------|---------------------------|
| `BinaryExpression`, `LogicalExpression` | left, right |
| `UnaryExpression` | argument |
| `MemberExpression` | object; property only if `computed` |
| `CallExpression` | callee, then arguments |
| `ConditionalExpression` | test, consequent, alternate |
| `TemplateLiteral` | the `${...}` expressions |
| `ArrayExpression` | non-empty elements |
| `ObjectExpression` | computed keys and values of properties; spread arguments |
| anything else | none (leaf) |

`code` is regenerated by `nodeToString`, not copied from the source: string literals are always double-quoted, numbers are normalized (`0x10` becomes `16`), template literals are rebuilt from their parts (`` `hi ${name}` ``), RegExp literals keep pattern and flags (`/b+/i`), BigInt literals keep their `n` suffix (`5n`), parentheses are dropped, unary operators are glued to their operand (`typeof g` becomes `typeofg`), and unsupported node types are rendered as a placeholder such as `[AwaitExpression]` or `[ArrayExpression]`.

### 4. Method Call Linking

After building, `linkMethodCallReferences()` visits every `CallExpression` with `meta.isMethodCall` and sets `meta.objectNodeId` to the first child of its callee member node (the object). This lets Layer 5 emit `res[callee].call(res[obj], args)` so that `this` is preserved.

### 5. Evaluator Generation (Layer 5)

`createExprNodesObject` / `generateEvaluatorFunction` in `layer5/testy-script-generator.ts` compute each node's child IDs (nodes whose `parent` is the node, in ID order) and emit an arrow function `(ctx, res) => ...` that reads child results from `res`. At runtime `res[id]` evaluates node `id` lazily on first access (see [Runtime Expression Verification](./testy-target-validation.md)), so operands an operator does not read are never evaluated:

| Node type | Generated evaluator |
|-----------|---------------------|
| `Identifier` | `(ctx, res) => name` (closure over lexical scope, also inside context arrows); in context arrow mode the `ctx` identifier itself becomes `(ctx, res) => ctx` |
| `NumericLiteral`, `StringLiteral`, `BooleanLiteral`, `NullLiteral` | `(ctx, res) => <literal>` |
| `RegExpLiteral` | `(ctx, res) => /<meta.pattern>/<meta.flags>` |
| `BigIntLiteral` | `(ctx, res) => <meta.value>n` |
| `TemplateLiteral` | a template literal built from `meta.quasis` with each `${...}` read from its child: `` (ctx, res) => `hi ${res[2]}` `` |
| other `*Literal` types | fall through to the "Unsupported expression" evaluator below |
| `BinaryExpression` | `(ctx, res) => res[left] <op> res[right]` |
| `LogicalExpression` | `(ctx, res) => res[left] <op> res[right]` with `<op>` = `meta.operator` (`&&`, `\|\|`, `??`); short-circuits |
| `ConditionalExpression` | `(ctx, res) => res[test] ? res[consequent] : res[alternate]`; only the taken branch is evaluated |
| `UnaryExpression` | `(ctx, res) => <op>res[arg]` |
| `MemberExpression` | `(ctx, res) => res[obj].prop` or `res[obj][res[prop]]` (computed); this includes `ctx.user` / `ctx[key]`, whose object child is the `ctx` node |
| `CallExpression` (method call `obj.name(...)` or `obj[k](...)`, i.e. `meta.isMethodCall` with a linked `meta.objectNodeId`) | `(ctx, res) => res[callee].call(res[obj], res[arg1], ...)` (the callee member node is evaluated too, and `this` is the object) |
| `CallExpression` (function) | `(ctx, res) => res[callee](res[arg1], ...)` |
| anything else (including a supported type whose child count does not fit) | `(ctx, res) => (() => { throw new Error("Unsupported expression: <code>"); })()` |

Known limitations of the current implementation:

- *Planned / not yet implemented*: evaluators for `ArrayExpression`, `ObjectExpression`, `AwaitExpression`, `TaggedTemplateExpression`, etc. They get nodes (and children where listed above) but no working evaluator.

In context arrow mode only the `ctx` node reads from the context (`(ctx, res) => ctx`); everything built on it walks through child results like any other expression (`ctx.user.age` becomes `res[n].age` over `res[m].user` over the `ctx` node), so `ctx[key]`, a bare `ctx` operand (`ok && ctx`), a whole body of `ctx` and method calls on context values (`ctx.set.has(x)`, with `this` bound) all work. Bare identifiers other than `ctx` (e.g. `limit` in `ctx => ctx.a > limit`) refer to the lexical scope, just as in plain JavaScript. Numeric literals keep their full value (`1.5`, `1e3`, `0x10`, `1_000`).

## Expression Types

The examples below show the generated nodes (from `buildExpressionNodes`, `absLoc`/`babelExpr` omitted) together with the evaluator that Layer 5 emits for each node.

### 1. Binary Expressions

```typescript
// Expression: x > 5
{
  1: { code: "x > 5", parent: null, nodeType: "BinaryExpression", meta: { operator: ">" } },
     // eval: (ctx, res) => res[2] > res[3]
  2: { code: "x", parent: 1, loc: [0, 1], nodeType: "Identifier", meta: {} },
     // eval: (ctx, res) => x
  3: { code: "5", parent: 1, loc: [4, 1], nodeType: "NumericLiteral", meta: {} }
     // eval: (ctx, res) => 5
}
```

### 2. Member Expressions

```typescript
// Expression: user.profile.age
{
  1: { code: "user.profile.age", parent: null, nodeType: "MemberExpression", meta: { computed: false, property: "age" } },
     // eval: (ctx, res) => res[2].age
  2: { code: "user.profile", parent: 1, loc: [0, 12], nodeType: "MemberExpression", meta: { computed: false, property: "profile" } },
     // eval: (ctx, res) => res[3].profile
  3: { code: "user", parent: 2, loc: [0, 4], nodeType: "Identifier", meta: {} }
     // eval: (ctx, res) => user
}
```

### 3. Function Calls

```typescript
// Expression: getData()
{
  1: { code: "getData()", parent: null, nodeType: "CallExpression", meta: { arguments: [] } },
     // eval: (ctx, res) => res[2]()
  2: { code: "getData", parent: 1, loc: [0, 7], nodeType: "Identifier", meta: {} }
     // eval: (ctx, res) => getData
}

// Expression: items.includes(x)
{
  1: { code: "items.includes(x)", parent: null, nodeType: "CallExpression",
       meta: { isMethodCall: true, methodName: "includes", arguments: [], objectNodeId: 3 } },
     // eval: (ctx, res) => res[2].call(res[3], res[4])
  2: { code: "items.includes", parent: 1, loc: [0, 14], nodeType: "MemberExpression", meta: { computed: false, property: "includes" } },
     // eval: (ctx, res) => res[3].includes
  3: { code: "items", parent: 2, loc: [0, 5], nodeType: "Identifier", meta: {} },
     // eval: (ctx, res) => items
  4: { code: "x", parent: 1, loc: [15, 1], nodeType: "Identifier", meta: {} }
     // eval: (ctx, res) => x
}
```

### 4. Template, RegExp and BigInt Literals

```typescript
// Expression: `hi ${name}`
{
  1: { code: "`hi ${name}`", parent: null, nodeType: "TemplateLiteral",
       meta: { quasis: [{ raw: "hi ", cooked: "hi " }, { raw: "", cooked: "" }] } },
     // eval: (ctx, res) => `hi ${res[2]}`
  2: { code: "name", parent: 1, loc: [6, 4], nodeType: "Identifier", meta: {} }
     // eval: (ctx, res) => name
}

// Expression: /b+/i  -> { code: "/b+/i", nodeType: "RegExpLiteral", meta: { pattern: "b+", flags: "i" } }, eval: (ctx, res) => /b+/i
// Expression: 5n     -> { code: "5n", nodeType: "BigIntLiteral", meta: { value: "5" } }, eval: (ctx, res) => 5n
```

## Evaluator Types

### 1. Scope-Capturing Evaluators

Regular identifiers compile to a direct reference, so the evaluator closes over the lexical scope at the call site. There is no context lookup and no `eval()`:

```typescript
(ctx, res) => user
```

In context arrow mode, the `ctx` identifier node returns the context object (the with() values), and members of it read from that node's result; other identifiers still refer to the lexical scope:

```typescript
(ctx, res) => ctx            // the ctx node
(ctx, res) => res[3].userAge // ctx.userAge, with node 3 = ctx
```

### 2. Property Access

Member expressions read the already-evaluated object from `res`. Access is not guarded: if the object is `null`/`undefined`, the native `TypeError` is thrown and wrapped by the runtime in a `NodeEvaluationError`. (The `propAccess()` helper in `@cmdr-dev/testy-core` is not used by generated evaluators.)

```typescript
(ctx, res) => res[2].profile
```

### 3. Operation Evaluators

Operators are emitted inline from `meta.operator` (binary and unary operators have a regex fallback on `code`). Because `res[id]` is evaluated on access, logical and conditional evaluators short-circuit like JavaScript (in `res[2] && res[3]`, `res[3]` is only evaluated if `res[2]` is truthy):

```typescript
(ctx, res) => res[2] >= res[3]
(ctx, res) => res[2] && res[3]
(ctx, res) => res[2] ?? res[3]
(ctx, res) => res[2] ? res[3] : res[4]
(ctx, res) => !res[2]
```

## Error Handling

The expression node generator follows Testy's three-tier error handling approach. Errors take `(message, { cause?, details? })`.

### 1. Internal Errors

```typescript
// Any non-Testy error during node generation is wrapped
throw new NodeGenerationError(
  `Failed to generate expression nodes: ${error.message}`,
  { cause: error, details: { source, originalError: error } }
);
```

`NodeGenerationError` is defined in `layer3/expr-generator.ts`, extends `InternalError` and uses code `TRANSFORMATION_INTERNAL_ERROR`. Unsupported node types are not rejected at generation time (see Evaluator Generation).

### 2. User Errors

```typescript
// Babel could not parse the expression string
throw new ExpressionSyntaxError(
  `Expression parsing error: ${error.message}`,
  { cause: error, details: { source, originalError: error } }
);
```

*Planned / not yet implemented*: rejecting unsupported operations with an `ExpressionSyntaxError` at build time instead of emitting a throwing evaluator.

### 3. Runtime Error Handling

During evaluation (Layer 6, `packages/runtime/src/layer6/validation.ts`), any non-Testy exception thrown by a node evaluator is wrapped and propagated:

```typescript
try {
  results[id] = evalFn(context, lazyResults);   // lazyResults: Proxy that evaluates res[id] on access
} catch (err) {
  if (!(err instanceof TestyError)) {
    throw new NodeEvaluationError(`Failed to evaluate node ${id}`, {
      cause: error,
      details: { nodeId: id, originalError: error }
    });
  }
  throw err;
}
```

See [Runtime Expression Verification](./testy-target-validation.md).

## Usage Examples

### Example 1: Regular Expression

```typescript
// Input expression
const expr = "user.profile.age >= config.minAge";

// Generated nodes
const { nodes, rootId } = buildExpressionNodes(expr);

// Result (rootId = 1)
{
  1: { code: "user.profile.age >= config.minAge", parent: null, nodeType: "BinaryExpression", meta: { operator: ">=" } },
     // eval: (ctx, res) => res[2] >= res[5]
  2: { code: "user.profile.age", parent: 1, loc: [0, 16], nodeType: "MemberExpression", meta: { computed: false, property: "age" } },
     // eval: (ctx, res) => res[3].age
  3: { code: "user.profile", parent: 2, loc: [0, 12], nodeType: "MemberExpression", meta: { computed: false, property: "profile" } },
     // eval: (ctx, res) => res[4].profile
  4: { code: "user", parent: 3, loc: [0, 4], nodeType: "Identifier", meta: {} },
     // eval: (ctx, res) => user
  5: { code: "config.minAge", parent: 1, loc: [20, 13], nodeType: "MemberExpression", meta: { computed: false, property: "minAge" } },
     // eval: (ctx, res) => res[6].minAge
  6: { code: "config", parent: 5, loc: [20, 6], nodeType: "Identifier", meta: {} }
     // eval: (ctx, res) => config
}
```

### Example 2: Context Arrow Function

```typescript
// Source: testy(ctx => ctx.userAge >= ctx.minAge)
// Layer 2 passes only the body:
const expr = "ctx.userAge >= ctx.minAge";

// Generated nodes
const { nodes, rootId } = buildExpressionNodes(expr, { isContextArrow: true });

// Result (rootId = 1) – each `ctx` identifier is its own node
{
  1: { code: "ctx.userAge >= ctx.minAge", parent: null, nodeType: "BinaryExpression", meta: { operator: ">=" } },
     // eval: (ctx, res) => res[2] >= res[4]
  2: { code: "ctx.userAge", parent: 1, loc: [0, 11], nodeType: "MemberExpression", meta: { computed: false, property: "userAge" } },
     // eval: (ctx, res) => res[3].userAge
  3: { code: "ctx", parent: 2, loc: [0, 3], nodeType: "Identifier", meta: {} },
     // eval: (ctx, res) => ctx
  4: { code: "ctx.minAge", parent: 1, loc: [15, 10], nodeType: "MemberExpression", meta: { computed: false, property: "minAge" } },
     // eval: (ctx, res) => res[5].minAge
  5: { code: "ctx", parent: 4, loc: [15, 3], nodeType: "Identifier", meta: {} }
     // eval: (ctx, res) => ctx
}
```

## See Also

- [Transformation Architecture](./testy-transformation-architecture.md)
- [TestyDSL Parser](./testy-dsl-parser.md)
- [Testy Target Builder](./testy-target-builder.md)
- [Testy Target Schema](./testy-target-schema.md)
