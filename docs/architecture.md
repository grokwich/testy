# Testy Architecture

This is the contributor's map of Testy: what each layer does, which data structure it hands to the next one, and the invariants that hold everything together. For using Testy see the [guide](guide.md) and [configuration](configuration.md). The runtime is covered in detail in [runtime.md](runtime.md), the `__testy_validate` argument format in [testyscript-format.md](testyscript-format.md), and how to build, test and submit changes in [contributing.md](contributing.md).

## Problem and design goals

An ordinary assertion tells you *that* `user.age >= minAge && user.verified` was false. Testy tells you *why*: the value of every sub-expression, the named values the developer attached with `with()`, and an interpolated message. Testy is a power-assert and design-by-contract library. Developers write a fluent chain:

```js
testy(user.age >= minAge).msg("#{name} is too young").with("name", user.name);
```

A Babel plugin compiles that chain into a `__testy_validate(<TestyScript>)` call. A small runtime then evaluates the call and reports every intermediate value when a check fails.

Design goals:

| Goal | Consequence in the architecture |
|------|---------------------------------|
| Explain failures down to every sub-expression | Each expression is split into numbered nodes, and the value of each node is recorded |
| Keep JavaScript semantics | Evaluators are ordinary generated JS closures. `&&`, `\|\|`, `??` and `?:` short-circuit exactly as in the source |
| No parsing or `eval` at runtime | All analysis happens at build time. The runtime only calls pre-generated arrow functions |
| Usage mistakes fail the build | Every error raised while compiling a call becomes a Babel error with a code frame at the call |
| Configurable per environment, down to zero cost | Instances have a mode (`fail-fast`, `report-fast`, `disabled`, `erased`). `erased` calls are removed at build time |
| Untouched files stay untouched | The runtime import is added only to files in which a call was transformed |

## The six layers

```mermaid
flowchart LR
    SRC["source:<br/>testy(expr).msg().with()"] --> L2
    subgraph BP["@grokwich/testy-babel-plugin (build time)"]
        L2["Layer 2<br/>call recognition +<br/>DSL parsing"] -->|TestyAST| L3["Layer 3<br/>expression node<br/>generation"]
        L3 -->|ExprNodes| L4["Layer 4<br/>TestyTarget build<br/>+ validation"]
        L4 -->|TestyTarget| L5["Layer 5<br/>TestyScript codegen<br/>+ plugin orchestration"]
    end
    L5 -->|"__testy_validate(TestyScript)"| L6
    subgraph RT["@grokwich/testy-runtime (run time)"]
        L6["Layer 6<br/>validation,<br/>formatting, reporting"]
    end
    L1["Layer 1 (@grokwich/testy-core)<br/>types, DSL fallback, errors"] -.-> BP
    L1 -.-> RT
```

Source files live in layer folders that match these numbers: `packages/core/src/layer1/`, `packages/babel-plugin/src/layer2/` … `layer5/`, and `packages/runtime/src/layer6/`. Each layer folder has an `index.ts` that re-exports its public entry points.

| Layer | Package / folder | Input | Output |
|-------|------------------|-------|--------|
| 1 | `core/src/layer1` | — | types, `createTesty`, error classes, tuple constants |
| 2 | `babel-plugin/src/layer2` | Babel `NodePath<CallExpression>` | `TestyAST` |
| 3 | `babel-plugin/src/layer3` | one expression string (+ `isContextArrow`) | `{ nodes: ExprNodes, rootId }` |
| 4 | `babel-plugin/src/layer4` | `TestyAST` | `TestyTarget` (runs Layer 3 internally) |
| 5 | `babel-plugin/src/layer5` | `TestyTarget` | Babel AST of `__testy_validate({...})`; the plugin rewrites the file |
| 6 | `runtime/src/layer6` | `TestyScript` object at run time | `true`, `false` (reported), or a thrown `ValidationError` |

### Layer 1: core types, DSL and errors

**Responsibility.** Layer 1 defines the vocabulary that every other layer shares, plus the user-facing factory.

| File | Contents |
|------|----------|
| `types.ts` | `TestyAST`, `ExprNode` / `ExprNodes`, `TestyTarget`, `TestyScript`, `TestyScriptNode(s)`, `TestyDSL`, `TestyConfig`, `Formatter`, `Reporter` |
| `errors.ts` | `ErrorCodes`, `TestyError`, `ValidationError`, `UserError` and `InternalError` hierarchies, type guards `isUserError` / `isInternalError` / `isTestyError` |
| `constants.ts` | TestyScript tuple indices `PARENT = 0`, `LOC = 1`, `EVAL = 2` |
| `testy-dsl.ts` | `createTesty(config)`, the `TestyFunction` type, and the untransformed-call fallback `testy()` |

**Contracts and invariants.**

- `createTesty({ name, enabled?, formatter?, reporter? })` returns a callable whose `config` property is read *live* by the runtime. `enabled` is a getter: an explicit value wins, otherwise `getInstanceConfig(name).enabled` from `@grokwich/testy-shared` decides. Environment changes made after the instance was created therefore still apply. The instance name defaults to `default`.
- When the plugin did not transform a call, Testy must fail loudly rather than pass silently. The core `testy()` export throws `Testy call not transformed!` with guidance. Instances from `createTesty()` return a `TestyDSLImpl` that records the chain. It evaluates the already-computed predicate value only when the chain is coerced to a primitive, so a bare untransformed `assert(x);` checks nothing.
- The conventional `assert` and `testy` instances are created in `packages/testy/src/defaults.ts`, not in core.

