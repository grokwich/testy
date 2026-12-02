# TestyScript format

The Babel plugin and the runtime share one contract: the object literal the plugin passes to `__testy_validate(...)`. This document specifies that object (`TestyScript`), the build-time structure it is generated from (`TestyTarget`), and the evaluator code emitted for each expression type. Both types are defined in `packages/core/src/layer1/types.ts`. The serializer is `packages/babel-plugin/src/layer5/testy-script-generator.ts`.

Related documents:

- [Runtime](./runtime.md): how `__testy_validate` evaluates a TestyScript
- [Failure output](./failure-output.md): how the formatters read nodes and results
- [Architecture](./architecture.md): the plugin layers that build a TestyTarget

Every example in this document is real plugin output. Each source file starts with `import { testy } from '@grokwich/testy';` on line 1, and the default plugin options were used. The plugin also inserts `import { __testy_validate } from "@grokwich/testy-runtime";`, omitted below.

## Pipeline

```
testy(expr).msg(...).with(...)           source chain
        │  layers 2-4 (parse, build nodes, validate)
        ▼
TestyTarget                               build time: ExprNode objects, no functions
        │  layer 5 (testy-script-generator.ts)
        ▼
TestyScript                               emitted code: [parent, loc, evaluator] tuples
        │  __testy_validate(script)
        ▼
ValidationError.failedTarget              the same TestyScript object
```

## TestyTarget (build time)

```ts
interface TestyTarget {
  validation: {
    code: string;              // expression source; for a context arrow, the arrow body only
    loc: [number, number];     // [line, column] of the testy() argument
    nodes: ExprNodes;          // Record<number, ExprNode>
    isContextArrow?: boolean;  // true for testy(ctx => ...)
  };
  msg?: { template: string; loc: [number, number] };
  with: Array<{
    name: string;
    code: string;
    loc: [number, number];
    nodes: ExprNodes;
    isContextArrow?: boolean;
  }>;
  throws?: { errorType: any; loc?: [number, number] };
  enabled?: boolean;
}

interface ExprNode {
  code: string;                     // source of this node
  parent: number | null;            // null for the root
  loc?: [number, number];           // [offset, length] in the expression code; absent on roots
  absLoc?: { start: { line, column }, end: { line, column } };  // position within the parsed expression
  nodeType: string;                 // Babel node type, e.g. "MemberExpression"
  meta: {
    operator?: string;              // binary, logical, unary
    property?: string;              // non-computed member
    computed?: boolean;             // member
    isMethodCall?: boolean;         // call: obj.method(...)
    methodName?: string;            // call: non-computed method name
    objectNodeId?: number;          // call: node ID of the method's object (`this`)
    arguments?: number[];           // call: declared; emitted as [] today
    pattern?: string; flags?: string;                       // RegExp literal
    value?: string;                                         // BigInt digits
    quasis?: Array<{ raw: string; cooked?: string | null }>; // template literal parts
    alternate?: number; consequent?: number; test?: number; // declared, unused
    elements?: number[]; properties?: Record<string, number>; expressions?: number[]; // declared, unused
  };
  babelExpr?: any;                  // Babel AST node, used during generation only
}
```

A real TestyTarget node, for `order.items.length` in `order.items.length > 0` (`babelExpr` omitted):

```json
{
  "code": "order.items.length",
  "parent": 1,
  "nodeType": "MemberExpression",
  "meta": { "computed": false, "property": "length" },
  "absLoc": { "start": { "line": 1, "column": 0 }, "end": { "line": 1, "column": 18 } },
  "loc": [0, 18]
}
```

Expression types without an evaluator keep a placeholder code. For example, the array literal in `[1, 2].length` has `code: "[ArrayExpression]"` and `nodeType: "ArrayExpression"`.

## TestyScript (runtime)

```ts
interface TestyScript {
  testy: {
    code: string;                  // expression source (context arrow: body only)
    loc: [number, number];         // [line, column]
    nodes: TestyScriptNodes;       // Record<number, TestyScriptNode>
  };
  with: Array<{
    name: string;
    code: string;
    loc: [number, number];
    nodes: TestyScriptNodes;
  }>;
  msg?: { template: string; loc: [number, number] };
  throws?: { errorType: any; loc?: [number, number] };
  enabled?: boolean;
  instance?: { config?: TestyConfig };
}

type TestyScriptNode = [
  number | null,                                // [0] PARENT: parent node ID, null for the root
  [number, number] | null,                      // [1] LOC: [offset, length] in the expression code, null for the root
  (ctx: any, res: Record<number, any>) => any   // [2] EVAL: evaluator
];
```

The tuple indices are exported from `@grokwich/testy-core` as `PARENT = 0`, `LOC = 1`, `EVAL = 2`.

