# Failure output

This document shows what a failed check looks like. Testy has two formatters, `DefaultFormatter` (a numbered list of steps) and `GraphFormatter` (a tree). Both turn a `ValidationError` into a text report. It also covers colors, how a formatter is selected, and how to write your own.

Every example below was produced by compiling the source with the Babel plugin, running it, and passing the caught `ValidationError` to both formatters with `overrideTestyConfig({ format: { colors: false } })`. File paths are shortened to `/app/src/...`. The line and column in the `at` line point into the executed (transformed) file. See [Location line](#the-failed-header-and-location-line).

For when a report is printed at all (it is not, by default), see [When output is produced](#when-output-is-produced). For the error object itself, see [Runtime](./runtime.md).

## Report layout

Both formatters produce the same sections:

```
FAILED: <message>                      header
at <file>:<line>:<column>              location line
                                       
<name>(<expression>) ...               the main expression, step list or tree
                                       
with("<name>", <code>): ...            one block per with() value
                                       
DUMP:                                  only when a value was too large for one line
<expanded values>
```

`<name>` is the name of the calling instance: `assert(...)` for `assert`, `checkout(...)` for `createTesty({ name: 'checkout' })`. It falls back to `testy` when the compiled call carries no instance (an unbound callee). For a context arrow, `<expression>` is the arrow body without `ctx =>`.

## DefaultFormatter

A numbered list. Step 1 is always the whole expression. The remaining steps are its sub-expressions in node-ID order, which is top-down and left to right. Each step reads `N. <code> → <value>`. Steps that caused the failure get ` ✗` (see [Failure marks](#failure-marks)). `with()` steps are never marked. `DefaultFormatter` never uses colors.

```js
const user = { name: "Dana", age: 16 };
assert(user.age >= 18)
  .msg("User #{name} must be at least 18")
  .with("name", user.name);
```

```
FAILED: User Dana must be at least 18
at file:///app/src/user-age.js:7:1

assert(user.age >= 18):
1. user.age >= 18 → false ✗
2. user.age → 16
3. user → {name: "Dana", age: 16}

with("name", user.name):
1. user.name → "Dana"
2. user → {name: "Dana", age: 16}
```

Notes:

- The literal `18` has no step. Literal nodes whose code already shows their value (`18`, `"USD"`, `true`) are hidden.
- Every `with()` entry gets its own block, headed by its source code, with the steps of its own expression.
- Context values that were not declared by `with()` (possible only when calling `__testy_validate` by hand with a context argument) get a block `with("<key>", <key>):` with a single line `1. <value>`.

## GraphFormatter

A tree. The header line repeats the expression and ends with `❌` when the result is falsy. The tree starts with the root's children. The root is not repeated. Each line reads `└─ <code> = <value>`, with ` ❌` on the sub-expressions that caused the failure (see [Failure marks](#failure-marks)). The first level is indented 4 spaces, and each further level adds 7.

Same check as above:

```
FAILED: User Dana must be at least 18
at file:///app/src/user-age.js:7:1

assert(user.age >= 18)  ❌
    └─ user.age = 16
           └─ user = {name: "Dana", age: 16}

with("name", user.name):
 └─ name = "Dana"
```

Differences from `DefaultFormatter`:

| Aspect | DefaultFormatter | GraphFormatter |
|--------|------------------|----------------|
| Structure | flat, numbered | nested by parent node |
| Failure mark | `✗` | `❌` |
| Header `msg()` | resolved message | template, with each `#{var}` resolved (highlighted when colored) |
| `with()` blocks | steps of the `with()` expression | only the final value, `<name> = <value>` |
| Colors | never | per `format.colors` |
| Root without sub-expressions | `1. <code> → <value> ✗` | `└─ result = <value>` |

## Short-circuit: "(not evaluated)"

Operands that JavaScript skips are never evaluated (see [Runtime](./runtime.md#short-circuit)). This covers the right side of a decided `&&`, `||` or `??`, and the untaken branch of `?:`. Both formatters show such an operand once, without a value, without a failure mark and without its sub-expressions.

```js
const cart = { items: [], currency: "EUR", checkedOut: false };
testy(cart.items.length > 0 && cart.currency === "USD" && cart.checkedOut);
```

```
FAILED: Test validation failed
at file:///app/src/cart-checkout.js:8:1

testy(cart.items.length > 0 && cart.currency === "USD" && cart.checkedOut):
1. cart.items.length > 0 && cart.currency === "USD" && cart.checkedOut → false ✗
2. cart.items.length > 0 && cart.currency === "USD" → false ✗
3. cart.items.length > 0 → false ✗
4. cart.items.length → 0
5. cart.items → []
6. cart → {items: [], currency: "EUR", checkedOut: false}
7. cart.currency === "USD" → (not evaluated)
8. cart.checkedOut → (not evaluated)
```

```
FAILED: Test validation failed
at file:///app/src/cart-checkout.js:8:1

testy(cart.items.length > 0 && cart.currency === "USD" && cart.checkedOut)  ❌
    └─ cart.items.length > 0 && cart.currency === "USD" = false ❌
           └─ cart.items.length > 0 = false ❌
                  └─ cart.items.length = 0
                         └─ cart.items = []
                                └─ cart = {items: [], currency: "EUR", checkedOut: false}
           └─ cart.currency === "USD" (not evaluated)
    └─ cart.checkedOut (not evaluated)
```

A conditional shows the untaken branch the same way:

```js
const order = { express: false, standardDays: 9, expressDays: 1 };
testy((order.express ? order.expressDays : order.standardDays) <= 5);
```

```
testy((order.express ? order.expressDays : order.standardDays) <= 5)  ❌
    └─ order.express ? order.expressDays : order.standardDays = 9
           └─ order.express = false
                  └─ order = {express: false, standardDays: 9, expressDays: 1}
           └─ order.expressDays (not evaluated)
           └─ order.standardDays = 9
                  └─ order = {express: false, standardDays: 9, expressDays: 1}
```

A guard against `null` fails cleanly instead of throwing:

```js
const user = null;
testy(user && user.isActive);
```

```
testy(user && user.isActive):
1. user && user.isActive → null ✗
2. user → null ✗
3. user.isActive → (not evaluated)
```

## Failure marks

A mark points at *why* the check failed, not at every falsy value. The root is marked when it is falsy. A sub-expression is marked when its parent is marked and it is either `false` or the very value its parent produced:

- In `a && b` the falsy operand that `&&` returned is marked, including a `null` or `0` (`user = null ✗`).
- A `false` comparison inside a failing `&&` or `||` is marked.
- A value that is only an input is not marked: the `0` in `cart.items.length > 0 = false` is not, and neither is the `false` test of a `?:` whose result is not falsy.

## Hidden nodes

Some nodes are evaluated but not shown, because they add nothing to the report:

| Node | Example | Rule |
|------|---------|------|
| Literals | `0`, `18`, `-1`, `"USD"` | hidden when the code equals the value. |
| Function values | `cart.items.includes` in `cart.items.includes(sku)` | hidden. In the tree, their children move up one level. |
| The `ctx` parameter | `ctx` in `ctx.total` | hidden. The `with()` blocks show the context values instead. |

Function value and literal hiding, from a real run:

```js
const cart = { items: ["SKU-1001", "SKU-2002"] };
const sku = "SKU-3003";
testy(cart.items.includes(sku));
```

```
testy(cart.items.includes(sku))  ❌
    └─ cart.items = ["SKU-1001", "SKU-2002"]
           └─ cart = {items: ["SKU-1001", "SKU-2002"]}
    └─ sku = "SKU-3003"
```

Context arrow with a message template:

```js
const order = { id: "A-1042", total: 250 };
const customer = { creditLimit: 200 };
testy(ctx => ctx.total <= ctx.limit)
  .msg("Order #{orderId} exceeds the credit limit of #{limit}")
  .with("orderId", order.id)
  .with("total", order.total)
  .with("limit", customer.creditLimit);
```

```
FAILED: Order A-1042 exceeds the credit limit of 200
at file:///app/src/order-credit.js:10:1

testy(ctx.total <= ctx.limit)  ❌
    └─ ctx.total = 250
    └─ ctx.limit = 200

with("orderId", order.id):
 └─ orderId = "A-1042"

with("total", order.total):
 └─ total = 250

with("limit", customer.creditLimit):
 └─ limit = 200
```

`DefaultFormatter` prints the same three `with()` blocks with their steps (`1. order.id → "A-1042"`, `2. order → {id: "A-1042", total: 250}`, and so on).

A root with no sub-expressions:

```js
const isPaid = false;
testy(isPaid);
```

| DefaultFormatter | GraphFormatter |
|------------------|----------------|
| `testy(isPaid):`<br>`1. isPaid → false ✗` | `testy(isPaid)  ❌`<br>`    └─ result = false` |

## Value formatting

| Value | Shown as |
|-------|----------|
| string | `"text"`; over 50 characters: first 47 characters plus `...`, and dumped |
| number, boolean | `42`, `true` |
| `null`, `undefined` | `null`, `undefined` |
| BigInt | `5n` |
| function | `[Function]` (the node is usually hidden, see above) |
| array | `[a, b, c, d, e, ...]`, first 5 elements |
| object | `{key: value, key: value, key: value, ...}`, first 3 properties |

*Planned / not yet implemented*: dedicated formats for dates (`2024-01-15T10:30:00Z`), errors (`ErrorType: message`) and named functions.

## The DUMP section

A value is added to `DUMP:` when its one-line form is incomplete:

- a string longer than 50 characters
- an array with more than 5 elements, or containing objects or strings longer than 20 characters
- an object with more than 3 properties, or nested deeper than 2 levels

A dumped node is named after the last segment of its code (`user.permissions` becomes `permissions`). A dumped `with()` value is named after the `with()` name. Objects are printed one property per line and arrays one item per line. Nested objects and arrays are printed as JSON, strings quoted, and BigInts as `5n`. Identical entries are printed once, even when the same value is reached through several sub-expressions or `with()` blocks.

```js
const user = {
  id: "u-381", name: "Eve", role: "editor",
  permissions: ["orders:read", "orders:write", "carts:read", "carts:write", "reports:read", "users:read"],
  address: { city: "Lyon", geo: { lat: 45.76, lng: 4.84 } }
};
testy(user.permissions.includes("orders:refund"))
  .msg("User #{userId} cannot refund orders")
  .with("userId", user.id)
  .with("user", user);
```

```
FAILED: User u-381 cannot refund orders
at file:///app/src/refund-permission.js:16:1

testy(user.permissions.includes("orders:refund"))  ❌
    └─ user.permissions = ["orders:read", "orders:write", "carts:read", "carts:write", "reports:read", ...]
           └─ user = {id: "u-381", name: "Eve", role: "editor", ...}

with("userId", user.id):
 └─ userId = "u-381"

with("user", user):
 └─ user = {id: "u-381", name: "Eve", role: "editor", ...}

DUMP:
permissions = [
  "orders:read",
  "orders:write",
  "carts:read",
  "carts:write",
  "reports:read",
  "users:read",
]
user = {
  id: "u-381",
  name: "Eve",
  role: "editor",
  permissions: ["orders:read","orders:write","carts:read","carts:write","reports:read","users:read"],
  address: {"city":"Lyon","geo":{"lat":45.76,"lng":4.84}},
}
```

`DefaultFormatter` produces the same `DUMP:` section for this check. A long string:

```js
const order = { note: "Please leave the parcel with the neighbour at number 12 if nobody answers" };
testy(order.note.length <= 50);
```

```
testy(order.note.length <= 50):
1. order.note.length <= 50 → false ✗
2. order.note.length → 73
3. order.note → "Please leave the parcel with the neighbour at n..."
4. order → {note: "Please leave the parcel with the neighbour at n..."}

DUMP:
note = "Please leave the parcel with the neighbour at number 12 if nobody answers"
```

## The FAILED header and location line

**Header.** `FAILED: ` followed by the message. `DefaultFormatter` resolves `#{var}` placeholders in `error.message`. `GraphFormatter` starts from the `msg()` template and resolves each placeholder from `error.context`, so it can highlight the values. A placeholder without a context value stays as `#{var}`. Without `msg()`, the header is `FAILED: Test validation failed`.

**Location line.** `at <file>:<line>:<column>`, taken from the `ValidationError`'s stack, which is captured inside `__testy_validate`:

1. the stack frame right after the `__testy_validate` frame (the compiled call site), else
2. the first frame that is not a Node.js internal, else
3. `at <unknown-file>:<line>:<column>` from `failedTarget.testy.loc`, the source position of the expression.

The location is the position of the `__testy_validate(...)` call in the code that actually ran. ES modules show a `file://` URL. Unless source maps are enabled (for example `node --enable-source-maps`), or the code is compiled with Babel's `retainLines`, it points into the transformed file rather than the original source. The plugin keeps the original position on the generated call for both cases. *Planned / not yet implemented*: project-relative paths and a filtered multi-frame stack.

## Colors

Only `GraphFormatter` uses colors. They go through the `colors` helper of `@grokwich/testy-shared`, which reads the runtime setting `format.colors` on every call:

| `format.colors` | Behavior |
|-----------------|----------|
| `'auto'` (default) | color only if **stderr** supports it (chalk's `chalkStderr` detection: TTY, `NO_COLOR`, `FORCE_COLOR`). Reporters print to stderr. |
| `true` | always emit ANSI colors, at least the basic 16 colors, even when not a TTY |
| `false` | never emit colors |

With `'auto'`, `NO_COLOR` disables colors and `FORCE_COLOR=1` (or higher) forces them. If both are set, `FORCE_COLOR` wins and Node prints a warning. Set the option with `overrideTestyConfig({ format: { colors: false } })` or in an environment entry; see [Configuration](./configuration.md).

Color usage in `GraphFormatter`:

| Element | Color |
|---------|-------|
| `FAILED: ` prefix, `❌` marks | red |
| instance name in the expression line (`assert`) | blue |
| values in the tree and in `with()` blocks, resolved `#{var}` values in the header | yellow |
| tree connectors `└─ `, the `(not evaluated)` label | gray |
| message text, expressions, `with(...)` headers, `DUMP:` | uncolored |

*Planned / not yet implemented*: green for passing values (`colors.green` exists but is unused), `├─` / `│` connectors, and a maximum tree depth.

## When output is produced

By default (mode `fail-fast`, no instance reporter), `__testy_validate` prints nothing and throws the `ValidationError`; its `stack` carries the formatted report between the message and the stack frames, so an uncaught failure or a test runner shows the report. When a reporter applies, the report goes to the reporter instead. In both cases the formatter is selected in this order:

1. the instance `formatter`: `createTesty({ name: 'checkout', formatter: GraphFormatter, reporter })`
2. `GraphFormatter` when `format.formatter` is `'graph'` (the built-in `local` environment sets this)
3. `DefaultFormatter`

The data fields of a `ValidationError` (`failedTarget`, `results`, `context`, `details`) are readable but not enumerable, so Node does not dump the node tables when it prints an uncaught error. To format a caught error yourself:

```js
import { DefaultFormatter, GraphFormatter, ValidationError } from '@grokwich/testy';

try {
  placeOrder(cart);
} catch (err) {
  if (err instanceof ValidationError) {
    console.error(GraphFormatter.format(err));
  }
  throw err;
}
```

See [Runtime](./runtime.md#failure-handling) for the full decision table.

## Writing a custom formatter

A formatter is any object with `format(error: ValidationError): string`:

```ts
import type { Formatter } from '@grokwich/testy';

export const OneLineFormatter: Formatter = {
  format(error) {
    const { code, loc } = error.failedTarget.testy;
    const name = error.failedTarget.instance?.config?.name ?? 'testy';
    const ctx = Object.entries(error.context).map(([k, v]) => `${k}=${JSON.stringify(v)}`).join(' ');
    return `[${name}] ${error.message}: ${code} (line ${loc[0]}) ${ctx}`.trim();
  }
};

const checkout = createTesty({ name: 'checkout', formatter: OneLineFormatter, reporter: LogOnlyReporter });
```

What a formatter can use:

| Source | Content |
|--------|---------|
| `error.message` | resolved message |
| `error.failedTarget.testy.code`, `.loc`, `.nodes` | expression source, `[line, column]`, node table `[parentId, [offset, length] \| null, evaluator]` |
| `error.failedTarget.with[i]` | `name`, `code`, `loc`, `nodes` of each `with()` entry |
| `error.failedTarget.msg?.template` | the raw template |
| `error.failedTarget.instance?.config?.name` | the calling instance's name |
| `error.results[id]` | value of each evaluated node. A missing ID means not evaluated (short-circuited); use `id in error.results`, since a value can be `undefined`. |
| `error.context` | `with()` values by name |
| `error.stack` | call location (see above) |

The code of a non-root node is `code.substring(offset, offset + length)`. Roots have `loc === null` and their code is the whole expression. See [TestyScript format](./testyscript-format.md).

## Planned output for `throws()`

*Planned / not yet implemented*: `.throws(ErrorType)` is compiled into the script but not checked at runtime, so these reports are not produced today. The target design adds `Expected` / `Actual` lines and the thrown error's stack in `DUMP`:

```
FAILED: Should throw SyntaxError for malformed JSON
at /src/parsers/jsonParser.test.ts:67:12

testy(parseInvalidJson(malformedData))
 └─ parseInvalidJson(malformedData) = {error: "Invalid format"} ❌
     └─ malformedData = '{"name": "test", "value":}'

Expected: SyntaxError to be thrown
Actual: No exception thrown, returned value instead
```

For a wrong exception type, `Actual: TypeError thrown instead`, with the sanitized stack (project frames only, at most 10) in the `DUMP:` section.