### Layer 2: call recognition and DSL parsing

**Responsibility.** Layer 2 decides which calls are Testy calls, then turns a recognized call chain into a `TestyAST`.

**Entry points.**

| Function | File | Contract |
|----------|------|----------|
| `isTestyCall(path)` | `layer2/ast-finder.ts` | `true` only if the callee is a plain identifier bound to a Testy instance |
| `matchesModulePattern(source, patterns)` | `layer2/ast-finder.ts` | exact module matching (see below) |
| `initConfig()` / `resetBindingCache()` | `layer2/ast-finder.ts` | reset the per-file binding cache |
| `babelToTestyAST(path)` | `layer2/babel-to-testy-ast.ts` | `NodePath<CallExpression>` → `TestyAST`, or throws `DslSyntaxError` |
| `getChainEndPath(path)` | `layer2/babel-to-testy-ast.ts` | outermost `.msg/.with/.throws` call of the chain |

**Call recognition.** On first use per file, `analyzeTestyBindings` scans the ESM imports and CommonJS `require`s of the program. It sorts the bindings it finds into four sets:

1. variables initialized from `createTesty()` imported from `@grokwich/testy` or `@grokwich/testy-core` (or a subpath)
2. the conventional instances `assert` and `testy` imported from those packages
3. variables created by a client factory (`babel.clientFactories`, default `getTesty` from modules `testy` / `testies`)
4. direct imports (`babel.directImports`, default `assert` / `testy` from modules `testy` / `testies`)

Matching is **exact**, never by substring. A module pattern matches the whole import source, the file's base name without a JS/TS extension (`./lib/testy.js`), or the folder of an index module (`./testy/index`). So `./lib/testy-helpers.js` and `@grokwich/testy-runtime` never match `testy`. Function names must equal a configured name exactly. The factory is matched by its *imported* name, so aliases work.

Only identifier callees are recognized. A member call `obj.testy(...)` is skipped, and the plugin logs an info message about it. The argument count is deliberately *not* checked in this step: a call to a recognized binding with the wrong number of arguments must fail the build, not be skipped.

**Parsing.** `babelToTestyAST` requires exactly one argument. If that argument is an arrow `ctx => <expr>` with exactly one parameter named `ctx`, only the arrow *body* is stored and `isContextArrow` is set to `true`. A block body is rejected. The parser then walks *outward* from the call one direct `.msg()` / `.with()` / `.throws()` link at a time, so it never leaves the chain: `testy(x).msg("m").then(...)` stops before `.then`. Rules for each method:

- `msg()` needs a string literal
- `with()` needs a string-literal name and a value
- `throws()` needs an argument (its source text is stored)

A repeated `.msg()` or `.throws()` overwrites the earlier one. `with` entries keep their source order. Locations are `[line (1-based), column (0-based)]` of the argument.

**Errors.** Inside the parser, every problem is raised as a plain `Error`. `babelToTestyAST` rethrows it as `DslSyntaxError("Invalid Testy call: <message>")`. `TestyError`s pass through unchanged.

### Layer 3: expression node generation

**Responsibility.** Layer 3 turns one JavaScript expression string into a flat map of nodes with parent links, node types and metadata. It does not create evaluator functions. Those are generated as code in Layer 5.

**Entry point.** `ExprNodeGenerator.generateNodes(source, { isContextArrow? })` in `layer3/expr-generator.ts` returns `{ nodes: ExprNodes, rootId }`. It parses with `@babel/parser`'s `parseExpression` (TypeScript and JSX plugins enabled).

**Key decisions and invariants.**

- **Pre-order, global node IDs.** A node receives its ID before its children, so the root has the lowest ID in its expression and every parent's ID is lower than its descendants'. The counter (`nextId`) is *not* reset between `generateNodes` calls. Layer 4 runs one generator over the `testy()` expression and then each `with()` expression in order, so IDs are unique across the whole call. In the walkthrough below, the validation expression uses 1–7, `with("name")` uses 8–9, and so on. Because of this, the runtime can merge all results into one `results` map and the formatters can address any node by ID.
- **Acyclic by construction.** Parents always have lower IDs than their children, so the node graph cannot contain a cycle. The runtime still guards against cycles during lazy evaluation.
- **`loc` is relative.** Each non-root node has `loc = [startOffset, length]` within its expression string. The root has no `loc`; its location is the expression's `[line, column]` in the TestyTarget. `absLoc` and `babelExpr` exist only at build time.
- **Child order** is defined per node type in `processChildren`. Examples: binary/logical expressions list left then right; member expressions list the object, plus the property if `computed`; calls list the callee then the arguments; conditionals list test, consequent, alternate; template literals list their `${}` expressions.
- **Method calls.** A second pass, `linkMethodCallReferences`, sets `meta.objectNodeId` on calls whose callee is a member expression. Layer 5 uses it to preserve `this`.
- **`ctx` is not special here.** Inside a context arrow, `ctx` is an ordinary `Identifier` node. Only its evaluator differs, and that is decided in Layer 5.
- **`code` is regenerated** by `nodeToString`, not sliced from the source. Literals are normalized and unsupported node types are shown as placeholders such as `[ArrayExpression]`.
- **Unsupported types are not rejected** at build time. They get nodes, and Layer 5 gives them an evaluator that throws `Unsupported expression: <code>` when it runs.