| Field | Emitted | Content |
|-------|---------|---------|
| `testy` | always | from `TestyTarget.validation` (renamed) |
| `testy.code` | always | source text of the expression. For `testy(ctx => body)` only `body`. |
| `testy.loc` | always | `[line, column]` of the `testy()` argument (for a context arrow, the start of `ctx =>`) |
| `testy.nodes` | always | node tuples, keyed by numeric ID |
| `with` | always | array, `[]` when there are no `with()` calls; entries in chain order |
| `with[i].name` | always | first `with()` argument |
| `with[i].code`, `.loc`, `.nodes` | always | as for `testy`, for the second `with()` argument |
| `msg` | with `.msg()` | `template`: the raw string with `#{var}` placeholders; `loc`: position of the string argument |
| `throws` | with `.throws()` | `errorType`: the argument's source text as a **string** (`"TypeError"`); `loc`: its position. Not evaluated at runtime (*planned / not yet implemented*). |
| `enabled` | when `TestyTarget.enabled` is set | the current parser never sets it, so it is not emitted in practice |
| `instance` | when the callee is bound in scope | a reference to the calling instance (`instance: testy`, `instance: checkout`). For a member callee (transformed only with the plugin option `includeImports: false`), a clone of it (`instance: obj.testy`). |

Properties are emitted in the order `testy`, `with`, `msg`, `throws`, `enabled`, `instance`.

Dropped from TestyTarget: `isContextArrow` (built into the evaluators), and per node `code`, `nodeType`, `meta`, `absLoc` and `babelExpr`. A node's code is recovered from `loc`: `testy.code.substring(offset, offset + length)`.

## Locations

| Location | Form | Base |
|----------|------|------|
| `testy.loc`, `with[i].loc`, `msg.loc`, `throws.loc` | `[line, column]` | position in the source file. Line is 1-based, column 0-based. Points at the DSL argument. |
| node tuple `[1]` | `[offset, length]` | relative to that expression's own `code` (`testy.code` or `with[i].code`) |
| root node tuple `[1]` | `null` | the root spans the whole `code` |

## Node IDs

- IDs are positive integers starting at 1, assigned in depth-first pre-order: a parent before its children, and children left to right in source order.
- The root of the main expression is always node 1.
- `with()` expressions continue the numbering in chain order, so IDs are unique across the whole call and `ValidationError.results` can hold all of them in one map.
- Children of a call are the callee, then the arguments. For a method call, the callee is the member node (`obj.method`) and the object is that node's child. `meta.objectNodeId` points at it.
- Children of a computed member are the object, then the property expression. Children of a conditional are test, consequent, alternate. Children of a template literal are its `${...}` expressions.

## Evaluators

