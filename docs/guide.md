# Testy User Guide

Testy is a power-assert and design-by-contract library for JavaScript and TypeScript. You write checks as ordinary expressions:

```javascript
assert(amount > 0 && amount <= account.balance)
    .msg("Cannot withdraw #{amount} from balance #{balance}")
    .with("amount", amount)
    .with("balance", account.balance);
```

A Babel plugin compiles each chain at build time into a single `__testy_validate(...)` call that knows the structure of the expression. At runtime the expression is evaluated with normal JavaScript semantics (including short-circuiting). When a check fails, Testy reports the value of every sub-expression, so you rarely need a debugger to see why.

Each Testy instance runs in one of four modes per environment: `fail-fast` (throw), `report-fast` (log and continue), `disabled` (skip at runtime) or `erased` (removed from the build). The default setup keeps `assert()` active in production and removes `testy()` from production builds.

Contents:

- [Installation](#installation)
- [Build setup](#build-setup)
- [Writing checks](#writing-checks)
- [Supported expressions](#supported-expressions)
- [Instances](#instances)
- [Modes and environments](#modes-and-environments)
- [Reading failure output](#reading-failure-output)
- [Recipes](#recipes)
- [Troubleshooting](#troubleshooting)

See also: the project [README](../README.md), [configuration.md](./configuration.md) (complete reference), [failure-output.md](./failure-output.md), [runtime.md](./runtime.md), [architecture.md](./architecture.md), and the runnable demo in [../examples/checkout](../examples/checkout).

## Installation

```bash
npm install @grokwich/testy
npm install --save-dev @grokwich/testy-babel-plugin
```

| Package | Install as | Purpose |
|---|---|---|
| `@grokwich/testy` | dependency | `assert`, `testy`, `createTesty`, formatters, reporters and the configuration API |
| `@grokwich/testy-babel-plugin` | dev dependency | Compiles Testy chains at build time (required) |
| `@grokwich/testy-runtime` | dependency of `@grokwich/testy` | `__testy_validate`, imported by compiled code |
| `@grokwich/testy-cli` | optional dev dependency | `testy-cli` command for transforming files outside a Babel pipeline |

Compiled code contains `import { __testy_validate } from "@grokwich/testy-runtime"`, so that package must be resolvable from your source files. npm and Yarn (classic) hoist it automatically. With pnpm's default layout, or any layout that does not hoist transitive dependencies, add it explicitly:

```bash
pnpm add @grokwich/testy @grokwich/testy-runtime
pnpm add -D @grokwich/testy-babel-plugin
```

`@grokwich/testy-core` and `@grokwich/testy-shared` are internal packages; everything you need is re-exported by `@grokwich/testy`.

## Build setup

### Babel

```javascript
// babel.config.js
module.exports = {
    plugins: ['@grokwich/testy-babel-plugin']
};
```

The plugin takes three options (`enabled`, `moduleFormat`, `includeImports`), described in [configuration.md](./configuration.md#babel-plugin-options). The defaults are right for most projects.

The runtime import is added only to files in which at least one call was transformed. Its form (`import` or `require`) follows the file: with `moduleFormat: 'auto'` (the default) a file that only uses `require()` gets a `require()`, everything else gets an ES `import`.

For TypeScript, run the plugin alongside `@babel/preset-typescript` (or any setup where Babel parses your `.ts` files).

### webpack

```javascript
// webpack.config.js
module.exports = {
    module: {
        rules: [
            {
                test: /\.(js|ts)$/,
                exclude: /node_modules/,
                use: {
                    loader: 'babel-loader',
                    options: {
                        presets: ['@babel/preset-typescript'],
                        plugins: ['@grokwich/testy-babel-plugin']
                    }
                }
            }
        ]
    }
};
```

### Vite

Vite does not run Babel by default. With `@vitejs/plugin-react`, pass the plugin through its `babel` option:

```javascript
// vite.config.js
import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

export default defineConfig({
    plugins: [
        react({ babel: { plugins: ['@grokwich/testy-babel-plugin'] } })
    ]
});
```

Without React, use any Vite plugin that runs Babel over your sources, or transform files ahead of time with the CLI.

### The CLI

`testy-cli transform` runs the same plugin over files on disk, for projects without a Babel step or for post-processing build output:

```bash
npx testy-cli transform "src/**/*.js" --output dist
```

Quote glob patterns. A bare directory such as `src/` matches no files. Without `--output` files are rewritten in place, which requires `--overwrite`. All flags are listed in [configuration.md](./configuration.md#cli).

### Build environment

Erasure happens at build time, so the Testy environment must be set when Babel runs, not only when the application runs:

```bash
TESTY_ENV=production npm run build
```

Testy reads `TESTY_ENV`, not `NODE_ENV`.

## Writing checks

A check is a chain that starts with a Testy instance and has up to three kinds of links:

```
assert(<expression> | ctx => <expression>)
    .msg("<template>")                         optional, at most once
    .with("<name>", <value> | ctx => <value>)  optional, repeatable
```

Write `.msg()` before the `.with()` calls. The plugin replaces the whole chain with one `__testy_validate(...)` call. A chain that is a statement of its own replaces the statement. A chain used inside a larger expression becomes that call, which returns a boolean (see [Guard expressions](#guard-expressions)).

### The expression

`assert(...)` takes exactly one argument: the expression to check. Any truthy result passes.

```javascript
assert(user.age >= 18);
assert(items.includes(sku) && quantity > 0);
```

### `.msg(template)`

The message must be a string literal. `#{name}` placeholders are replaced with `.with()` values when the check fails:

```javascript
assert(qty > 0)
    .msg("Quantity must be positive, got #{qty}")
    .with("qty", qty);
```

Two rules are enforced at build time:

- A placeholder must be a plain identifier. `#{user.age}` fails the build; bind the value with `.with("age", user.age)` and write `#{age}`.
- Every placeholder needs a matching `.with()`.

Without `.msg()`, the failure message is `Test validation failed`.

### `.with(name, value)`

`.with()` attaches named values to the check. They appear in the message and in the failure report, where each one gets its own evaluation breakdown. The name must be a string literal. Values are evaluated in declaration order, before the expression, every time the check runs (also when it passes). Skipped and erased checks evaluate nothing.

### Context arrows: `ctx => ...`

The expression and any `.with()` value can be written as an arrow function with a single parameter named `ctx` and an expression body. `ctx` holds the `.with()` values defined so far:

```javascript
assert(ctx => ctx.user.age >= ctx.minAge)
    .msg("User #{name} is under #{minAge}")
    .with("user", user)
    .with("minAge", 18)
    .with("name", ctx => ctx.user.name);
```

- In the main expression, `ctx` sees every `.with()` value.
- In a `.with()` value, `ctx` sees only the values declared before it. Referencing a later one fails the build.
- Bare identifiers inside a context arrow come from the enclosing scope, as in any JavaScript closure.
- A block body (`ctx => { return ... }`) fails the build.

Context arrows are useful when the same value appears in the expression, the message and the report, and you want it evaluated once.

### `.throws()`

*Planned / not yet implemented.* `.throws(ErrorType)` is accepted by the parser and carried into the compiled call, but the runtime does not check it. Do not rely on it.

## Supported expressions

The expression is broken into nodes, and each node is evaluated separately so its value can be reported. These forms are supported, in the main expression and in `.with()` values:

| Form | Examples |
|---|---|
| Identifiers and literals | `x`, `"text"`, `42`, `true`, `null`, `undefined` |
| Template literals | `` `${first}-${last}` === id `` |
| RegExp literals | `/^[a-z]+$/.test(name)` |
| BigInt literals | `balance > 10n` |
| Member access | `user.address.city`, `row["id"]`, `list[i]` |
| Function and method calls | `isValid(order)`, `Number.isInteger(n)`, `tags.includes("x")` (method calls keep their `this`) |
| Unary operators | `!done`, `-limit`, `typeof id === "string"`, `void 0` |
| Binary operators | arithmetic, comparison, equality, bitwise, `in`, `instanceof` |
| Logical operators | `&&`, `||`, `??` |
| Conditional | `user.admin ? true : user.id === ownerId` |

Evaluation follows JavaScript: `&&`, `||`, `??` and `?:` short-circuit, so in `order && order.id` the right side is never evaluated when `order` is `null`. Skipped operands are shown as `(not evaluated)` in failure reports.

### Not supported yet

These forms compile without error but fail when the check runs, with a `NodeEvaluationError` whose cause is `Unsupported expression: [<NodeType>]`:

| Form | Workaround |
|---|---|
| `this` | Copy to a local first: `const { balance } = this;` |
| Optional chaining `a?.b`, `a?.()` | `a != null && a.b` |
| `new Foo()` | Compute the value before the check |
| Arrow functions inside the expression, e.g. `list.every(n => n > 0)` | Move the predicate into a named function: `list.every(isPositive)` |
| Array and object literals `[1, 2]`, `{ a: 1 }` | Bind them to a variable first |
| Spread arguments `f(...args)` | Bind the result first |
| Tagged templates, assignments, comma expressions | Move them out of the check |
| TypeScript `x as T`, `x!` | Write the check without the type assertion |

A `NodeEvaluationError` is also thrown when evaluating a supported node throws, for example reading a property of `undefined`. It is not a `ValidationError`, it is thrown in every mode, and it is exported by `@grokwich/testy-core`.

## Instances

### `assert` and `testy`

`@grokwich/testy` exports two ready-made instances. They behave identically; they differ only in name, and the name selects their configuration:

| Instance | Intended for | Default (`development`, `local`, no environment) | `staging` | `production` |
|---|---|---|---|---|
| `assert` | Cheap checks that must hold in production | `fail-fast` | `fail-fast` | `report-fast` |
| `testy` | Expensive or development-only checks | `fail-fast` | `fail-fast` | `erased` |

```javascript
import { assert, testy } from '@grokwich/testy';
```

### `createTesty`

Create your own instances with `createTesty`:

```javascript
import { createTesty, GraphFormatter } from '@grokwich/testy';

const audit = createTesty({
    name: 'audit',               // selects configuration; defaults to 'default'
    enabled: true,               // optional; omit to follow the configuration
    formatter: GraphFormatter,   // optional; used when a failure is reported
    reporter: {                  // optional; called instead of throwing
        report(formattedMessage, error) {
            console.error(formattedMessage);
        }
    }
});

audit(ledger.total === sumOf(ledger.entries)).msg("Ledger total mismatch");
```

| Option | Meaning |
|---|---|
| `name` | Instance name. Environment entries and build-time erasure look up configuration by this name. |
| `enabled` | `false` skips every check of this instance. When omitted, it is read live from the configuration, so environment changes after import apply. `enabled: true` does not override a `disabled` or `erased` mode. |
| `formatter` | `{ format(error): string }`. Used when a failure is reported (with a `reporter` or in `report-fast` mode). |
| `reporter` | `{ report(formattedMessage, error): void }`. When set, a failure is formatted and passed to it, and the check returns `false` instead of throwing, unless the reporter throws. |

`FailFastReporter` (print, then throw) and `LogOnlyReporter` (print, continue) are exported as ready-made reporters.

### How the plugin finds your calls

The plugin decides at build time, file by file, which calls are Testy calls. It does not follow imports across files. A call is recognized when its callee is a plain identifier bound in the same file in one of these ways:

1. `assert` or `testy` imported from `@grokwich/testy` or `@grokwich/testy-core` (aliases allowed: `import { assert as check }`).
2. A variable assigned from `createTesty(...)`, where `createTesty` was imported from one of those packages.
3. `assert` or `testy` imported from your own module named `testy` or `testies` (for example `./validation/testy.js` or `./lib/testies/index.js`).
4. A variable assigned from `getTesty(...)` imported from a module named `testy` or `testies`.

Matching is exact. `./testy-helpers.js` does not match `testy`, and `lib.assert(x)` is not recognized because the callee is a member expression. The patterns in rules 3 and 4 come from the `babel` configuration section, which cannot be changed yet; see [configuration.md](./configuration.md#call-recognition).

Both `import` and `require()` are recognized:

```javascript
const { assert } = require('@grokwich/testy');
```

## Modes and environments

| Mode | Behavior on failure |
|---|---|
| `fail-fast` | Throws a `ValidationError`. Prints nothing. |
| `report-fast` | Formats the failure, prints it to stderr, and continues. The check returns `false`. |
| `disabled` | The check is skipped at runtime and returns `true`. |
| `erased` | The chain is removed at build time. If the build ran without that environment, the check is skipped at runtime. |

An instance `reporter` takes precedence over the mode: with one, every failure goes to the reporter.

Select an environment with the `TESTY_ENV` variable or from code:

```javascript
import { initTesty } from '@grokwich/testy';

initTesty({ environment: 'staging' });
```

The built-in environments are `production`, `staging`, `development` and `local`. Custom environments are *planned / not yet implemented*; any other name throws. Runtime settings such as the formatter can be changed with `overrideTestyConfig()`. See [configuration.md](./configuration.md) for precedence rules and the full API.

### What erasure looks like

With `TESTY_ENV=production` at build time, `testy()` chains disappear. A chain used as a statement is deleted; a chain inside an expression becomes `true`:

```javascript
import { testy } from '@grokwich/testy';

export function rebuildIndex(index, items) {
    testy(index.size === items.length).msg("Index out of sync");
    const healthy = testy(index.size > 0);
    return healthy;
}
```

compiles to:

```javascript
import { testy } from '@grokwich/testy';
export function rebuildIndex(index, items) {
  const healthy = true;
  return healthy;
}
```

Erased checks cost nothing at runtime: their expressions and `.with()` values are gone. Keep side effects out of checks for this reason.

### What a compiled check looks like

Outside an erasing environment, this chain:

```javascript
assert(qty > 0).msg("Quantity must be positive, got #{qty}").with("qty", qty);
```

compiles to:

```javascript
import { __testy_validate } from "@grokwich/testy-runtime";
import { assert } from '@grokwich/testy';
export function setQuantity(item, qty) {
  __testy_validate({
    testy: {
      code: "qty > 0",
      loc: [4, 11],
      nodes: {
        1: [null, null, (ctx, res) => res[2] > res[3]],
        2: [1, [0, 3], (ctx, res) => qty],
        3: [1, [6, 1], (ctx, res) => 0]
      }
    },
    with: [{
      name: "qty",
      code: "qty",
      loc: [4, 77],
      nodes: {
        4: [null, null, (ctx, res) => qty]
      }
    }],
    msg: {
      template: "Quantity must be positive, got #{qty}",
      loc: [4, 24]
    },
    instance: assert
  });
  item.qty = qty;
}
```

Each node is a closure over your variables, evaluated only when its parent needs it. The format is documented in [testyscript-format.md](./testyscript-format.md).

## Reading failure output

In `fail-fast` mode a failed check throws a `ValidationError` and prints nothing itself. The error's `stack` includes the formatted report, so an uncaught failure or a test runner shows it. The error carries:

| Property | Content |
|---|---|
| `message` | The `.msg()` template with values filled in |
| `context` | The evaluated `.with()` values |
| `results` | The value of every evaluated node, by node id |
| `failedTarget` | The compiled check (expression code, nodes, `.with()` entries) |

Render it with a formatter:

```javascript
import { DefaultFormatter, ValidationError } from '@grokwich/testy';

try {
    withdraw({ balance: 50 }, 80);
} catch (error) {
    if (error instanceof ValidationError) {
        console.error(DefaultFormatter.format(error));
    }
    throw error;
}
```

For the `withdraw` check at the top of this guide, `DefaultFormatter` prints (file path shortened):

```
FAILED: Cannot withdraw 80 from balance 50
at file:///…/account.mjs:4:3

assert(amount > 0 && amount <= account.balance):
1. amount > 0 && amount <= account.balance → false ✗
2. amount > 0 → true
3. amount → 80
4. amount <= account.balance → false ✗
5. amount → 80
6. account.balance → 50
7. account → {balance: 50}

with("amount", amount):
1. amount → 80

with("balance", account.balance):
1. account.balance → 50
2. account → {balance: 50}
```

Each line is one sub-expression and its value; `✗` marks falsy results. `GraphFormatter` shows the same information as a tree, with colors when the terminal supports them. When the runtime reports a failure itself (a `reporter` or `report-fast`), it picks the formatter for you. Both formats, short-circuit markers and color handling are covered in [failure-output.md](./failure-output.md).

## Recipes

### Function preconditions and postconditions

Use `assert` for cheap preconditions that should hold in production, and `testy` for checks you only want during development.

```javascript
import { assert, testy } from '@grokwich/testy';

export function applyDiscount(order, percent) {
    assert(order && order.total >= 0)
        .msg("Order must have a non-negative total")
        .with("order", order);
    assert(Number.isInteger(percent) && percent >= 0 && percent <= 100)
        .msg("Discount must be 0..100, got #{percent}")
        .with("percent", percent);

    const discounted = Math.round(order.total * (100 - percent)) / 100;

    testy(discounted <= order.total)
        .msg("Discounted total #{after} exceeds original #{before}")
        .with("after", discounted)
        .with("before", order.total);
    return discounted;
}
```

`applyDiscount({ total: 80 }, 120)` fails with:

```
FAILED: Discount must be 0..100, got 120
at file:///…/recipes.mjs:33:3

assert(Number.isInteger(percent) && percent >= 0 && percent <= 100):
1. Number.isInteger(percent) && percent >= 0 && percent <= 100 → false ✗
2. Number.isInteger(percent) && percent >= 0 → true
3. Number.isInteger(percent) → true
4. percent → 120
5. percent >= 0 → true
6. percent → 120
7. percent <= 100 → false ✗
8. percent → 120

with("percent", percent):
1. percent → 120
```

### Class invariants

`this` is not supported inside a check yet, so destructure the fields first:

```javascript
import { assert } from '@grokwich/testy';

export class Account {
    constructor(limit) {
        this.limit = limit;
        this.balance = 0;
    }

    deposit(amount) {
        this.balance += amount;
        this.checkInvariants();
    }

    withdraw(amount) {
        this.balance -= amount;
        this.checkInvariants();
    }

    checkInvariants() {
        const { balance, limit } = this;
        assert(balance >= -limit)
            .msg("Balance #{balance} is below the overdraft limit #{limit}")
            .with("balance", balance)
            .with("limit", limit);
    }
}
```

### API response validation

A context arrow keeps the response in one place and makes its fields available to the message:

```javascript
import { assert } from '@grokwich/testy';

export function parseUser(data) {
    assert(ctx => typeof ctx.user.id === "number" && /^[^@\s]+@[^@\s]+$/.test(ctx.user.email))
        .msg("Malformed user #{id} from #{endpoint}")
        .with("user", data)
        .with("endpoint", "/api/users")
        .with("id", ctx => ctx.user.id);
    return data;
}
```

`parseUser({ id: '7', email: 'nope' })` stops at the first failing operand; the regular expression is never run:

```
FAILED: Malformed user 7 from /api/users
at file:///…/recipes.mjs:159:3

assert(typeof ctx.user.id === "number" && /^[^@\s]+@[^@\s]+$/.test(ctx.user.email)):
1. typeof ctx.user.id === "number" && /^[^@\s]+@[^@\s]+$/.test(ctx.user.email) → false ✗
2. typeof ctx.user.id === "number" → false ✗
3. typeof ctx.user.id → "string"
4. ctx.user.id → "7"
5. ctx.user → {id: "7", email: "nope"}
6. /^[^@\s]+@[^@\s]+$/.test(ctx.user.email) → (not evaluated)

with("user", data):
1. data → {id: "7", email: "nope"}

with("endpoint", "/api/users"):
1. "/api/users" → "/api/users"

with("id", ctx.user.id):
1. ctx.user.id → "7"
2. ctx.user → {id: "7", email: "nope"}
```

### Guard expressions

A chain used inside an expression evaluates to the result of the check. In `fail-fast` mode a failure throws, so the guard only matters where failures are reported instead (`report-fast`, or an instance with a `reporter`). There the check returns `false` and you can fall back:

```javascript
import { assert } from '@grokwich/testy';

export function loadSettings(raw) {
    const settings = raw ?? {};
    const timeout = settings.timeoutMs ?? 5000;
    if (!assert(timeout > 0 && timeout <= 60000).msg("Timeout #{t} out of range").with("t", timeout)) {
        return { timeoutMs: 5000 };
    }
    return { timeoutMs: timeout };
}
```

In development, `loadSettings({ timeoutMs: -1 })` throws. In production (`assert` is `report-fast`) it prints the failure to stderr and returns `{ timeoutMs: 5000 }`. A skipped or erased check evaluates to `true`.

### Production reporting with a custom reporter

Keep checks on in production and send failures to your monitoring service instead of crashing. Put the instances in a module named `testy` so the plugin recognizes imports from it:

```javascript
// src/validation/testy.js
import { createTesty, GraphFormatter } from '@grokwich/testy';
import { monitoring } from '../monitoring.js';

export const assert = createTesty({
    name: 'assert',
    reporter: {
        report(formattedMessage, error) {
            console.error(formattedMessage);
            monitoring.captureMessage(error.message, { context: error.context });
        }
    }
});

export const testy = createTesty({ name: 'testy', formatter: GraphFormatter });
```

```javascript
// src/billing.js
import { assert } from './validation/testy.js';

export function charge(amount) {
    assert(amount > 0).msg("Charge must be positive, got #{amount}").with("amount", amount);
    // continues after a reported failure
}
```

Notes:

- The exported names must be `assert` or `testy` and the module must be named `testy` or `testies`. An export called `apiAssert` would not be recognized in importing files.
- The instance names `assert` and `testy` keep the built-in environment behavior: with `TESTY_ENV=production` at build time, `testy()` calls are still erased.
- `error.context` holds the `.with()` values. Scrub anything sensitive before sending it off.

### Formatting failures in tests

Inside a test runner the thrown `ValidationError` already fails the test. To see the breakdown, format it in a shared helper or a `catch`, or switch the default formatter for reported failures:

```javascript
import { overrideTestyConfig } from '@grokwich/testy';

overrideTestyConfig({ format: { formatter: 'graph', colors: true } });
```

`format.formatter` applies to reported failures only (`report-fast` or a `reporter`). In `fail-fast` mode, call `GraphFormatter.format(error)` yourself.

### A runnable example

[../examples/checkout](../examples/checkout) is a small checkout flow with contract checks, compiled by the CLI. From the repository root:

```bash
pnpm --filter @grokwich/testy-example-checkout demo
```

## Troubleshooting

### The build fails with `[testy] ...`

Malformed checks fail the build with a code frame pointing at the call. Testy never silently drops a check it cannot compile. For example:

```
/app/src/check.js: [testy] Message template variable not found: a
  2 |
  3 | export function check(a, user, message, name, b) {
> 4 |     assert(a > 0).msg("a is #{a}");
    |     ^^^^^^^^^^^^^
  5 | }
  6 |
```

| Message | Cause |
|---|---|
| `Invalid Testy call: expected exactly one argument (the validation expression), got 2` | `assert(a, b)` or `assert()` |
| `Invalid Testy call: msg() requires a string literal argument` | `.msg(variable)` |
| `Message template variable not found: a` | `#{a}` without `.with("a", ...)` |
| `Template variable 'user.age' must be a valid identifier. Use .with("user_age", user.age) to alias complex expressions.` | Dotted placeholder |
| `Invalid Testy call: with() requires a string name and value` | Non-literal name, or a missing value |
| `Invalid Testy call: Arrow function with block body not supported` | `ctx => { ... }` |
| `Invalid Testy call: Context arrows must take a single parameter named ctx (ctx => ...), got "c"` | `testy(c => ...)`: rename the parameter to `ctx` |
| `with('b') references 'a' which is defined later in the chain` | A context arrow in `.with()` reads a later value |

### A check never fires

If the plugin did not transform a call, the call still runs but checks nothing: an untransformed `assert(x).msg(...)` statement just builds a chain object and discards it. Causes, in order of likelihood:

1. The plugin is not in the Babel configuration that actually processes the file (check the loader's `include`/`exclude`, or whether your bundler runs Babel at all).
2. The call is not recognized. The callee must be a plain identifier bound in the same file as described in [How the plugin finds your calls](#how-the-plugin-finds-your-calls). `lib.assert(x)`, imports from `./testy-helpers.js` and instances passed in as parameters are not recognized.
3. The instance is `disabled` or `erased` in the current environment (`getInstanceConfig('assert')` shows the resolved mode).

To see recognition decisions, build with a lower log level:

```bash
TESTY_LOG_LEVEL=info npx babel src --out-dir dist
```

At `info`, the plugin reports calls named `assert` or `testy` that it skipped:

```
[INFO] [babel-plugin:transform] Found function call 'assert()' at 6:4 but it was not recognized as a Testy call. This may be a regular function with the same name.
```

At `debug`, it also logs each import it matched and each call it checked:

```
[DEBUG] [babel-plugin:ast-finder] Found import from module matching directImports pattern: ./lib/testy.js
[DEBUG] [babel-plugin:ast-finder] Added direct import: check (matched function name)
[DEBUG] [babel-plugin:ast-finder] Checking if assert() is a Testy call:
```

### `NodeEvaluationError: Failed to evaluate node <id>`

Evaluating part of the expression threw. The `cause` holds the original error. `Unsupported expression: [ThisExpression]` and similar causes mean the expression uses a form from [Not supported yet](#not-supported-yet). Otherwise a sub-expression threw on its own, for example `user.name` with `user` undefined; guard it with `user && user.name`.

### `Environment 'qa' not found in configuration`

`TESTY_ENV` or `setTestyEnvironment()` named an environment that does not exist. Only `production`, `staging`, `development` and `local` are available.

### Log output

Testy's internal loggers default to `warn`. Set `TESTY_LOG_LEVEL` to `debug`, `info`, `warn` or `error` to change it, both for builds and at runtime. Details are in [configuration.md](./configuration.md#logging).