**Errors.** A string Babel cannot parse raises `ExpressionSyntaxError` (a `UserError`). Any other failure is wrapped in `NodeGenerationError`, an `InternalError` defined locally in `expr-generator.ts` with code `TRANSFORMATION_INTERNAL_ERROR`.

### Layer 4: TestyTarget building and validation

**Responsibility.** Layer 4 combines a `TestyAST` with its expression nodes into a `TestyTarget` and enforces the build-time usage rules.

**Entry points.**

| Function | File | Contract |
|----------|------|----------|
| `compileTestyAST(ast, suppressErrors = false)` | `layer4/target-builder.ts` | creates **one** `ExprNodeGenerator`, generates nodes for the validation and every `with()` expression, then calls `buildTestyTarget` |
| `buildTestyTarget(ast, testyNodes, withNodes[], suppressErrors)` | `layer4/target-builder.ts` | assembles the target, calling `validateInputs` before and `validateFinalStructure` after |
| `validateInputs`, `validateFinalStructure`, `findRootNode`, `extractTemplateVariables` | `layer4/target-validator.ts` | the rule set |
| `handleBuilderError`, `createPlaceholderExpression`, `TestyBuilderError` | `layer4/error-handling.ts` | error policy |

**Rules enforced.**

| Rule | Error |
|------|-------|
| a validation expression exists | `DslSyntaxError` `Missing validation expression` |
| each `#{var}` in `msg` is a valid identifier | `DslSyntaxError` with an aliasing hint (`Use .with("user_name", user.name) …`) |
| each `#{var}` names a `with()` | `ContextError` `Message template variable not found: <var>` |
| a context-arrow `with()` reads `ctx.<name>` only for *earlier* `with()`s | `ContextError` `with('<a>') references '<b>' which is defined later in the chain` |
| nodes exist, the with-count matches, nodes have `code` and `parent`, a root exists | `TransformationError` / `NodeEvaluationError` / `BadValidationExpressionError` (internal) |

The ordering rule is what makes `with()` evaluation a single forward pass at run time, with no cycles possible.

**Error policy.** With `suppressErrors = false`, which is what the plugin always passes, `TestyError`s are rethrown and anything else is wrapped (`TestyBuilderError` / `TransformationError`). With `suppressErrors = true`, the error is logged as a usage or internal error and a placeholder target whose expression is `true` is returned. That mode exists only for direct API callers. The plugin never produces an always-passing check.

### Layer 5: TestyScript code generation and plugin orchestration

**Responsibility.** Layer 5 serializes a `TestyTarget` into the Babel AST of a `__testy_validate({...})` call. Its plugin visitor wires Layers 2–5 together and rewrites the file.

**Entry points.**

| Function | File | Contract |
|----------|------|----------|
| `targetToScriptAST(target)` | `layer5/testy-script-generator.ts` | `TestyTarget` → `ObjectExpression` (the TestyScript literal) |
| `generateValidateCall(target, id \| null)` | same | wraps that object in `__testy_validate(...)` |
| default export (`declare(...)`) | `layer5/plugin.ts` | the Babel plugin; options `enabled`, `moduleFormat` (`esm` / `cjs` / `auto`), `includeImports` |

**Script generation.** `validation` is renamed to `testy`. Each node becomes a **`[parent, loc, evaluator]` tuple**, in which `loc` is `null` for roots and the evaluator is a generated arrow function `(ctx, res) => …`. The build-only fields `code`, `nodeType`, `meta`, `absLoc`, `babelExpr` and `isContextArrow` are dropped from nodes. An evaluator reads its children only through `res[childId]`:

