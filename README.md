# Testy

**Assertions that explain themselves.** Testy is a design-by-contract library for TypeScript and JavaScript. You write ordinary boolean expressions, and a Babel plugin compiles each one so that a failed check reports the value of every sub-expression, not just `false`.

<p>
  <img src="https://img.shields.io/badge/TypeScript-5-3178c6?logo=typescript&amp;logoColor=white" alt="TypeScript">
  <img src="https://img.shields.io/badge/Node-22-339933?logo=node.js&amp;logoColor=white" alt="Node">
  <img src="https://img.shields.io/badge/Babel-plugin-f9dc3e?logo=babel&amp;logoColor=black" alt="Babel plugin">
  <img src="https://img.shields.io/badge/tests-vitest-6e9f18?logo=vitest&amp;logoColor=white" alt="Tests">
  <img src="https://img.shields.io/badge/license-MIT-blue" alt="License: MIT">
  <img src="https://img.shields.io/badge/status-experimental-orange" alt="Status: experimental">
</p>

> **Experimental.** Testy has not yet had enough real-world use to be relied on in production. Everything documented here is implemented, and the full test suite passes cleanly, but expect rough edges. See [Status and roadmap](#status-and-roadmap).

### Hello, world

```js
import { testy } from '@grokwich/testy';

const greeting = "Hello";
const name = "World";

testy(greeting + ", " + name === "Hello, Testy");
```

Compile it with the Babel plugin (or `testy-cli transform`, see [Quick start](#quick-start)) and run it with `TESTY_ENV=local`, the built-in environment that selects the tree view. The uncaught error shows every sub-expression and its value (Node output, trimmed):

```text
ValidationError: Test validation failed

FAILED: Test validation failed
at hello.js:6:1

testy(greeting + ", " + name === "Hello, Testy")  ❌
    └─ greeting + ", " + name = "Hello, World"
           └─ greeting + ", " = "Hello, "
                  └─ greeting = "Hello"
           └─ name = "World"

    at hello.js:6:1
```

Without `TESTY_ENV=local`, the same report is printed as a numbered step list.

### A real-world check

The hello world used a bare expression. Two optional calls turn a failure into a report someone else can act on:

- **`.msg(template)`** sets the headline of the report, the `FAILED:` line. It must be a string literal; values go in through `#{name}` placeholders.
- **`.with(name, value)`** names a value. It fills the matching `#{name}` in the message, gets its own section in the report, and is available as `ctx.name` in a [context arrow](#check-values-you-named-with-a-context-arrow).

Why `.with()` instead of a template literal like `` `Coupon ${coupon.code}` ``? The message is checked at build time: the Babel plugin reads the template and fails the build if a `#{name}` has no matching `.with()`, so a broken message never ships. And each `.with()` value is compiled like the check itself, so the report shows the code that produced it (`with("max", MAX_DISCOUNT * 100 + "%")`) next to its value. `.with()` values are evaluated on every call, before the check, so keep them cheap.

```js
testy(coupon.percent > 0 && coupon.percent <= MAX_DISCOUNT)
    .msg("Coupon #{code} must be between 0% and #{max}")
    .with("code", coupon.code)
    .with("max", MAX_DISCOUNT * 100 + "%");
```

This is the checkout example in [`examples/checkout`](examples/checkout), run with `pnpm demo`, which uses the tree view:

<p align="center">
  <img src="docs/images/failure-report.svg" alt="Testy failure report: every sub-expression of the failed check with its value, a skipped operand marked as not evaluated" width="640">
</p>

Every failure answers *which part* was wrong and *what the values were*: the right-hand comparison failed because `coupon.percent` was `0.6`. In the second check, `customer` was `null`, so the right side of `&&` was never run, exactly as in JavaScript, and the report says so instead of crashing.

---

## Contents

- [Why I built Testy](#why-i-built-testy)
- [Why Testy](#why-testy)
- [Quick start](#quick-start)
- [How-to](#how-to)
- [How it works](#how-it-works)
- [Project at a glance](#project-at-a-glance)
- [Documentation](#documentation)
- [Development](#development)
- [Status and roadmap](#status-and-roadmap)
- [Acknowledgments](#acknowledgments)
- [License](#license)

## Why I built Testy

I'm a big supporter of the **Fail Fast** philosophy, as described in Jim Shore's article [*Fail Fast*](https://martinfowler.com/ieeeSoftware/failFast.pdf). A system that fails immediately and visibly, at the point where an assumption breaks, is far easier to debug and far more trustworthy than one that carries on with bad data and fails somewhere else, later, for reasons nobody can reconstruct. The catch is that a fail-fast check is only as useful as the message it leaves behind: a bare `assertion failed` sends you back to the debugger.

Testy is intended to be a simple library that makes these principles cheap to apply: write the expectation as a plain expression, and let a failure explain itself. That is why `fail-fast` is Testy's default mode, and why every failure reports the value of each sub-expression.

Whether assertions belong in production is a long-running debate. Groovy's power assert is always on; Java's `assert` is disabled at runtime unless the JVM is started with `-ea`. The most common objection is cost: evaluating checks on every call in production. Testy's answer is to let each check choose. `assert()` is always on: it runs in every environment, production included, for the contracts you never want to stop enforcing. `testy()` runs only outside production: a production build removes the `testy(...)` call from the compiled code, so it has zero runtime cost there.

When I started working with Claude 3, Testy grew into two things at once: a power-assert library for JavaScript and TypeScript, and a training project for working with coding agents. The agent is held to the same standard as the library: every example in these docs is generated from a real run, and nothing is committed without the lib testing green.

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
- **Always-on or zero-cost: you choose per check.** `assert()` runs in every environment, development, test and production alike; `testy()` runs everywhere except production, and is removed from production builds entirely, so it costs nothing there. This settles the usual objection to production assertions (see [below](#choose-assert-every-environment-production-included-or-testy-non-production-only)).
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
npm install @grokwich/testy
npm install --save-dev @grokwich/testy-babel-plugin
```

Add the plugin to your Babel config:

```json
{
  "plugins": ["@grokwich/testy-babel-plugin"]
}
```

Write a check:

```js
import { assert, testy } from '@grokwich/testy';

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

### Choose `assert` (every environment, production included) or `testy` (non-production only)

Should assertions run in production? Groovy says yes (power asserts are always on); Java says no by default (`assert` is skipped unless the JVM runs with `-ea`), mostly because of the cost of evaluating checks on every call. Testy does not force one answer: it ships two ready-made instances. They are written the same way and behave the same way in development, where both fail fast; they differ in production:

| Instance | Use for | Development | `TESTY_ENV=production` |
|---|---|---|---|
| `assert` | **always-on** contracts: runs in every environment, production included | throws on failure | stays in the build; a failure logs the full report and execution continues (`report-fast`) |
| `testy` | **non-production** checks: runs in development, test and other environments, never in production | throws on failure | the call is physically removed from the compiled code (`erased`): zero production cost |

The mode comes from the active environment, chosen with `TESTY_ENV` or `setTestyEnvironment()` (see [configuration](docs/configuration.md)).

```js
import { assert, testy } from '@grokwich/testy';

export function withdraw(account, amount) {
  assert(account.balance >= amount)
    .msg("Account #{id} cannot cover #{amount}")
    .with("id", account.id)
    .with("amount", amount);

  testy(amount % 5 === 0).msg("Amounts are multiples of 5");

  account.balance -= amount;
}
```

The Babel plugin compiles each chain into a call to the runtime. What it emits depends on the build environment. Condensed (`…` stands for the generated node table, shown in full below):

**Development build** (`TESTY_ENV` not set): both checks are compiled and evaluated.

```js
export function withdraw(account, amount) {
  __testy_validate({ testy: { code: "account.balance >= amount", … }, …, instance: assert });
  __testy_validate({ testy: { code: "amount % 5 === 0", … }, …, instance: testy });
  account.balance -= amount;
}
```

**Production build** (`TESTY_ENV=production`): the `assert(...)` check stays; the `testy(...)` call is gone from the output, so there is nothing left to evaluate.

```js
export function withdraw(account, amount) {
  __testy_validate({ testy: { code: "account.balance >= amount", … }, …, instance: assert });
  account.balance -= amount;
}
```

As a diff from the development build to the production build:

```diff
 export function withdraw(account, amount) {
   __testy_validate({ testy: { code: "account.balance >= amount", … }, …, instance: assert });
-  __testy_validate({ testy: { code: "amount % 5 === 0", … }, …, instance: testy });
   account.balance -= amount;
 }
```

<details>
<summary>Full production output</summary>

```js
import { __testy_validate } from "@grokwich/testy-runtime";
import { assert, testy } from '@grokwich/testy';
export function withdraw(account, amount) {
  __testy_validate({
    testy: {
      code: "account.balance >= amount",
      loc: [4, 9],
      nodes: {
        1: [null, null, (ctx, res) => res[2] >= res[4]],
        2: [1, [0, 15], (ctx, res) => res[3].balance],
        3: [2, [0, 7], (ctx, res) => account],
        4: [1, [19, 6], (ctx, res) => amount]
      }
    },
    with: [{
      name: "id",
      code: "account.id",
      loc: [6, 16],
      nodes: {
        5: [null, null, (ctx, res) => res[6].id],
        6: [5, [0, 7], (ctx, res) => account]
      }
    }, {
      name: "amount",
      code: "amount",
      loc: [7, 20],
      nodes: {
        7: [null, null, (ctx, res) => amount]
      }
    }],
    msg: {
      template: "Account #{id} cannot cover #{amount}",
      loc: [5, 9]
    },
    instance: assert
  });
  account.balance -= amount;
}
```

</details>

In production, `withdraw({ id: "AC-7", balance: 40 }, 52)` logs the report and keeps going:

```text
FAILED: Account AC-7 cannot cover 52
at src/bank.js:5:3

assert(account.balance >= amount):
1. account.balance >= amount → false ✗
2. account.balance → 40
3. account → {id: "AC-7", balance: 40}
4. amount → 52

with("id", account.id):
1. account.id → "AC-7"
2. account → {id: "AC-7", balance: 40}

with("amount", amount):
1. amount → 52
```

To fail fast in production too, create your own instance with a reporter that throws, `createTesty({ name: 'contract', reporter: FailFastReporter })`, or one that alerts your monitoring (see [Create your own instance](#create-your-own-instance)).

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
import { createTesty, LogOnlyReporter } from '@grokwich/testy';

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
import { setTestyEnvironment, overrideTestyConfig } from '@grokwich/testy';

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
| `@grokwich/testy` | Public entry point: `assert`, `testy`, `createTesty`, configuration |
| `@grokwich/testy-babel-plugin` | Compiler: call detection, parsing, node generation, code generation |
| `@grokwich/testy-runtime` | Lazy evaluation, formatters, reporters |
| `@grokwich/testy-cli` | `testy-cli transform`, `config init`, `info` |
| `@grokwich/testy-core` | Shared types, DSL fallback, error classes |
| `@grokwich/testy-shared` | Configuration, environments, logging, colors |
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

Testy is **experimental**. Everything described above is implemented, and the full test suite (230+ tests across every layer, including end-to-end tests that compile and run real code) passes cleanly. It has not yet had enough real-world use to be considered production-ready: try it, but evaluate it before relying on it in production. Planned:

- Publishing the packages to npm
- Enforcing `.throws()` (it is parsed, but not yet checked at runtime)
- Array, object and `await` expressions inside checks
- Loading a project config file (`testy.config.*`) automatically

## Acknowledgments

- **Fail Fast.** Jim Shore's [*Fail Fast*](https://martinfowler.com/ieeeSoftware/failFast.pdf) (IEEE Software, 2004) is the philosophy behind Testy's default mode: stop at the first broken assumption, and say exactly what broke.
- **Groovy Power Asserts.** The idea of an assertion that prints the value of every sub-expression comes from Groovy's [power assert](https://zetcode.com/groovy/assert/), which makes a failed `assert` explain itself.
- **Design by Contract.** Bertrand Meyer's [Design by Contract](https://en.wikipedia.org/wiki/Design_by_contract) is the foundation for using runtime assertions to enforce formal expectations (preconditions, postconditions and invariants) as a way to improve software quality and correctness.

## License

[MIT](LICENSE). Feel free to fork it and make it your own. There is no obligation to send pull requests back.