Every evaluator has the signature `(ctx, res) => value`. `ctx` is the context object (the `with()` values). Reading `res[id]` evaluates node `id` on demand and memoizes it (see [Runtime](./runtime.md#lazy-evaluation)). Evaluators are emitted as code, so identifiers are closures over the scope of the original call.

| Expression | Example code | Emitted evaluator |
|------------|--------------|-------------------|
| Identifier | `order` | `(ctx, res) => order` |
| `ctx` in a context arrow | `ctx` | `(ctx, res) => ctx` |
| Other identifier in a context arrow | `minimum` | `(ctx, res) => minimum` (closure) |
| `undefined` | `undefined` | `(ctx, res) => undefined` (an identifier) |
| Numeric, string, boolean, null literal | `0`, `"NONE"`, `true` | `(ctx, res) => 0`, `(ctx, res) => "NONE"`, `(ctx, res) => true` |
| RegExp literal | `/@/` | `(ctx, res) => /@/` |
| BigInt literal | `10n` | `(ctx, res) => 10n` |
| Template literal | `` `ORD-${order.id}` `` | ``(ctx, res) => `ORD-${res[5]}` `` |
| Binary | `order.total > 0` | `(ctx, res) => res[2] > res[4]` |
| Logical | `a && b`, `a \|\| b`, `a ?? b` | `(ctx, res) => res[2] && res[3]` (same for `\|\|`, `??`) |
| Conditional | `cart.vip ? x : y` | `(ctx, res) => res[9] ? res[11] : res[15]` |
| Unary | `!user.roles[key]`, `typeof x`, `-1` | `(ctx, res) => !res[6]`, `typeof res[21]`, `-res[18]` |
| Member | `order.total` | `(ctx, res) => res[3].total` |
| Computed member | `user.roles[key]` | `(ctx, res) => res[7][res[9]]` |
| Function call | `isValid(user)` | `(ctx, res) => res[16](res[17])` |
| Method call | `cart.items.includes(sku)` | `(ctx, res) => res[2].call(res[3], res[5])` |
| Anything else | `[1, 2]` | `(ctx, res) => (() => { throw new Error("Unsupported expression: [ArrayExpression]"); })()` |

Notes:

- Logical and conditional evaluators use the native operators on `res[...]`, so skipped operands are never evaluated.
- A method call reads the callee node (`obj.method`, a function value) and calls it with the object node as `this`. Both nodes appear in `results`.
- The context parameter must be named `ctx`. `testy(c => c.total > 10)` fails the build: `Context arrows must take a single parameter named ctx (ctx => ...), got "c"`.
- *Planned / not yet implemented*: evaluators for array and object literals, sequence, `new` and `await` expressions. These all compile to the throwing evaluator, which the runtime reports as `NodeEvaluationError` (see [Runtime](./runtime.md#nodeevaluationerror)).
- *Planned / not yet implemented*: node reuse (repeated sub-expressions such as `user.profile` get separate nodes) and constant folding (`1 + 2` is computed from two literal nodes).

## Examples

### Simple comparison

```js
const quantity = 12;
const stock = 8;
testy(quantity <= stock);
```

```js
__testy_validate({
  testy: {
    code: "quantity <= stock",
    loc: [4, 6],
    nodes: {
      1: [null, null, (ctx, res) => res[2] <= res[3]],
      2: [1, [0, 8], (ctx, res) => quantity],
      3: [1, [12, 5], (ctx, res) => stock]
    }
  },
  with: [],
  instance: testy
});
```

### Member access

```js
const order = { total: 0, items: [] };
testy(order.total > 0);
```

```js
__testy_validate({
  testy: {
    code: "order.total > 0",
    loc: [3, 6],
    nodes: {
      1: [null, null, (ctx, res) => res[2] > res[4]],
      2: [1, [0, 11], (ctx, res) => res[3].total],
      3: [2, [0, 5], (ctx, res) => order],
      4: [1, [14, 1], (ctx, res) => 0]
    }
  },
  with: [],
  instance: testy
});
```

Node 4 (`0`) is a child of the root, so it gets the next free ID after the whole subtree of node 2.

### Method call

```js
const cart = { items: ["SKU-1001", "SKU-2002"] };
const sku = "SKU-3003";
testy(cart.items.includes(sku));
```

```js
__testy_validate({
  testy: {
    code: "cart.items.includes(sku)",
    loc: [4, 6],
    nodes: {
      1: [null, null, (ctx, res) => res[2].call(res[3], res[5])],
      2: [1, [0, 19], (ctx, res) => res[3].includes],
      3: [2, [0, 10], (ctx, res) => res[4].items],
      4: [3, [0, 4], (ctx, res) => cart],
      5: [1, [20, 3], (ctx, res) => sku]
    }
  },
  with: [],
  instance: testy
});
```

At runtime, `results` for this check is `{ 1: false, 2: [Function: includes], 3: ["SKU-1001", "SKU-2002"], 4: cart, 5: "SKU-3003" }`.

### Logical operators and short-circuit

```js
const cart = { coupon: null, total: 80, vip: false };
testy((cart.coupon ?? "NONE") !== "NONE" || (cart.vip ? cart.total > 0 : cart.total >= 100));
```

```js
__testy_validate({
  testy: {
    code: "(cart.coupon ?? \"NONE\") !== \"NONE\" || (cart.vip ? cart.total > 0 : cart.total >= 100)",
    loc: [3, 6],
    nodes: {
      1: [null, null, (ctx, res) => res[2] || res[8]],
      2: [1, [0, 34], (ctx, res) => res[3] !== res[7]],
      3: [2, [1, 21], (ctx, res) => res[4] ?? res[6]],
      4: [3, [1, 11], (ctx, res) => res[5].coupon],
      5: [4, [1, 4], (ctx, res) => cart],
      6: [3, [16, 6], (ctx, res) => "NONE"],
      7: [2, [28, 6], (ctx, res) => "NONE"],
      8: [1, [39, 45], (ctx, res) => res[9] ? res[11] : res[15]],
      9: [8, [39, 8], (ctx, res) => res[10].vip],
      10: [9, [39, 4], (ctx, res) => cart],
      11: [8, [50, 14], (ctx, res) => res[12] > res[14]],
      12: [11, [50, 10], (ctx, res) => res[13].total],
      13: [12, [50, 4], (ctx, res) => cart],
      14: [11, [63, 1], (ctx, res) => 0],
      15: [8, [67, 17], (ctx, res) => res[16] >= res[18]],
      16: [15, [67, 10], (ctx, res) => res[17].total],
      17: [16, [67, 4], (ctx, res) => cart],
      18: [15, [81, 3], (ctx, res) => 100]
    }
  },
  with: [],
  instance: testy
});
```

Parentheses are not nodes: node 3's `loc` `[1, 21]` covers `cart.coupon ?? "NONE"` without the parentheses. At runtime `cart.vip` is `false`, so nodes 11 to 14 (the untaken branch) are never evaluated and are missing from `results` (`1`-`10` and `15`-`18` are present).

### Context arrow

```js
const order = { total: 250 };
const user = { creditLimit: 200 };
testy(ctx => ctx.total <= ctx.limit)
  .with("total", order.total)
  .with("limit", user.creditLimit);
```

```js
__testy_validate({
  testy: {
    code: "ctx.total <= ctx.limit",
    loc: [4, 6],
    nodes: {
      1: [null, null, (ctx, res) => res[2] <= res[4]],
      2: [1, [0, 9], (ctx, res) => res[3].total],
      3: [2, [0, 3], (ctx, res) => ctx],
      4: [1, [13, 9], (ctx, res) => res[5].limit],
      5: [4, [13, 3], (ctx, res) => ctx]
    }
  },
  with: [{
    name: "total",
    code: "order.total",
    loc: [5, 17],
    nodes: {
      6: [null, null, (ctx, res) => res[7].total],
      7: [6, [0, 5], (ctx, res) => order]
    }
  }, {
    name: "limit",
    code: "user.creditLimit",
    loc: [6, 17],
    nodes: {
      8: [null, null, (ctx, res) => res[9].creditLimit],
      9: [8, [0, 4], (ctx, res) => user]
    }
  }],
  instance: testy
});
```

`code` is the arrow body. `loc` `[4, 6]` points at `ctx =>`. Node offsets are relative to the body. Each `ctx` occurrence is its own node evaluating to the context object.

### Message and `with()`

```js
const order = { id: "A-1042", items: [] };
testy(order.items.length > 0)
  .msg("Order #{orderId} has no items")
  .with("orderId", order.id);
```

```js
__testy_validate({
  testy: {
    code: "order.items.length > 0",
    loc: [3, 6],
    nodes: {
      1: [null, null, (ctx, res) => res[2] > res[5]],
      2: [1, [0, 18], (ctx, res) => res[3].length],
      3: [2, [0, 11], (ctx, res) => res[4].items],
      4: [3, [0, 5], (ctx, res) => order],
      5: [1, [21, 1], (ctx, res) => 0]
    }
  },
  with: [{
    name: "orderId",
    code: "order.id",
    loc: [5, 19],
    nodes: {
      6: [null, null, (ctx, res) => res[7].id],
      7: [6, [0, 5], (ctx, res) => order]
    }
  }],
  msg: {
    template: "Order #{orderId} has no items",
    loc: [4, 7]
  },
  instance: testy
});
```

The `with()` nodes continue at 6. On failure, `error.message` is `Order A-1042 has no items` and `error.context` is `{ orderId: "A-1042" }`.

### Template literal

```js
const order = { id: 1042, ref: "ORD-1041" };
testy(order.ref === `ORD-${order.id}`);
```

```js
__testy_validate({
  testy: {
    code: "order.ref === `ORD-${order.id}`",
    loc: [3, 6],
    nodes: {
      1: [null, null, (ctx, res) => res[2] === res[4]],
      2: [1, [0, 9], (ctx, res) => res[3].ref],
      3: [2, [0, 5], (ctx, res) => order],
      4: [1, [14, 17], (ctx, res) => `ORD-${res[5]}`],
      5: [4, [21, 8], (ctx, res) => res[6].id],
      6: [5, [21, 5], (ctx, res) => order]
    }
  },
  with: [],
  instance: testy
});
```

The template is rebuilt from `meta.quasis` (`[{ raw: "ORD-" }, { raw: "" }]`), with each `${...}` read from its child node.

### `throws()`

```js
const order = { total: 10 };
testy(order.total > 0).throws(TypeError);
```

```js
__testy_validate({
  testy: {
    code: "order.total > 0",
    loc: [3, 6],
    nodes: { /* as in "Member access" */ }
  },
  with: [],
  throws: {
    errorType: "TypeError",
    loc: [3, 30]
  },
  instance: testy
});
```

`errorType` is a string, not the constructor. The runtime ignores `throws` (*planned / not yet implemented*).

## Compatibility rules for producers

A hand-built or alternative producer of TestyScripts must follow these rules for `__testy_validate` and the formatters to work:

- Exactly one node per expression has parent `null` (the runtime falls back to the first node, and fails on an empty table).
- The main expression's root must be node 1, because `GraphFormatter` reads `results[1]` for the header mark.
- IDs must be unique across `testy` and all `with` entries.
- Every non-root `loc` must lie inside its expression's `code`. Otherwise the formatters print `node_<id>` instead of the code.
- Evaluators must read children only through `res[id]`, and must not form cycles (a cycle raises `BadValidationExpressionError`).