| Node | Evaluator |
|------|-----------|
| identifier | `(ctx, res) => user` (a closure over the call site's lexical scope) |
| the `ctx` identifier in a context arrow | `(ctx, res) => ctx` (the **ctx node**) |
| member | `res[3].age`, or `res[a][res[b]]` if computed |
| binary / logical / unary | `res[2] >= res[5]`, `res[2] && res[6]`, `!res[2]` |
| conditional | `res[2] ? res[3] : res[4]` |
| call / method call | `res[2](res[3])` / `res[2].call(res[3], …)` (`this` preserved) |
| literals | the literal (RegExp and BigInt are rebuilt from `meta`; template literals from `meta.quasis`) |
| anything else | throws `Unsupported expression: <code>` |

Identifiers compile to closures, so no context object is needed to read local variables, and only `ctx` reads `with()` values. In the generated code the tuple order is `testy`, `with`, `msg?`, `throws?`, `enabled?`, followed by the `instance` property that the plugin appends. The exact wire format is specified in [testyscript-format.md](testyscript-format.md).

**Plugin orchestration** (`CallExpression` visitor):

```mermaid
flowchart TD
    A[CallExpression] --> B{isTestyCall?<br/>or looksLikeTestyCall<br/>when includeImports=false}
    B -- no --> Z[leave untouched]
    B -- yes --> C[babelToTestyAST]
    C --> D["compileTestyAST(ast, false)"]
    D --> E[generateValidateCall]
    E --> F{instance mode 'erased'<br/>in build env?}
    F -- yes --> G[remove statement,<br/>or replace chain with true]
    F -- no --> H[append instance: callee<br/>if bound in scope]
    H --> I[replace chain via getChainEndPath;<br/>transformedCount++]
    C & D & E -. any error .-> X["throw path.buildCodeFrameError('[testy] …')"]
```

Design decisions:

- **Exact call matching.** The plugin transforms only calls that Layer 2 resolves through bindings. With `includeImports: false` (tests and `vm` environments), the permissive `looksLikeTestyCall` is used instead: callee `testy` / `assert` or `obj.testy`, with exactly one argument, so Node's `assert(value, message)` is never mistaken for a Testy call.
- **Build errors via `buildCodeFrameError`.** Every error from Layers 2–5 is rethrown as `[testy] <message>` with a code frame at the call, so a malformed check can never ship silently.
- **Build-time erasure.** The plugin resolves the configured instance name (`getInstanceName`): the imported name for `import { testy as check }`, the `name` of a `createTesty({ name })` variable (`default` if none is given), otherwise the call-site name. If `getInstanceConfig(name).mode === 'erased'` in the build environment (for example `testy` under `TESTY_ENV=production`), the chain is removed. A whole statement is deleted; a chain inside a larger expression becomes `true`. Erasure runs *after* Layers 2–5, so an erased call must still be valid.
- **Instance reference.** If the callee is bound in scope, `instance: <callee>` is appended to the TestyScript. Through it the runtime reads the instance's live `config` (name, enabled, formatter, reporter).
- **Chain replacement.** `getChainEndPath` finds the outermost DSL call. A chain that is a statement of its own replaces that statement; otherwise only the chain is replaced, so `const ok = testy(x).msg("m") && y` keeps `&& y`.
- **Deferred runtime import.** `Program.enter` resets the binding cache (`initConfig`) and *prepares* `import { __testy_validate } from "@grokwich/testy-runtime"`. With `moduleFormat: 'auto'` it uses a `require` when the file already uses only `require`. `Program.exit` inserts the import only if `transformedCount > 0`. Erased calls do not count.

The CLI (`packages/cli/src/transform.ts`) runs the same plugin through `@babel/core`'s `transformSync`.

### Layer 6: runtime validation and formatting

**Responsibility.** Layer 6 evaluates a TestyScript, decides between pass, skip, report and throw, and renders failures. The details are in [runtime.md](runtime.md); this section summarizes the contract.

**Entry points** (`packages/runtime/src/layer6/`):

| Export | File |
|--------|------|
| `__testy_validate(script, context = {})` | `validation.ts` |
| `DefaultFormatter`, `GraphFormatter` (objects implementing `Formatter`) | `default-formatter.ts`, `graph-formatter.ts` (+ `format-utils.ts`, `stack-trace-utils.ts`) |
| `FailFastReporter`, `LogOnlyReporter`, `getDefaultReporter()` | `reporters.ts` |

**Algorithm.**

1. Resolve the mode: `getInstanceConfig(instance.config.name).mode` if the script carries an instance, else `getRuntimeConfig().mode`. Skip and return `true` if `enabled === false`, the mode is `disabled` or `erased`, or the instance is not enabled.
2. Evaluate the `with()` expressions in order into the context. A `ctx => …` value sees the earlier ones.
3. Evaluate the `testy` nodes **lazily from the root**. `res` is a `Proxy`: reading `res[id]` evaluates node `id` on first access and memoizes the result. Operands that JavaScript would skip are never evaluated and are absent from `results`. A node that is re-entered while still in progress raises `BadValidationExpressionError`.
4. A falsy root creates `ValidationError(message, failedTarget, context, results)`, where the message is the interpolated `msg` (or `Test validation failed`).
5. Failure handling: the reporter is the instance `reporter`, else `LogOnlyReporter` in `report-fast`. With a reporter, the error is formatted (instance `formatter`, else `GraphFormatter` if `format.formatter === 'graph'`, else `DefaultFormatter`), passed to `reporter.report(text, error)`, and the call returns `false`. Without a reporter (`fail-fast`, the default), the same formatter's report is inserted into the error's `stack` and the error is thrown.

Evaluation errors are wrapped: `NodeEvaluationError` for a node, `ContextEvaluationError` for a `with()`, and `UnexpectedError` for anything else that is not a `TestyError`. Rendered output is described in [failure-output.md](failure-output.md).

## End-to-end walkthrough

All artifacts below were produced by running the built packages: the dist modules of Layers 2–4 directly, `transformSync` with the plugin, and the runtime with `overrideTestyConfig({ format: { colors: false } })`. `absLoc` and `babelExpr` are omitted from the node listings.

### Source (`admit.js`)

```js
import { testy } from '@grokwich/testy';

export function admit(user, minAge) {
  testy(user.age >= minAge && user.verified)
    .msg("#{name} is #{gap} year(s) short of #{min}")
    .with("name", user.name)
    .with("min", minAge)
    .with("gap", ctx => ctx.min - user.age);
  return true;
}
```

### Layer 2: TestyAST

`isTestyCall` matches because `testy` is a conventional instance imported from `@grokwich/testy`. `babelToTestyAST` returns:

```js
{
  validation: { expression: "user.age >= minAge && user.verified", loc: [4, 8], isContextArrow: false },
  with: [
    { name: "name", expression: "user.name",          loc: [6, 18], isContextArrow: false },
    { name: "min",  expression: "minAge",             loc: [7, 17], isContextArrow: false },
    { name: "gap",  expression: "ctx.min - user.age", loc: [8, 17], isContextArrow: true }
  ],
  msg: { template: "#{name} is #{gap} year(s) short of #{min}", loc: [5, 9] }
}
```

The `ctx =>` part is gone: only the body is kept, flagged `isContextArrow`.

### Layer 3: ExprNodes (one shared generator)

| ID | parent | loc | nodeType | code | meta |
|----|--------|-----|----------|------|------|
| 1 | null | — | LogicalExpression | `user.age >= minAge && user.verified` | `operator: "&&"` |
| 2 | 1 | [0, 18] | BinaryExpression | `user.age >= minAge` | `operator: ">="` |
| 3 | 2 | [0, 8] | MemberExpression | `user.age` | `property: "age"` |
| 4 | 3 | [0, 4] | Identifier | `user` | |
| 5 | 2 | [12, 6] | Identifier | `minAge` | |
| 6 | 1 | [22, 13] | MemberExpression | `user.verified` | `property: "verified"` |
| 7 | 6 | [22, 4] | Identifier | `user` | |
| 8 | null | — | MemberExpression | `user.name` (with `name`) | `property: "name"` |
| 9 | 8 | [0, 4] | Identifier | `user` | |
| 10 | null | — | Identifier | `minAge` (with `min`) | |
| 11 | null | — | BinaryExpression | `ctx.min - user.age` (with `gap`) | `operator: "-"` |
| 12 | 11 | [0, 7] | MemberExpression | `ctx.min` | `property: "min"` |
| 13 | 12 | [0, 3] | Identifier | `ctx` | |
| 14 | 11 | [10, 8] | MemberExpression | `user.age` | `property: "age"` |
| 15 | 14 | [10, 4] | Identifier | `user` | |

The IDs are pre-order and continue across the `with()` expressions (root IDs 1, 8, 10, 11). Member nodes also carry `computed: false`.

### Layer 4: TestyTarget

`compileTestyAST(ast, false)` produces the AST's shape with `expression` renamed to `code` and the nodes attached. All four rules pass: `name`, `gap` and `min` are valid identifiers and name `with()`s, and `gap` reads only `ctx.min`, which is defined earlier.

```js
{
  validation: { code: "user.age >= minAge && user.verified", loc: [4, 8], nodes: { 1: {…}, …, 7: {…} }, isContextArrow: false },
  with: [
    { name: "name", code: "user.name",          loc: [6, 18], nodes: { 8: {…}, 9: {…} },            isContextArrow: false },
    { name: "min",  code: "minAge",             loc: [7, 17], nodes: { 10: {…} },                   isContextArrow: false },
    { name: "gap",  code: "ctx.min - user.age", loc: [8, 17], nodes: { 11: {…}, …, 15: {…} },       isContextArrow: true }
  ],
  msg: { template: "#{name} is #{gap} year(s) short of #{min}", loc: [5, 9] }
}
```

### Layer 5: generated code

```js
import { __testy_validate } from "@grokwich/testy-runtime";
import { testy } from '@grokwich/testy';
export function admit(user, minAge) {
  __testy_validate({
    testy: {
      code: "user.age >= minAge && user.verified",
      loc: [4, 8],
      nodes: {
        1: [null, null, (ctx, res) => res[2] && res[6]],
        2: [1, [0, 18], (ctx, res) => res[3] >= res[5]],
        3: [2, [0, 8], (ctx, res) => res[4].age],
        4: [3, [0, 4], (ctx, res) => user],
        5: [2, [12, 6], (ctx, res) => minAge],
        6: [1, [22, 13], (ctx, res) => res[7].verified],
        7: [6, [22, 4], (ctx, res) => user]
      }
    },
    with: [{
      name: "name", code: "user.name", loc: [6, 18],
      nodes: {
        8: [null, null, (ctx, res) => res[9].name],
        9: [8, [0, 4], (ctx, res) => user]
      }
    }, {
      name: "min", code: "minAge", loc: [7, 17],
      nodes: { 10: [null, null, (ctx, res) => minAge] }
    }, {
      name: "gap", code: "ctx.min - user.age", loc: [8, 17],
      nodes: {
        11: [null, null, (ctx, res) => res[12] - res[14]],
        12: [11, [0, 7], (ctx, res) => res[13].min],
        13: [12, [0, 3], (ctx, res) => ctx],
        14: [11, [10, 8], (ctx, res) => res[15].age],
        15: [14, [10, 4], (ctx, res) => user]
      }
    }],
    msg: { template: "#{name} is #{gap} year(s) short of #{min}", loc: [5, 9] },
    instance: testy
  });
  return true;
}
```

The `with` entries are compacted here; Babel prints one property per line. Note three things in this output:

- the runtime import was added because a call was transformed
- `instance: testy` appears because `testy` is bound in scope
- node 13 is the ctx node

Built with `TESTY_ENV=production` instead, the same file compiles to just `import { testy } from '@grokwich/testy'; export function admit(user, minAge) { return true; }`. The default config erases `testy` in production, and no runtime import is added.

### Layer 6: runtime results

`admit({ name: "Ann", age: 30, verified: true }, 18)` returns `true`. `admit({ name: "Bob", age: 16, verified: true }, 18)` throws a `ValidationError` (code `VALIDATION_ERROR`) because the mode is `fail-fast`:

```js
message: "Bob is 2 year(s) short of 18"
context: { name: "Bob", min: 18, gap: 2 }
results: {
  1: false, 2: false, 3: 16, 4: { name: "Bob", age: 16, verified: true }, 5: 18,
  8: "Bob", 9: { … }, 10: 18,
  11: 2, 12: 18, 13: { name: "Bob", min: 18, gap: 2 }, 14: 16, 15: { … }
}
```

Nodes 6 and 7 (`user.verified`) are absent because `&&` short-circuited on a false left operand. Node 13 holds the context as it stood when `gap` was evaluated. It is displayed after `gap` was added, because the context object is shared.

### Formatter output

`DefaultFormatter.format(error)` produces the following. The `at` line is the call site in the compiled file; the path is shortened here.

```text
FAILED: Bob is 2 year(s) short of 18
at file:///…/admit.out.mjs:5:3

testy(user.age >= minAge && user.verified):
1. user.age >= minAge && user.verified → false ✗
2. user.age >= minAge → false ✗
3. user.age → 16
4. user → {name: "Bob", age: 16, verified: true}
5. minAge → 18
6. user.verified → (not evaluated)

with("name", user.name):
1. user.name → "Bob"
2. user → {name: "Bob", age: 16, verified: true}

with("min", minAge):
1. minAge → 18

with("gap", ctx.min - user.age):
1. ctx.min - user.age → 2
2. ctx.min → 18
3. user.age → 16
4. user → {name: "Bob", age: 16, verified: true}
```

`GraphFormatter.format(error)` produces this, used when `format.formatter` is `'graph'`, for example in the `local` environment:

```text
FAILED: Bob is 2 year(s) short of 18
at file:///…/admit.out.mjs:5:3

testy(user.age >= minAge && user.verified)  ❌
    └─ user.age >= minAge = false ❌
           └─ user.age = 16
                  └─ user = {name: "Bob", age: 16, verified: true}
           └─ minAge = 18
    └─ user.verified (not evaluated)


with("name", user.name):
 └─ name = "Bob"

with("min", minAge):
 └─ min = 18

with("gap", ctx.min - user.age):
 └─ gap = 2
```

The header uses the calling instance's name (`testy(...)`, or `assert(...)` for `assert`). The step numbers are display order, not node IDs, and the ctx node is not listed. See [failure-output.md](failure-output.md) for the full rendering rules.

## Package map and dependency graph

| Package | Path | Role | Layers |
|---------|------|------|--------|
| `@grokwich/testy` | `packages/testy` | public entry point: re-exports core, shared and runtime, plus the `assert` / `testy` instances | — |
| `@grokwich/testy-core` | `packages/core` | types, errors, constants, `createTesty` | 1 |
| `@grokwich/testy-babel-plugin` | `packages/babel-plugin` | build-time pipeline; peer dependency `@babel/core` | 2–5 |
| `@grokwich/testy-runtime` | `packages/runtime` | `__testy_validate`, formatters, reporters | 6 |
| `@grokwich/testy-shared` | `packages/shared` | logger, unified config, `colors`; no Testy dependencies | all |
| `@grokwich/testy-cli` | `packages/cli` | `testy-cli transform`, `config init`, `info` (`watch` is a placeholder) | wraps 2–5 |
| `@grokwich/testy-test-utils` (private) | `packages/test-utils` | Babel parse helpers, logger spies, ANSI helpers | tests |
| `@grokwich/testy-test-integration` (private) | `packages/test-integration` | cross-package and end-to-end tests | tests |
| `@grokwich/testy-example-checkout` (private) | `examples/checkout` | runnable demo: a checkout flow compiled by the CLI (`pnpm demo`) | — |

Dependencies between workspace packages, matching `packages/*/package.json` and `deps.dot`. Dashed edges are devDependencies.

```mermaid
graph TD
    testy["testy"] --> core
    testy --> runtime
    testy --> shared
    cli --> babel-plugin
    cli --> shared
    babel-plugin --> core
    babel-plugin --> shared
    babel-plugin -.-> runtime
    babel-plugin -.-> test-utils
    runtime --> core
    runtime --> shared
    core --> shared
    test-utils --> shared
    test-integration -.-> babel-plugin
    test-integration -.-> core
    test-integration -.-> runtime
    test-integration -.-> shared
    test-integration -.-> test-utils
```

Two facts shape this graph. First, the build-time pipeline (babel-plugin) and the run-time code (runtime) never depend on each other at run time; they share only core types and the shared config. Second, application bundles import only `@grokwich/testy` and, through generated imports, `@grokwich/testy-runtime`. The example app (not in `deps.dot`) depends on `testy`, `runtime` and `shared`, with `cli` as a devDependency.

## Configuration in the architecture

`@grokwich/testy-shared` (`config.ts`, `default-config.ts`) holds a single `UnifiedTestyConfig` with these parts:

- `runtime`: `mode` and `format.colors` / `format.formatter`
- `babel`: the call-matching patterns
- `environments`: runtime settings and per-instance `mode` / `enabled`, keyed by environment name

`getResolvedConfig()` merges the defaults, then the environment entry selected by `TESTY_ENV` or `setTestyEnvironment()`, then runtime overrides (`overrideTestyConfig()` / `initTesty()`). Readers are `getRuntimeConfig()`, `getBabelConfig()` and `getInstanceConfig(name)`.

The plugin reads the config at **build** time for matching and erasure. The runtime reads it at **run** time for mode and formatter, and because it reads live, environment changes apply without rebuilding (except erasure). User-facing details are in [configuration.md](configuration.md).

## Error model

All error classes live in `packages/core/src/layer1/errors.ts`, except the two classes local to the plugin. Constructors take `(message, { cause?, details? })`, and each class fixes its `code` from `ErrorCodes`.

```mermaid
classDiagram
    Error <|-- TestyError
    TestyError <|-- ValidationError
    TestyError <|-- UserError
    TestyError <|-- InternalError
    UserError <|-- DslSyntaxError
    UserError <|-- ExpressionSyntaxError
    UserError <|-- ContextError
    InternalError <|-- UnexpectedError
    InternalError <|-- NodeEvaluationError
    InternalError <|-- TransformationError
    InternalError <|-- ContextEvaluationError
    InternalError <|-- BadValidationExpressionError
    InternalError <|-- NodeGenerationError
    TransformationError <|-- TestyBuilderError
```

| Class | Kind | Raised where |
|-------|------|--------------|
| `ValidationError` | a failed invariant, not a bug | Layer 6, when the root is falsy. Carries `failedTarget`, `context` and `results`. Its constructor is `(message, failedTarget, context, results, options)` |
| `DslSyntaxError` | user | Layer 2 (`Invalid Testy call: …`); Layer 4 (missing expression, template variable not an identifier) |
| `ExpressionSyntaxError` | user | Layer 3, when the expression string does not parse |
| `ContextError` | user | Layer 4 (template variable without `with()`, forward `with()` reference) |
| `NodeGenerationError` | internal | Layer 3, wrapping any other generator failure (code `TRANSFORMATION_INTERNAL_ERROR`) |
| `TransformationError` | internal | Layer 4 (missing nodes, with-count mismatch, `Failed to compile TestyAST`) |
| `TestyBuilderError` | internal | Layer 4 `handleBuilderError`, wrapping non-Testy errors |
| `NodeEvaluationError` | internal | Layer 4 (invalid node structure); Layer 6 (an evaluator threw) |
| `BadValidationExpressionError` | internal | Layer 4 (no root node); Layer 6 (no root, or a cyclic reference) |
| `ContextEvaluationError` | internal | Layer 6, when a `with()` expression threw |
| `UnexpectedError` | internal | Layer 6 (and Layer 4 in suppress mode), wrapping non-Testy errors |

How each kind propagates:

- **Build time.** Every `UserError` and `InternalError` reaching the plugin becomes `path.buildCodeFrameError('[testy] <message>')`, so the build fails at the call:

  ```text
  bad.js: [testy] Message template variable not found: a
    1 | import { testy } from '@grokwich/testy';
  > 2 | testy(a > 1).msg("a is #{a}");
      | ^^^^^^^^^^^^
  ```

  JavaScript syntax errors in the file are reported by Babel's parser before the plugin runs.
- **Run time.** A `ValidationError` is thrown (`fail-fast`) or reported (`report-fast` or an instance reporter). `InternalError`s propagate. An exception thrown by user code inside an expression surfaces as `NodeEvaluationError` / `ContextEvaluationError`, with the original error as `cause`. A `UserError` reaching `__testy_validate` is logged with guidance and the check passes. No current runtime path raises one.

## Extension points

### Adding an expression type

Today, for example, `ArrayExpression`, `ObjectExpression` and `AwaitExpression` get nodes but a throwing evaluator. To support a new type:

1. **Layer 3** (`expr-generator.ts`):
   - In `processChildren`, add the children in the order the evaluator will reference them. Pre-order is preserved automatically.
   - In `extractNodeMetadata`, add any data the evaluator needs that is not a child, such as an operator or a property name. The `ExprNode.meta` type in `core/src/layer1/types.ts` already declares fields such as `elements`, `properties` and `expressions`.
   - In `nodeToString`, add a readable `code` for the node.
2. **Layer 5** (`testy-script-generator.ts`): in `generateEvaluatorFunction`, add a branch that builds the arrow body from `_childIds` and `meta`. Read children only through `res[id]` to keep laziness. Evaluate only what JavaScript would evaluate.
3. **Layer 6**: usually no change. If the formatters need special display, adjust `format-utils.ts`.
4. **Tests**: `layer3/expr-generator.test.ts`, `layer5/testy-script-generator.test.ts`, and an end-to-end case in `packages/test-integration` (for short-circuit semantics, `short-circuit.test.ts`).

### Adding a DSL method

Extend `isDslMethod` and `processChainMethod` in `layer2/babel-to-testy-ast.ts`, add the field to `TestyAST` / `TestyTarget` / `TestyScript` in `core/src/layer1/types.ts`, copy it in `buildTestyTarget`, add any rules to `target-validator.ts`, emit it in `targetToScriptAST`, and handle it in `__testy_validate`. Update [testyscript-format.md](testyscript-format.md) for the new field.

### Adding a formatter

A formatter is any object with `format(error: ValidationError): string`. It reads `error.message`, `error.failedTarget` (the TestyScript, including tuple `loc`s for highlighting), `error.context` and `error.results`. A missing key in `results` means the node was not evaluated. There are two integration levels:

- **User-supplied.** Pass it as `createTesty({ formatter })`. It is used whenever a failure is reported. No Testy changes are needed.
- **Built-in, selectable by config.** Add the module to `runtime/src/layer6/`, export it from `runtime/src/index.ts`, widen `format.formatter` in `TestyRuntimeConfig` (`shared/src/config.ts`), and extend the selection in `reportFailure` (`validation.ts`). Use the `colors` helper from shared so that `format.colors` is honored.

### Adding a reporter

A reporter is any object with `report(formattedMessage, error): void`. It decides whether execution continues: return to continue, throw to stop. Users pass it as `createTesty({ reporter })`. When an instance has a reporter, `__testy_validate` returns `false` after calling it. Built-in reporters live in `runtime/src/layer6/reporters.ts`. Making a reporter selectable by mode means touching `reportFailure` and the `mode` union in `shared/src/config.ts`.

### Call-matching patterns

The `babel.clientFactories` and `babel.directImports` patterns in `shared/src/default-config.ts` control which imports Layer 2 recognizes. They are currently fixed at their defaults (see limitations).

## Known limitations and planned work

| Area | Status |
|------|--------|
| `throws()` | parsed and emitted into the TestyScript, but not checked by `__testy_validate` |
| unsupported node types | array/object literals, `await`, tagged templates and others compile to an evaluator that throws `Unsupported expression: …` at run time, instead of a build-time `ExpressionSyntaxError` |
| member-call instances | `obj.testy(...)` is not transformed (logged at info level); assign the instance to a variable |
| duplicate `with()` names | accepted; the later value wins |
| project config file | `getResolvedConfig()` uses defaults + environment + runtime overrides only; loading a config file is not implemented, so the `babel` patterns cannot be changed by users |
| logger redirection | no global logger factory; each module logs through its own console logger (level from `TESTY_LOG_LEVEL`, default `warn`) |
| CLI `watch` | placeholder |
| internal Layer 2 failures | reported as `DslSyntaxError` like user mistakes |
| async validation | not supported; evaluators are synchronous |

## Glossary

| Term | Meaning |
|------|---------|
| **Call chain** | `testy(expr)` plus its directly chained `.msg()`, `.with()` and `.throws()` calls |
| **Instance** | a callable created by `createTesty()` (for example `assert`, `testy`), with a name and live `config` |
| **Mode** | per-instance behavior: `fail-fast`, `report-fast`, `disabled` or `erased` |
| **Context arrow** | `ctx => <expr>` passed to `testy()` or `with()`; its body reads `with()` values through `ctx` |
| **Context** | the map from `with()` name to evaluated value, passed to evaluators as `ctx` |
| **ctx node** | the `Identifier` node for `ctx` in a context arrow; its evaluator returns the context |
| **TestyAST** | Layer 2 output: expression source texts, locations and `msg` / `with` / `throws` |
| **ExprNode / ExprNodes** | Layer 3 output: one sub-expression with `code`, `parent`, `loc`, `nodeType` and `meta`, keyed by ID |
| **Node ID** | pre-order integer, unique across all expressions of one call |
| **TestyTarget** | Layer 4 output: the complete build-time representation (AST plus nodes), already validated |
| **TestyScript** | the object passed to `__testy_validate`: compact, with nodes as `[parent, loc, evaluator]` tuples |
| **Evaluator** | the generated `(ctx, res) => …` arrow of a node; reads children via `res[id]` |
| **`res`** | the lazy results `Proxy`; reading `res[id]` evaluates and memoizes node `id` |
| **Erasure** | build-time removal of calls whose instance mode is `erased` in the build environment |
| **Formatter** | turns a `ValidationError` into text (`DefaultFormatter`, `GraphFormatter`) |
| **Reporter** | receives formatted failures and decides whether to throw (`FailFastReporter`, `LogOnlyReporter`) |
