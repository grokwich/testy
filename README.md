# Testy

**Assertions that explain themselves.** Testy is a design-by-contract library for TypeScript and JavaScript. You write ordinary boolean expressions, and a Babel plugin compiles each one so that a failed check reports the value of every sub-expression, not just `false`.

![TypeScript](https://img.shields.io/badge/TypeScript-5-3178c6?logo=typescript&logoColor=white)
![Node](https://img.shields.io/badge/Node-22-339933?logo=node.js&logoColor=white)
![Babel plugin](https://img.shields.io/badge/Babel-plugin-f9dc3e?logo=babel&logoColor=black)
![Tests](https://img.shields.io/badge/tests-vitest-6e9f18?logo=vitest&logoColor=white)
![License: MIT](https://img.shields.io/badge/license-MIT-blue)

```js
testy(coupon.percent > 0 && coupon.percent <= MAX_DISCOUNT)
    .msg("Coupon #{code} must be between 0% and #{max}")
    .with("code", coupon.code)
    .with("max", MAX_DISCOUNT * 100 + "%");
```

<p align="center">
  <img src="docs/images/failure-report.svg" alt="Testy failure report: every sub-expression of the failed check with its value, a skipped operand marked as not evaluated" width="640">
</p>

Every failure answers *which part* was wrong and *what the values were*: the right-hand comparison failed because `coupon.percent` was `0.6`. In the second check, `customer` was `null`, so the right side of `&&` was never run, exactly as in JavaScript, and the report says so instead of crashing.

---

## Contents

- [Why Testy](#why-testy)
- [Quick start](#quick-start)
- [How-to](#how-to)
- [How it works](#how-it-works)
- [Project at a glance](#project-at-a-glance)
- [Documentation](#documentation)
- [Development](#development)
- [Status and roadmap](#status-and-roadmap)

## Why Testy

A plain assertion tells you *that* something failed:

```text
AssertionError [ERR_ASSERTION]: The expression evaluated to a falsy value:

  assert(order.total === subtotal(order.items) - order.discount)
```

Testy tells you *why*, with the actual values at the moment of failure:

```text
FAILED: Order A-1003 total is inconsistent
at dist/checkout.js:25:3

assert(order.total === subtotal(order.items) - order.discount)  ❌
    └─ order.total = 120
           └─ order = {id: "A-1003", items: [{sku: "KB-01", name: "Keyboard", price: 89, ...}, {sku: "MS-02", name: "Mouse", price: 25, ...}], total: 120, ...}
    └─ subtotal(order.items) - order.discount = 129
           └─ subtotal(order.items) = 139
                  └─ order.items = [{sku: "KB-01", name: "Keyboard", price: 89, ...}, {sku: "MS-02", name: "Mouse", price: 25, ...}]
                         └─ order = {id: "A-1003", items: [{sku: "KB-01", name: "Keyboard", price: 89, ...}, {sku: "MS-02", name: "Mouse", price: 25, ...}], total: 120, ...}
           └─ order.discount = 10
                  └─ order = {id: "A-1003", items: [{sku: "KB-01", name: "Keyboard", price: 89, ...}, {sku: "MS-02", name: "Mouse", price: 25, ...}], total: 120, ...}

with("id", order.id):
 └─ id = "A-1003"
```

**Highlights**

- **Power-assert diagnostics.** Each sub-expression is recorded as it runs and shown as a tree, or as a numbered step list.
- **Real JavaScript semantics.** Evaluation is lazy: `&&`, `||`, `??` and `a ? b : c` short-circuit, so guard expressions like `user && user.email` behave as they do in plain code. Skipped operands are shown as `(not evaluated)`.
- **Readable messages.** `.msg("Order #{id} ...")` templates are filled from named `.with()` values, and every named value is listed in the report.
- **Mistakes fail the build, not production.** A `#{var}` with no matching `.with()`, or a malformed call, stops the Babel build with a code frame pointing at the line.
- **Production modes per instance.** `fail-fast`, `report-fast` (log and continue), `disabled`, or `erased`, which removes the check from the compiled output entirely.
- **Pluggable output.** Two built-in formatters, ANSI colors that switch off automatically when output is not a terminal, and custom formatters and reporters, for example to send failures to your monitoring.
- **Precise call detection.** Only calls bound to Testy instances are transformed; an unrelated `assert` from another library is left alone.

## Quick start

Run the demo from this repository (requires Node 22 and pnpm 9):

```bash
git clone https://github.com/grokwich/testy.git
cd testy
pnpm install
pnpm demo                        # tree report
pnpm demo --steps                # numbered step list
TESTY_ENV=production pnpm demo   # testy() checks erased, assert() logs and continues
```

`pnpm demo` builds the packages, compiles [`examples/checkout`](examples/checkout) with the Testy CLI, and runs a small checkout flow with four scenarios: three contract violations and one valid order. With `TESTY_ENV=production`, the same source compiles without its `testy()` checks, and the remaining `assert()` reports the inconsistent total without stopping the program.

### Use it in a project

> The packages are not on npm yet. Until they are published, run them from this repository as shown above. The setup below is what a project needs once they are.

```bash
npm install @cmdr-dev/testy
npm install --save-dev @cmdr-dev/testy-babel-plugin
```

Add the plugin to your Babel config:

```json
{
  "plugins": ["@cmdr-dev/testy-babel-plugin"]
}
```

Write a check:

```js
import { assert, testy } from '@cmdr-dev/testy';

export function ship(order) {
    testy(order.weight > 0 && order.weight < 30)
        .msg("Order #{id} must weigh between 0 and 30 kg")
        .with("id", order.id);
    // ...
}
```

No Babel in your build? Compile files with the CLI instead:

```bash
npx testy-cli transform 'src/**/*.js' --output dist
```

## How-to

### Choose `assert` or `testy`

Both work the same way. They differ in what the built-in `production` environment does with them:

| Instance | Use for | Development | `TESTY_ENV=production` |
|---|---|---|---|
| `assert` | invariants that must hold in production | throws on failure | logs the report and continues (`report-fast`) |
| `testy` | development and test-time checks | throws on failure | removed from the build (`erased`) |

### Add a message and named values

```js
assert(account.balance >= amount)
    .msg("Account #{id} cannot cover #{amount}")
    .with("id", account.id)
    .with("amount", amount);
```

Every `#{name}` in the message must have a matching `.with("name", ...)`; otherwise the build fails. Named values also appear in the report.

### Check values you named, with a context arrow

```js
testy(ctx => ctx.items.length <= ctx.limit)
    .msg("Too many items in order #{id}")
    .with("id", order.id)
    .with("items", order.items)
    .with("limit", 3);
```

Inside `ctx => ...`, `ctx.<name>` reads a `.with()` value. Any other identifier refers to the surrounding scope, as usual.

### Write guard expressions

```js
testy(customer && customer.email.includes("@"))
    .msg("A customer with a valid email is required");
```

If `customer` is `null`, the check fails with a normal report. `customer.email` is never evaluated, so nothing crashes.

### Create your own instance

```js
import { createTesty, LogOnlyReporter } from '@cmdr-dev/testy';

// A named instance with its own reporter: failures are logged, never thrown
export const contract = createTesty({ name: 'contract', reporter: LogOnlyReporter });

contract(invoice.lines.length > 0).msg("Invoice #{id} has no lines").with("id", invoice.id);
```

A reporter receives the formatted report and the `ValidationError`, so it can forward failures anywhere:

```js
const monitored = createTesty({
    name: 'monitored',
    reporter: {
        report(formattedMessage, error) {
            metrics.increment('contract_violation');
            logger.error(formattedMessage, { values: error.context });
        }
    }
});
```

### Configure environments and output

```js
import { setTestyEnvironment, overrideTestyConfig } from '@cmdr-dev/testy';

setTestyEnvironment('production');                        // or set TESTY_ENV=production
overrideTestyConfig({ format: { formatter: 'graph' } });  // 'default' (steps) or 'graph' (tree)
overrideTestyConfig({ format: { colors: false } });       // 'auto' (default), true or false
```

Build-time erasure uses the environment of the build: run Babel or `testy-cli` with `TESTY_ENV=production` to remove `testy()` calls from the output. See [configuration](docs/configuration.md) for every option.

### Catch mistakes at build time

```text
src/shipping.js: [testy] Message template variable not found: id
  2 |
  3 | function ship(order) {
> 4 |   testy(order.weight < 30).msg("Order #{id} is too heavy");
    |   ^^^^^^^^^^^^^^^^^^^^^^^^
  5 | }
```

## How it works

```mermaid
flowchart LR
    A["testy(expr)<br/>.msg(...).with(...)"] --> B["Babel plugin<br/>(build time)"]
    B --> C["__testy_validate({ nodes, with, msg })<br/>(your compiled code)"]
    C --> D["Runtime<br/>lazy evaluation"]
    D -->|passes| E[continue]
    D -->|fails| F["ValidationError<br/>+ every sub-expression value"]
    F --> G["Formatter<br/>tree or steps"]
    G --> H["Reporter<br/>throw, log or custom"]
```

At build time, the plugin replaces each Testy chain with a compact description of the expression. Every sub-expression becomes a numbered node: a parent link, its position in the source, and a small evaluator that reads its children's values. For this input:

```js
testy(cart.total >= order.minimum)
  .msg("Cart #{id} is below the minimum")
  .with("id", cart.id);
```

the plugin emits:

```js
__testy_validate({
  testy: {
    code: "cart.total >= order.minimum",
    loc: [3, 6],
    nodes: {
      1: [null, null, (ctx, res) => res[2] >= res[4]],
      2: [1, [0, 10], (ctx, res) => res[3].total],
      3: [2, [0, 4], (ctx, res) => cart],
      4: [1, [14, 13], (ctx, res) => res[5].minimum],
      5: [4, [14, 5], (ctx, res) => order]
    }
  },
  with: [{
    name: "id",
    code: "cart.id",
    loc: [5, 14],
    nodes: {
      6: [null, null, (ctx, res) => res[7].id],
      7: [6, [0, 4], (ctx, res) => cart]
    }
  }],
  msg: { template: "Cart #{id} is below the minimum", loc: [4, 7] },
  instance: testy
});
```

At runtime, only the root node is evaluated directly. `res` is a proxy that evaluates a child the first time it is read and remembers the result, so JavaScript's own operators decide what runs. The values that were recorded are exactly what the report shows. The evaluators are closures in your own code, so there is no `eval` and no source parsing at runtime.

The pipeline is split into six layers with typed hand-offs between them (TestyAST → expression nodes → TestyTarget → generated code → runtime results); [architecture](docs/architecture.md) walks one call through all of them.

## Project at a glance

| | |
|---|---|
| Language | TypeScript (strict), ES modules |
| Packages | 8 workspace packages plus a runnable example, built with pnpm workspaces and Turborepo |
| Size | about 4,200 lines of source and 4,200 lines of tests |
| Tests | 230 vitest tests: unit tests per layer, plus end-to-end tests that compile and execute real code |
| Tooling | ESLint (typescript-eslint), Node 22 pinned through `.nvmrc` and pnpm |

| Package | Role |
|---|---|
| `@cmdr-dev/testy` | Public entry point: `assert`, `testy`, `createTesty`, configuration |
| `@cmdr-dev/testy-babel-plugin` | Compiler: call detection, parsing, node generation, code generation |
| `@cmdr-dev/testy-runtime` | Lazy evaluation, formatters, reporters |
| `@cmdr-dev/testy-cli` | `testy-cli transform`, `config init`, `info` |
| `@cmdr-dev/testy-core` | Shared types, DSL fallback, error classes |
| `@cmdr-dev/testy-shared` | Configuration, environments, logging, colors |
| `test-utils`, `test-integration` | Test helpers and end-to-end suites (private) |

## Documentation

| Document | What it covers |
|---|---|
| [Guide](docs/guide.md) | Using Testy: the DSL, instances, recipes, troubleshooting |
| [Configuration](docs/configuration.md) | Modes, environments, output, Babel and CLI options |
| [Failure output](docs/failure-output.md) | Reading and customizing reports |
| [Runtime](docs/runtime.md) | Evaluation, short-circuiting, modes and reporters in detail |
| [TestyScript format](docs/testyscript-format.md) | The compiled representation, with examples |
| [Architecture](docs/architecture.md) | The six layers, design decisions, extension points |
| [Contributing](docs/contributing.md) | Setup, conventions, testing strategy |

## Development

```bash
pnpm install
pnpm build       # build all packages (Turborepo)
pnpm test        # run every test suite
pnpm lint        # ESLint across the workspace
pnpm demo        # build and run the checkout example
```

See [contributing](docs/contributing.md) for the repository layout and how to add an expression type, a formatter or a test.

## Status and roadmap

Testy is a working prototype. Everything described above is implemented and tested. Planned:

- Publishing the packages to npm
- Enforcing `.throws()` (it is parsed, but not yet checked at runtime)
- Array, object and `await` expressions inside checks
- Loading a project config file (`testy.config.*`) automatically

## License

[MIT](LICENSE)
