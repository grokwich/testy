# Contributing to Testy

This guide covers how to set up the repository, the commands you run day to day, how the code is organized, the conventions the code follows, how it is tested, and how to carry a change through every layer. For what Testy does and how it works, start with [../README.md](../README.md), [guide.md](./guide.md) and [architecture.md](./architecture.md).

## Prerequisites and setup

| Tool | Version | Where it is set |
| --- | --- | --- |
| Node.js | exactly `22.17.1` | `.nvmrc`, and `use-node-version=22.17.1` / `node-version=22.17.1` in `.npmrc` |
| Node.js (minimum) | `>=22.0.0` | `engines.node` in the root `package.json` |
| pnpm | `9.1.2` (minimum `>=9.0.0`) | `packageManager` and `engines.pnpm` in the root `package.json` |

`.npmrc` sets `engine-strict=true`, so installs fail on a Node or pnpm version outside the `engines` range. Because of `use-node-version`, pnpm downloads and uses Node 22.17.1 for scripts it runs, regardless of the Node on your `PATH`. Run `nvm use` (or your version manager's equivalent) if you also want plain `node` to match.

```bash
nvm use                 # Node 22.17.1 from .nvmrc
corepack enable         # gives you the pnpm version pinned in packageManager
pnpm install
pnpm build              # compiles every package to dist/
pnpm test               # builds as needed, then runs every package's tests
```

Other `.npmrc` settings: `auto-install-peers=true`, `strict-peer-dependencies=false`, `dedupe-peer-dependencies=true`, `shared-workspace-lockfile=true`, `save-workspace-protocol=rolling`, `resolution-mode=highest`.

## Everyday commands

### Root scripts

Run these from the repository root. The first five go through turbo, which runs the script of the same name in every package that defines it.

| Command | What it does |
| --- | --- |
| `pnpm build` | `turbo run build`. Each package runs `tsc -b` (cli also marks `bin/testy-cli.js` executable). |
| `pnpm test` | `turbo run test`. Each package runs `vitest run` (single run, no watch). |
| `pnpm test:coverage` | `turbo run test:coverage`. `vitest run --coverage` with the v8 provider, in every package except cli. |
| `pnpm lint` | `turbo run lint`. Each package runs `eslint src` against the root `eslint.config.js`. |
| `pnpm clean` | `turbo run clean`, then deletes `packages/*/tsconfig.tsbuildinfo`. |
| `pnpm clean:node` | Deletes all `node_modules` directories. |
| `pnpm clean:turbo` | Deletes all `.turbo` cache directories. |
| `pnpm clean:mess` | Runs `scripts/clean-generated.cjs`, which deletes stray `.js`, `.js.map`, `.d.ts` and `.d.ts.map` files emitted next to `.ts` sources. |
| `pnpm demo` | Builds everything, then runs the checkout example (`examples/checkout`). `pnpm demo --steps` uses the step-list formatter instead of the tree. |
| `pnpm cloc` | Counts lines of code with `npx cloc`. |

### Turbo pipeline

`turbo.json` defines these tasks:

- `build` depends on `^build` (dependencies build first) and caches `dist/**`.
- `test` depends on the package's own `build`, which in turn builds its dependencies. Its cache inputs are `src/**/*.ts(x)` and `test/**/*.ts(x)`, and it caches `coverage/**`.
- `lint` has no outputs; `clean` and `dev` are uncached. No package defines a `dev` script yet.

Cross-package imports resolve through each package's `exports` to `dist/index.js`, not to `src`. If you run vitest directly in one package after changing another package, build first (`pnpm build`) or the test will see stale code. Turbo handles this for you when you go through `pnpm test`.

### Per-package scripts

Every package under `packages/` has `build`, `test`, `clean` and `lint`. The example package has only `demo`, so turbo tasks skip it. The extra scripts differ by package:

| Script | Packages | Runs |
| --- | --- | --- |
| `test:watch` | core, shared, testy, test-utils, cli | `vitest` (watch mode) |
| `test:coverage` | all except cli | `vitest run --coverage` |
| `test:gen` | babel-plugin | `vitest layer5/testy-script-generator.test.ts` (watch) |
| `test:minimal` | test-integration | the `minimal DSL transform result` test in `integration.test.ts` |

Run a single package, file or test with `--filter`:

```bash
pnpm --filter @cmdr-dev/testy-babel-plugin test
pnpm --filter @cmdr-dev/testy-core test:watch
pnpm --filter @cmdr-dev/testy-test-integration exec vitest run src/regressions.test.ts
pnpm --filter @cmdr-dev/testy-test-integration exec vitest run -t "short-circuit"
```

## Repository layout

```
.
├── package.json            # testy-monorepo (private): turbo-driven scripts, engines, packageManager
├── pnpm-workspace.yaml     # packages/* and examples/*
├── turbo.json              # task pipeline
├── tsconfig.base.json      # shared compiler options and @cmdr-dev/* path mappings
├── tsconfig.json           # solution file with project references
├── eslint.config.js        # ESLint flat config (typescript-eslint)
├── deps.dot                # package dependency graph (Graphviz)
├── .nvmrc / .npmrc         # Node pin and pnpm settings
├── scripts/clean-generated.cjs
├── docs/
├── examples/
│   └── checkout/           # runnable demo; src/: main.js, checkout.js
└── packages/
    ├── shared/             # src/: logger.ts, config.ts, default-config.ts, color-utils.ts
    ├── core/               # src/layer1/: types.ts, errors.ts, constants.ts, testy-dsl.ts; src/tests/
    ├── babel-plugin/       # src/layer2/ .. src/layer5/, src/utils/test-helpers.ts, src/index.ts
    ├── runtime/            # src/layer6/: validation.ts, reporters.ts, *-formatter.ts, format-utils.ts
    ├── testy/              # src/: index.ts (re-exports), defaults.ts (assert, testy)
    ├── cli/                # bin/testy-cli.js; src/: cli.ts, transform.ts, config-generator.ts
    ├── test-utils/         # src/: babel-utils.ts, logger-spy.ts, ansi-utils.ts
    └── test-integration/   # src/: *.test.ts, formatter/, fixtures/, test helpers
```

The babel-plugin layers map to the pipeline described in [architecture.md](./architecture.md):

- `layer2/`: finding Testy calls (`ast-finder.ts`) and parsing the DSL chain into a `TestyAST` (`babel-to-testy-ast.ts`)
- `layer3/`: expression node generation (`expr-generator.ts`, `ExprNodeGenerator`)
- `layer4/`: `TestyTarget` assembly and validation (`target-builder.ts`, `target-validator.ts`, `error-handling.ts`)
- `layer5/`: `TestyScript` and evaluator code generation (`testy-script-generator.ts`) and the Babel visitor (`plugin.ts`)

Layer 6 is the runtime package (`__testy_validate`, formatters, reporters); see [runtime.md](./runtime.md). The generated format is described in [testyscript-format.md](./testyscript-format.md).

## Package roles and publishing intent

| Package | `private` | Role |
| --- | --- | --- |
| `@cmdr-dev/testy` | no | The package users install. Default `assert` and `testy` instances, `createTesty()`, core types, and re-exports of runtime and shared. |
| `@cmdr-dev/testy-babel-plugin` | no | User-facing build-time plugin (dev dependency). Peer dependency on `@babel/core ^7`. |
| `@cmdr-dev/testy-cli` | no | User-facing, optional. Bins `testy-cli` and `testy`; publishes `dist` and `bin`. |
| `@cmdr-dev/testy-runtime` | no | Internal, installed through `@cmdr-dev/testy`. Transformed code imports `__testy_validate` from it, so it must be resolvable from user code. |
| `@cmdr-dev/testy-core` | no | Internal: Layer 1 types, errors, constants, `createTesty()`. |
| `@cmdr-dev/testy-shared` | no | Internal: logger, configuration, color helpers. Re-exported by `@cmdr-dev/testy`. |
| `@cmdr-dev/testy-test-utils` | yes | Test helpers. Not published. |
| `@cmdr-dev/testy-test-integration` | yes | Cross-package tests. Not published. |
| `@cmdr-dev/testy-example-checkout` | yes | Runnable demo in `examples/checkout`. Its `demo` script compiles `src/` with `testy-cli transform 'src/**/*.js' --output dist --overwrite` and runs `node dist/main.js`. Not published. |

Users are documented against the three user-facing packages only. Internal packages may be published as dependencies but are not documented for end users; keep anything users need re-exported from `@cmdr-dev/testy`.

## Dependency graph

Internal dependencies, from `dependencies` and `devDependencies` in `packages/*/package.json` (identical to `deps.dot`), plus the example package, which `deps.dot` does not include. Dashed edges are dev-only.

```mermaid
graph TD
    testy --> core
    testy --> runtime
    testy --> shared
    babel-plugin --> core
    babel-plugin --> shared
    babel-plugin -.-> runtime
    babel-plugin -.-> test-utils
    cli --> babel-plugin
    cli --> shared
    runtime --> core
    runtime --> shared
    core --> shared
    test-utils --> shared
    test-integration -.-> babel-plugin
    test-integration -.-> core
    test-integration -.-> runtime
    test-integration -.-> shared
    test-integration -.-> test-utils
    example-checkout --> testy
    example-checkout --> runtime
    example-checkout --> shared
    example-checkout -.-> cli
```

`shared` has no internal dependencies (only `chalk`). The babel-plugin does not depend on the runtime at build time; it only emits an import of it into transformed code. When you add or remove an internal dependency, update `package.json`, `deps.dot` and this graph together.

## Coding conventions

### Language and modules

- TypeScript with `strict: true`, `module` and `moduleResolution` `Node16`, target `ES2022` (`tsconfig.base.json`). Each package's `tsconfig.json` extends it.
- All packages are ESM. Relative imports must use the `.js` suffix even though the source is `.ts`, for example `import { evalTransformedJSCode } from './eval-transformed-code.js'`. Node16 resolution requires it.
- Import other packages by name (`@cmdr-dev/testy-core`), never by relative path into another package's `src`.

### Naming

- PascalCase for classes, interfaces and type aliases; camelCase for functions and variables; UPPER_SNAKE_CASE for constants.
- Error classes end in `Error`. Functions start with a verb (`generateNodes`, `compileTestyAST`). Booleans start with `is`, `has` or `should`.
- Use the domain terms consistently: a TestyAST is the parsed DSL chain, a `TestyTarget` is the build-time form, a `TestyScript` is the compact runtime form passed to `__testy_validate`.
- Runtime helpers that end up in user code are prefixed `__testy_`.

### Errors

All errors live in `packages/core/src/layer1/errors.ts` and extend `TestyError`, which carries an error code from `ErrorCodes`:

- `UserError` (abstract): the user wrote something wrong. Subclasses: `DslSyntaxError`, `ExpressionSyntaxError`, `ContextError`.
- `InternalError` (abstract): a bug in Testy. Subclasses: `UnexpectedError`, `NodeEvaluationError`, `TransformationError`, `ContextEvaluationError`, `BadValidationExpressionError`.
- `ValidationError` is neither: it means an invariant failed, and extends `TestyError` directly.

Pick the class by who has to fix the problem. In the plugin, any error thrown while transforming a Testy call is rethrown as `path.buildCodeFrameError('[testy] ...')`, so the build fails with a code frame pointing at the call. When wrapping a foreign error, rethrow a `TestyError` unchanged and wrap anything else, passing the original as `cause`.

### Logging

Use the shared logger, not `console`:

```typescript
import { getLogger } from '@cmdr-dev/testy-shared';

const logger = getLogger('babel-plugin:target-builder');
logger.debug('Building target', { id });
```

Logger names follow `package:module`. The default level is `warn`, so library internals stay quiet in user applications and test runs. Set `TESTY_LOG_LEVEL` (`debug`, `info`, `warn` or `error`) to change it:

```bash
TESTY_LOG_LEVEL=debug pnpm --filter @cmdr-dev/testy-babel-plugin test
```

The CLI is the one place that prints directly to the console, because that output is its user interface.

### Linting and `any`

`eslint.config.js` applies `@eslint/js` recommended and `typescript-eslint` recommended, with these project choices:

- `@typescript-eslint/no-explicit-any` is off everywhere. Babel AST nodes and arbitrary user values flow through most of the pipeline; moving them to `unknown` is a planned refactor, not a lint fix. Prefer precise types or `unknown` in new code anyway, and do not spread `any` into public APIs.
- Unused variables are errors, except names prefixed with `_` (arguments, variables and caught errors).
- In tests, `test-utils` and `test-integration`: unused arguments and caught errors are allowed, unused expressions are allowed, and control characters in regexes (ANSI matching) are allowed.
- In `test-integration/src/fixtures/`: constant conditions, `require` and unused variables are allowed, since fixtures are sample transform inputs.

Run `pnpm lint` before sending a change. There is no CI configuration in the repository, so lint and tests are only run locally.

## Testing strategy

All tests use vitest and match `src/**/*.test.ts` (cli uses vitest's default include). Unit tests sit next to the code they test; cross-package tests live in `@cmdr-dev/testy-test-integration`. No coverage thresholds are configured.

### What each package's tests cover

| Package | Test files | Covers |
| --- | --- | --- |
| shared | `config.test.ts`, `logger.test.ts`, `color-utils.test.ts` | configuration merging and overrides, log levels and `TESTY_LOG_LEVEL`, conditional colors |
| core | `tests/L1-types.test.ts` | Layer 1 types and structures |
| babel-plugin | `layer2/dsl-parser.test.ts` | DSL chain to TestyAST, argument errors |
| | `layer2/call-matching.test.ts` | exact (never substring) module and function name matching |
| | `layer3/expr-generator.test.ts` | node trees, pre-order IDs, parents, `nodeType` and `meta` |
| | `layer4/target-builder.test.ts` | `TestyTarget` assembly, message template validation |
| | `layer5/testy-script-generator.test.ts` | generated `TestyScript` AST: `[parent, loc, eval]` tuples, no debug metadata |
| | `layer5/build-errors.test.ts` | usage errors fail the build with a code frame |
| runtime | `layer6/validation.test.ts` | `__testy_validate` with hand-written `TestyScript` objects |
| testy | `index.test.ts` | the public entry point and default instances |
| cli | `transform.test.ts` | file transformation through the plugin |
| test-utils | `logger-spy.test.ts` | the log spy helpers |
| test-integration | see below | transform and runtime together |

### Layer-by-layer approach

Each layer is tested with inputs built by hand for that layer, so a failure points at one layer:

1. Layer 2: parse a snippet with `findFirstCallExpression(source)` and pass the path to `babelToTestyAST`.
2. Layer 3: call `new ExprNodeGenerator().generateNodes('x > 5')` and assert on `nodes` and `rootId`.
3. Layer 4: build a TestyAST literal and call `compileTestyAST(testyAST)` or `buildTestyTarget(testyAST, nodes, withNodes)`.
4. Layer 5: pass a `TestyTarget` to `targetToScriptAST()` or `generateValidateCall()` and inspect the Babel AST (or its generated code).
5. Layer 6: call `__testy_validate(script, context)` with a hand-written `TestyScript`.
6. End to end: transform real DSL source with the plugin and execute it (next section).

Call detection (`isTestyCall`: imports, factories, configured patterns) needs real Babel scopes, so it is tested in `test-integration/src/ast-finder.test.ts` with `parseSync` and `traverse` rather than in the babel-plugin package.

### End-to-end helpers (test-integration)

`src/validation-testing.ts` transforms a DSL snippet with the real Babel plugin (CommonJS output, no runtime import) and executes it:

- `expectTransformEvalToSucceed(source, context?)` runs the code and fails the test if anything throws.
- `expectTransformEvalToThrowValidationError(source, context?)` runs the code and returns the thrown `ValidationError`. It rethrows any other error and throws if the code succeeds.

`src/eval-transformed-code.ts` exports `evalTransformedJSCode(code, options)`, which executes already transformed code in a `node:vm` context with `__testy_validate` provided. Options: `context`, `dependencies` (values for a mock `require`), `stripModuleSyntax`, `customRequire`.

```typescript
import { expectTransformEvalToThrowValidationError } from './validation-testing.js';

it('reports with() values in the message', () => {
    const error = expectTransformEvalToThrowValidationError(`
        const user = { age: 16 };
        testy(user.age >= 18).msg('Age #{age} is too low').with('age', user.age);
    `);
    expect(error.message).toBe('Age 16 is too low');
    expect(error.context).toEqual({ age: 16 });
});
```

The test files in the package:

| File | Covers |
| --- | --- |
| `integration.test.ts` | plugin output for fixture files and complete DSL chains |
| `end-to-end.test.ts` | transform, execute as CommonJS, validate |
| `vm-execution.test.ts` | executing transformed code in `vm` |
| `ast-finder.test.ts` | detection of Testy calls and bindings |
| `context-arrow.test.ts` | `ctx => ...` predicates and `with()` values |
| `short-circuit.test.ts` | `&&`, `\|\|`, `??`, `?:` skipping operands; `(not evaluated)` in output |
| `runtime-config.test.ts` | modes, per-instance formatter and reporter, build-time erasure |
| `regressions.test.ts` | fixed transform and runtime bugs |
| `formatter/default-formatter-v2.test.ts` | `DefaultFormatter` output |
| `formatter/graph-formatter-v2.test.ts` | `GraphFormatter` output and colors |

Fixtures in `src/fixtures/` are DSL sample inputs: `minimal.ts`, `simple.ts`, `testies.ts` and `validation-tests-cjs.cjs`. Most tests inline their source as a string instead; add a fixture only when a test needs a whole file (imports, module format).

### test-utils helpers

`@cmdr-dev/testy-test-utils` exports:

- Babel: `parseJavascript`, `findFirstCallExpression`, `findCallExpression`, `testyCallPredicate`
- Logging: `createLogSpies`, `withLogSpies(spies => { ... })` for asserting on log output
- ANSI: `stripAnsi`, `hasAnsiColors`, `extractAnsiCodes`

The babel-plugin package also has `src/utils/test-helpers.ts` with `createExprNode()` for building `ExprNode` values in unit tests.

### Colors in tests

The default `format.colors` is `'auto'`, which disables colors when output is not a TTY (turbo, pipes, CI). Tests must not depend on that detection. Set the value explicitly and reset it:

```typescript
import { overrideTestyConfig, resetConfig } from '@cmdr-dev/testy-shared';

beforeEach(() => {
    resetConfig();
    overrideTestyConfig({ format: { colors: false } });
});
```

Use `colors: true` in tests that assert on color, and check with `hasAnsiColors` or `extractAnsiCodes`. Compare text with `stripAnsi` when the color state does not matter. Configuration is described in [configuration.md](./configuration.md).

### Adding a regression test

1. Reproduce the bug as a DSL snippet.
2. If it involves both transform and runtime, add an `it(...)` to `packages/test-integration/src/regressions.test.ts`. Assert both sides where possible: the case that must fail with `expectTransformEvalToThrowValidationError` and the case that must pass with `expectTransformEvalToSucceed`. A comment stating the old behavior helps reviewers.
3. If it is confined to one layer, add the test to that layer's test file instead (for example a node tree bug goes in `layer3/expr-generator.test.ts`).
4. Confirm the test fails before the fix and passes after it:

```bash
pnpm build && pnpm --filter @cmdr-dev/testy-test-integration exec vitest run src/regressions.test.ts
```

## Keeping the docs accurate

The examples in the docs (transformed code, `TestyScript` objects, formatter output, CLI output) are copied from real output, not written by hand. When a change alters output, regenerate the affected examples:

- Transformed code: build, then run the CLI on a sample file.

  ```bash
  pnpm build
  node packages/cli/bin/testy-cli.js transform example.js -o out
  ```

  The file must import `testy` or `assert` (for example from `@cmdr-dev/testy`) for the CLI to detect the calls.
- Formatter output: the formatter tests print example output to the console (look for the `console.log` blocks in `formatter/*-v2.test.ts`). For a specific example, add a temporary test in `packages/test-integration/src/` that calls `expectTransformEvalToThrowValidationError(source)` and logs `DefaultFormatter.format(error)` or `GraphFormatter.format(error)` with `colors: false`, run it with `exec vitest run <file>`, copy the output, and delete the file.
- Runtime messages and error text: copy from a failing run, do not retype.

When you rename an API, option, file or script, search `docs/` and the package READMEs for the old name. The documentation set is [guide.md](./guide.md), [configuration.md](./configuration.md), [failure-output.md](./failure-output.md), [architecture.md](./architecture.md), [runtime.md](./runtime.md), [testyscript-format.md](./testyscript-format.md) and this file. Mark anything designed but not built as planned rather than describing it as present.

## Making a change end to end

### Example: supporting a new expression type

Suppose Testy should support an expression type it does not handle yet. The change touches every layer that knows about node types:

1. **Layer 3, node generation** (`packages/babel-plugin/src/layer3/expr-generator.ts`):
   - `processChildren` decides which sub-expressions become child nodes.
   - `nodeToString` produces the node's `code` text.
   - `extractNodeMetadata` records what the evaluator will need (operator, property name, and so on) in `meta`.
   Add tests to `layer3/expr-generator.test.ts` for the node tree, IDs, parents and `meta`.
2. **Layer 5, evaluator generation** (`packages/babel-plugin/src/layer5/testy-script-generator.ts`): add a branch in `generateEvaluatorFunction` that builds the `(ctx, res) => ...` arrow from `nodeType` and `meta`, reading children through `res[id]`. Unhandled node types fall through to an evaluator that throws `Unsupported expression: ...`, so a missing branch shows up at runtime, not at build time. Keep evaluation lazy: read a child only on the path where JavaScript would evaluate it, so short-circuiting is preserved. Add tests to `layer5/testy-script-generator.test.ts`.
3. **Layer 4** usually needs no change, unless the new type affects template or `with()` validation (`target-builder.ts`, `target-validator.ts`).
4. **Formatters** (`packages/runtime/src/layer6/default-formatter.ts`, `graph-formatter.ts`, `format-utils.ts`): check how the new node appears in step-by-step and tree output, including when it is skipped (`(not evaluated)`) how its value is shown by `formatValue`, and whether `isLiteralStep` should treat it as a literal (both formatters leave literal nodes out of their output).
5. **End-to-end tests** in test-integration: a passing and a failing case with the helpers above, plus formatter assertions if the output is new. Add a short-circuit case if the type can skip operands.
6. **Docs**: update the list of supported expressions and any affected examples in [testyscript-format.md](./testyscript-format.md), [failure-output.md](./failure-output.md) and [guide.md](./guide.md), regenerating output as described above.

### Checklist for any change

- The change is in the layer that owns the behavior; see [architecture.md](./architecture.md).
- New errors use the right base class (`UserError` or `InternalError`) and a code from `ErrorCodes`.
- New logging goes through `getLogger` with a `package:module` name.
- Relative imports use `.js` suffixes.
- Unit tests for the layer, plus an end-to-end test if behavior visible to users changed.
- Internal dependency changes are reflected in `package.json`, `deps.dot` and the graph above.
- `pnpm build`, `pnpm test` and `pnpm lint` pass.
- Docs updated, with output examples regenerated.
