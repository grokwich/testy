# Runtime

This document describes what happens when a compiled Testy check runs: how `__testy_validate` decides whether to run the check, how it evaluates the expression, and what it does when the check fails. The code lives in `@grokwich/testy-runtime` (`packages/runtime/src/layer6/`); the error classes live in `@grokwich/testy-core` (`packages/core/src/layer1/errors.ts`).

Related documents:

- [TestyScript format](./testyscript-format.md): the object the Babel plugin passes to `__testy_validate`
- [Failure output](./failure-output.md): what the formatters print
- [Configuration](./configuration.md): modes, environments and `format` settings
- [Architecture](./architecture.md): where the runtime sits among the packages

## Overview

The Babel plugin replaces every recognized chain such as

```js
testy(order.items.length > 0)
  .msg("Order #{orderId} has no items")
  .with("orderId", order.id);
```

with a single call:

```js
__testy_validate({ testy: {...}, with: [...], msg: {...}, instance: testy });
```

At runtime, `__testy_validate` goes through these steps:

1. Check that the script is well-formed.
2. Resolve the mode of the calling instance and skip the check if it is disabled.
3. Evaluate the `with()` expressions, in chain order, to build the context.
4. Evaluate the main expression lazily, starting at its root node.
5. If the result is falsy, build a `ValidationError` and either throw it or hand it to a reporter.

## Entry point

```ts
function __testy_validate(
  testyScript: TestyScript | undefined,
  context: Record<string, any> = {}
): boolean
```

| Parameter | Meaning |
|-----------|---------|
| `testyScript` | The compiled check (see [TestyScript format](./testyscript-format.md)). |
| `context` | Optional starting context. Generated code never passes it, so the context holds only the `with()` values. Identifiers in the expression are closures over the surrounding scope and are not looked up in the context. |

Return values and outcomes:

| Situation | Outcome |
|-----------|---------|
| Check passes (truthy result) | returns `true` |
| Check skipped (disabled, see below) | returns `true` |
| Check fails, mode `fail-fast`, no instance reporter | throws the `ValidationError` (nothing is printed) |
| Check fails, a reporter applies | formats the error, calls `reporter.report(formatted, error)`, returns `false`, unless the reporter throws |
| A `UserError` occurs during evaluation | logs it with guidance, returns `true` |
| Evaluation throws (internal or unexpected error) | throws (see [Errors raised at runtime](#errors-raised-at-runtime)) |

A missing script, or one without `testy.nodes`, is a transformation bug. It throws a plain `Error`:

```
Testy validation called with invalid target. This is likely a bug in the Babel transformation. Please report this issue with a reproducible example.
```

## Instance and mode resolution

The plugin adds `instance: <callee>` to the script when the callee (`testy`, `assert`, a `createTesty()` variable) is bound in scope. The runtime reads that instance's `config` (`name`, `enabled`, `formatter`, `reporter`) when the check runs, not when the file is compiled, so the current environment and any overrides always apply.

The mode comes from:

- `getInstanceConfig(instance.config.name).mode` when the script has an instance. If the current environment (`TESTY_ENV` or `setTestyEnvironment()`) has an entry for that instance name, its `mode` wins. Otherwise the runtime `mode` applies.
- `getRuntimeConfig().mode` when the script has no instance (default `'fail-fast'`).

The check is skipped, and `__testy_validate` returns `true` without evaluating anything, if any of these holds:

| Condition | Typical source |
|-----------|----------------|
| `testyScript.enabled === false` | the schema allows it, but the current plugin never emits it |
| mode is `'disabled'` | configuration, e.g. `overrideTestyConfig({ mode: 'disabled' })` |
| mode is `'erased'` | configuration; calls of an instance that is `'erased'` at build time are removed by the plugin and never reach the runtime |
| `instance.config.enabled` is falsy | `createTesty({ enabled: false })`, or the instance's live `enabled` getter |

`enabled` is a getter on every instance. For `createTesty(config)` it returns `config.enabled ?? getInstanceConfig(name).enabled ?? true`, and `config.enabled` may itself be a getter. The built-in `assert` and `testy` instances derive it from their configured mode. The mode check runs first, so `enabled: true` cannot switch a check back on when the mode is `'disabled'` or `'erased'`.

Real run:

```js
overrideTestyConfig({ mode: 'disabled' });
const cart = { total: -5 };
export const result = testy(cart.total >= 0);   // result === true, nothing evaluated
```

## Building the context from `with()`

Each `with()` entry is evaluated in chain order with the same lazy evaluator as the main expression. Its result is stored as `context[name]`. Later entries and context arrows (`ctx => ...`) can therefore read earlier values:

```js
testy(ctx => ctx.subtotal >= minimum)
  .with("first", cart.items[0].price)
  .with("subtotal", ctx => ctx.first * 1);
```

In this run, `with("subtotal", ...)` reads `ctx.first` (5), and the main expression reads `ctx.subtotal` (5) and the closure variable `minimum` (10).

- The context starts as a shallow copy of the `context` argument (normally `{}`).
- The node results of every `with()` expression are collected and merged into `ValidationError.results`, together with the main expression's results. Node IDs are unique across the whole chain, so nothing collides.
- Only an identifier named `ctx` is the context parameter. Any other identifier inside a context arrow (such as `minimum` above) is a closure reference.
- The main expression is evaluated with the final context, after all `with()` entries.

## Lazy evaluation

Only the root node is evaluated directly. Each evaluator reads its child values through `res[id]`. `res` is a `Proxy` over the results map, and reading a numeric key evaluates that node on first access:

```ts
const lazyResults = new Proxy(results, {
  get(target, key) {
    if (typeof key === 'string' && /^\d+$/.test(key)) {
      return evaluateNode(Number(key));
    }
    return Reflect.get(target, key);
  }
});
```

`evaluateNode(id)`:

| Step | Behavior |
|------|----------|
| Memoization | If `id` is already in `results`, return the stored value. Each node is evaluated at most once per run. |
| Unknown ID | If `id` is not in the node table, return `undefined`. |
| Cycle detection | If `id` is already being evaluated, throw `BadValidationExpressionError("Cyclic reference while evaluating node <id>")` with `details.nodeId`. |
| Evaluate | Call `nodes[id][2](context, res)` and store the value in `results[id]`. A non-function evaluator throws `Node <id> has invalid eval function`, which is wrapped like any other error. |
| Wrap errors | A non-Testy exception becomes `NodeEvaluationError("Failed to evaluate node <id>")`. A `TestyError` from a nested node passes through unchanged, so only the innermost failing node is reported. |

The root is the first node whose parent is `null`. If there is none, the first node is used. An empty node table throws `BadValidationExpressionError("No root node found in expression")` with `details.nodes`.

### Short-circuit

The generated evaluators use JavaScript's own operators on `res[...]`, for example `(ctx, res) => res[2] && res[3]` or `(ctx, res) => res[2] ? res[3] : res[4]`. `&&`, `||`, `??` and `?:` therefore short-circuit exactly as in plain JavaScript. A guard is safe:

```js
const user = null;
testy(user && user.isActive);
// ValidationError, results = { 1: null, 2: null }; user.isActive is never read
```

### What ends up in `results`

`results` (and `ValidationError.results`) maps node ID to value for every node that was evaluated, and only those. Operands skipped by short-circuiting, and everything below them, are absent. The formatters rely on this to print `(not evaluated)`; see [Failure output](./failure-output.md). Values are stored as they are, not copied, so an object that changes after the check (such as the context object itself) shows its later state.

## Message interpolation

The `ValidationError` message is built from the `msg()` template:

- Without `msg()`, the message is `Test validation failed`.
- Every `#{name}` is replaced by `context[name]`: strings as they are, everything else through `String(value)`.
- A placeholder with no matching context key stays as written (`#{name}`). The plugin rejects such templates at build time (`ContextError: Message template variable not found: <name>`), so this only happens with hand-written scripts.

```js
const order = { id: "A-1042", items: [] };
testy(order.items.length > 0)
  .msg("Order #{orderId} has no items")
  .with("orderId", order.id);
// error.message === "Order A-1042 has no items"
```

`String(value)` can throw, for example on an object without a prototype (`Object.create(null)`). That error is not a `TestyError`, so it surfaces as an `UnexpectedError` (see below).

## Failure handling

When the root result is falsy, `__testy_validate` creates

```ts
new ValidationError(message, testyScript, withContext, { ...withResults, ...mainResults })
```

and passes it to `reportFailure`:

```ts
const reporter = instance?.config?.reporter ?? (mode === 'report-fast' ? LogOnlyReporter : undefined);
if (!reporter) throw error;                                   // fail-fast
const formatter = instance?.config?.formatter ??
  (getRuntimeConfig().format?.formatter === 'graph' ? GraphFormatter : DefaultFormatter);
reporter.report(formatter.format(error), error);
return false;
```

| Instance `reporter` | Mode | Result |
|---------------------|------|--------|
| set | any enabled mode | formatted, passed to the instance reporter, returns `false` (unless the reporter throws) |
| not set | `report-fast` | formatted, printed to stderr by `LogOnlyReporter`, returns `false` |
| not set | `fail-fast` (default) | the `ValidationError` is thrown, with the formatted report in its `stack` |

Formatter selection, used only when a reporter applies:

1. the instance `formatter` (`createTesty({ formatter })`)
2. `GraphFormatter` if the runtime setting `format.formatter` is `'graph'` (the built-in `local` environment sets it)
3. `DefaultFormatter` otherwise

In `fail-fast` mode nothing is printed by Testy. The thrown `ValidationError` carries the formatted report in its `stack`, so Node's uncaught-error output and test runners show it. A caller that catches the error can also format it with `DefaultFormatter.format(err)` or `GraphFormatter.format(err)`.

Real run in `report-fast` mode:

```js
overrideTestyConfig({ mode: 'report-fast' });
const cart = { total: -5 };
export const result = testy(cart.total >= 0).msg("Cart total is negative");
console.log("after check, result =", result);
```

stderr, then stdout:

```
FAILED: Cart total is negative
at file:///app/src/cart.js:9:23

testy(cart.total >= 0):
1. cart.total >= 0 → false ✗
2. cart.total → -5
3. cart → {total: -5}
after check, result = false
```

## Reporters

```ts
interface Reporter {
  report(formattedMessage: string, error: ValidationError): void;
}
```

`@grokwich/testy-runtime` exports three helpers (`layer6/reporters.ts`):

| Export | Behavior |
|--------|----------|
| `FailFastReporter` | `console.error(formatted)`, then `throw error` |
| `LogOnlyReporter` | `console.error(formatted)`, execution continues; used automatically in mode `report-fast` |
| `getDefaultReporter()` | `LogOnlyReporter` when `NODE_ENV` is `production` or `prod`, otherwise `FailFastReporter`. It is not called by `__testy_validate`; pass its result to `createTesty({ reporter })` yourself if you want this behavior. |

`FailFastReporter` is the way to get a printed report and still stop execution:

```js
const strict = createTesty({ name: 'strict', reporter: FailFastReporter });
strict(cart.total >= 0);   // prints the DefaultFormatter report to stderr, then throws
```

A custom reporter is any object with `report()`. Returning normally lets execution continue (`__testy_validate` returns `false`). Throwing stops it. Real run:

```js
const failures = [];
const checkout = createTesty({
  name: 'checkout',
  formatter: GraphFormatter,
  reporter: { report(formatted, error) { failures.push({ formatted, message: error.message }); } }
});
const order = { id: "A-7", total: 0 };
export const result = checkout(order.total > 0).msg("Order #{id} is empty").with("id", order.id);
// result === false, failures.length === 1, failures[0].formatted:
```

```
FAILED: Order A-7 is empty
at file:///app/src/checkout.js:20:23

checkout(order.total > 0)  ❌
    └─ order.total = 0
           └─ order = {id: "A-7", total: 0}

with("id", order.id):
 └─ id = "A-7"
```

The report header uses the instance name (`checkout(...)`); see [Failure output](./failure-output.md).

## Errors raised at runtime

All Testy errors extend `TestyError` (`code: ErrorCode`, `details?: Record<string, any>`, standard `cause`). `UserError` and `InternalError` are abstract groups. The type guards `isTestyError()`, `isUserError()` and `isInternalError()` are exported from `@grokwich/testy-core`.

| Error | `code` | Raised when | Handling in `__testy_validate` |
|-------|--------|-------------|--------------------------------|
| `ValidationError` | `VALIDATION_ERROR` | the check fails | thrown (fail-fast) or reported |
| `NodeEvaluationError` | `NODE_EVALUATION_INTERNAL_ERROR` | an evaluator throws (including errors from user code, e.g. reading a property of `undefined`) | re-thrown |
| `BadValidationExpressionError` | `BAD_VALIDATION_EXPRESSION_INTERNAL_ERROR` | no root node, or a cyclic node reference | re-thrown |
| `ContextEvaluationError` | `CONTEXT_EVALUATION_INTERNAL_ERROR` | a `with()` expression throws a non-Testy error | re-thrown |
| `UnexpectedError` | `UNEXPECTED_INTERNAL_ERROR` | any other non-Testy error inside the evaluation block | logged, then thrown |
| `UserError` subclasses | `DSL_SYNTAX_USER_ERROR`, `EXPRESSION_SYNTAX_USER_ERROR`, `CONTEXT_USER_ERROR` | normally build time only | logged with guidance, returns `true` |

### ValidationError

| Field | Content |
|-------|---------|
| `message` | the interpolated `msg()` template, or `Test validation failed` |
| `name` | `'ValidationError'` |
| `code` | `'VALIDATION_ERROR'` |
| `failedTarget` | the `TestyScript` that failed, including `testy.loc` (`[line, column]`) and `instance` |
| `context` | shallow copy of the context: the `with()` values by name |
| `results` | shallow copy of node ID to value, for every evaluated node of the main expression and all `with()` expressions |
| `details` | `{ context, results }` (plus any `options.details`) |
| `stack` | captured inside `__testy_validate`; the formatters take the call location from it |

### NodeEvaluationError

Message `Failed to evaluate node <id>`. `cause` and `details.originalError` hold the original error, and `details.nodeId` holds the failing node. The runtime also logs `Error evaluating node <id>:` with the original error through the `runtime:testy` logger. Real run:

```js
const order = { id: "A-9" };
testy(order.customer.email.includes("@"));
```

```
NodeEvaluationError: Failed to evaluate node 3
  code:    NODE_EVALUATION_INTERNAL_ERROR
  details: { nodeId: 3, originalError: TypeError }
  cause:   TypeError: Cannot read properties of undefined (reading 'email')
```

Node 3 is `order.customer.email` (see [TestyScript format](./testyscript-format.md) for numbering). An error inside a `with()` expression surfaces the same way. For `.with("email", order.customer.email)` the error is `Failed to evaluate node 5`, the root of that `with()` expression.

Expressions without a working evaluator fail at runtime with this error. The `cause` message is `Unsupported expression: [<NodeType>]`, for example `[ArrayExpression]` for `[1, 2].length`. (An arrow passed directly to `testy()` or `.with()` whose parameter is not named `ctx` is rejected at build time instead.) *Planned / not yet implemented*: evaluators for array and object literals, sequence, `new` and `await` expressions.

### ContextEvaluationError

Message `Failed to evaluate with expression: <name>`, with `details.withExpression`, `details.code` and `details.originalError`. Node failures are already wrapped as `NodeEvaluationError` (a `TestyError`), and those pass through unchanged, so generated scripts do not normally produce this error. It covers non-Testy errors thrown while evaluating a `with()` entry outside node evaluation.

### BadValidationExpressionError

`No root node found in expression` (`details.nodes`) or `Cyclic reference while evaluating node <id>` (`details.nodeId`). Neither occurs in plugin output. Both indicate a malformed hand-written or corrupted script.

### UnexpectedError

Any non-Testy error thrown inside the evaluation block (context building, evaluation, message formatting) is wrapped:

```
An unexpected error occurred during validation: <original message>
```

with `cause` set to the original error and `details: { source: testy.code, context }`. Here `context` is the `context` argument, not the `with()` values. The runtime logs it as `Testy Internal Error:` (message, code, details, stack), then throws it. Real run:

```js
const order = { total: 0, meta: Object.create(null) };
testy(order.total > 0).msg("Bad order #{meta}").with("meta", order.meta);
// UnexpectedError: An unexpected error occurred during validation: Cannot convert object to primitive value
```

### UserError handling

`DslSyntaxError`, `ExpressionSyntaxError` and `ContextError` are raised by the Babel plugin and fail the build. If one reaches `__testy_validate`, it is logged as `Testy Usage Error:` with `message`, `code`, `details` and a `help` text, and the call returns `true`:

| Code | Help text |
|------|-----------|
| `DSL_SYNTAX_USER_ERROR` | `Check the Testy call: testy() takes exactly one expression (or a ctx => expression arrow), msg() a string literal, and with() a string name plus a value.` |
| `EXPRESSION_SYNTAX_USER_ERROR` | `The expression contains syntax errors. Check for missing parentheses, operators, or typos.` |
| `CONTEXT_USER_ERROR` | `Check that all variables referenced in your template are properly defined with .with() calls.` |
| other | `See the documentation for correct usage.` |

### `throws()`

*Planned / not yet implemented*: the script carries `throws: { errorType: "TypeError", loc }` (the type name as a string), but `__testy_validate` ignores it. A check with `.throws(...)` behaves like one without.

## Logging

The runtime logs through the shared logger under the name `runtime:testy`. Debug-level entries trace the script, the root node, each node value and skipped checks. Error-level entries are the three messages above: `Error evaluating node <id>:`, `Testy Usage Error:` and `Testy Internal Error:`. The `TESTY_LOG_LEVEL` environment variable controls the level; see [Configuration](./configuration.md).
