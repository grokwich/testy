# Testy Configuration Reference

This is the complete reference for configuring Testy: runtime settings, environments, per-instance options, Babel plugin call recognition and options, the CLI, and logging. For a task-oriented introduction, start with the [user guide](./guide.md).

Contents:

- [Where configuration comes from](#where-configuration-comes-from)
- [Schema and defaults](#schema-and-defaults)
- [Runtime settings](#runtime-settings)
- [Environments](#environments)
- [Per-instance configuration](#per-instance-configuration)
- [Configuration API](#configuration-api)
- [Build time vs runtime](#build-time-vs-runtime)
- [Call recognition](#call-recognition)
- [Babel plugin options](#babel-plugin-options)
- [CLI](#cli)
- [Formatters and reporters](#formatters-and-reporters)
- [Logging](#logging)
- [Planned features](#planned-features)

## Where configuration comes from

Testy reads no configuration files. The effective configuration is assembled in memory from four sources:

| Source | Set with | Affects |
|---|---|---|
| Built-in defaults | `defaultTestyConfig` (`packages/shared/src/default-config.ts`) | Everything |
| Active environment | `TESTY_ENV`, `setTestyEnvironment()`, `initTesty({ environment })` | Runtime settings and instance modes |
| Runtime overrides | `overrideTestyConfig()`, `initTesty({ overrides })` | `runtime` section only |
| Instance options | `createTesty({ enabled, formatter, reporter })` | One instance |

The `babel` section always holds the built-in defaults, and the set of environments is fixed. Loading a project configuration file is *planned / not yet implemented*. `testy-cli config init` generates a file you can import and apply yourself (see [Applying a generated file](#applying-a-generated-file)).

The configuration code performs no filesystem access, so it works the same in Node.js, bundled browser code, and serverless runtimes. In browser bundles without `process`, `TESTY_ENV` is unavailable and the environment must be set from code.

## Schema and defaults

The configuration has the type `UnifiedTestyConfig`. These are the built-in values, as `getResolvedConfig()` returns them with no environment selected:

```typescript
{
    runtime: {
        mode: 'fail-fast',          // 'erased' | 'disabled' | 'fail-fast' | 'report-fast'
        format: {
            colors: 'auto',         // 'auto' | true | false
            formatter: 'default'    // 'default' | 'graph'
        }
    },
    babel: {
        clientFactories: {
            modulePatterns: ['testy', 'testies'],
            functionNames: ['getTesty']
        },
        directImports: {
            modulePatterns: ['testy', 'testies'],
            functionNames: ['assert', 'testy']
        },
        debug: {
            logBindingResolution: false
        }
    },
    environments: {
        production:  { testy: { mode: 'erased' }, assert: { mode: 'report-fast' } },
        staging:     { assert: { mode: 'fail-fast' }, testy: { mode: 'fail-fast' } },
        development: {},
        local:       { format: { formatter: 'graph' } }
    }
}
```

There is no `cli` section. The CLI is configured entirely with command-line flags.

## Runtime settings

### `runtime.mode`

The mode of every instance that has no entry of its own in the active environment. Default `'fail-fast'`.

| Mode | Build time | Runtime, on failure | Check returns |
|---|---|---|---|
| `fail-fast` | Compiled | Throws `ValidationError`, prints nothing | `true` on success |
| `report-fast` | Compiled | Formats the failure and passes it to `LogOnlyReporter` (stderr), continues | `false` on failure |
| `disabled` | Compiled | Skipped, nothing is evaluated | `true` |
| `erased` | Removed by the plugin | Skipped, if the call survived the build | `true` |

An instance `reporter` overrides the failure behavior of `fail-fast` and `report-fast`: the failure goes to the reporter and the check returns `false`, unless the reporter throws.

### `runtime.format.colors`

Controls ANSI colors in `GraphFormatter` output. `DefaultFormatter` never emits colors.

| Value | Behavior |
|---|---|
| `'auto'` (default) | Colors only if stderr supports them (TTY detection; honors `NO_COLOR` and `FORCE_COLOR`) |
| `true` | Always emit colors, even when output is redirected |
| `false` | Never emit colors |

Detection uses stderr because the built-in reporters print with `console.error`.

### `runtime.format.formatter`

Selects the formatter the runtime uses when it reports a failure (an instance `reporter`, or `report-fast` mode) and the instance has no `formatter` of its own.

| Value | Formatter |
|---|---|
| `'default'` (default) | `DefaultFormatter`: numbered list of sub-expressions, plain text |
| `'graph'` | `GraphFormatter`: expression tree, optionally colored |

In `fail-fast` mode it formats the report that is placed in the thrown error's `stack`. See [failure-output.md](./failure-output.md) for both formats.

## Environments

### Built-in environments

| Environment | `assert` | `testy` | Other instances | Runtime settings |
|---|---|---|---|---|
| none selected | `fail-fast` | `fail-fast` | `runtime.mode` | defaults |
| `development` | `fail-fast` | `fail-fast` | `runtime.mode` | defaults |
| `local` | `fail-fast` | `fail-fast` | `runtime.mode` | `format.formatter: 'graph'` |
| `staging` | `fail-fast` | `fail-fast` | `runtime.mode` | defaults |
| `production` | `report-fast` | `erased` | `runtime.mode` | defaults |

Custom environments are *planned / not yet implemented*.

### Environment entries

An environment entry mixes two kinds of keys:

- `mode` and `format` override the `runtime` section while the environment is active.
- Every other key names an instance and holds `{ mode?, enabled? }` for that instance.

### Selecting an environment

The active environment is, in order of priority:

1. The last value passed to `setTestyEnvironment(name)` or `initTesty({ environment: name })`.
2. The `TESTY_ENV` environment variable.
3. None: the built-in defaults apply.

`NODE_ENV` is not used for configuration. It only affects `getDefaultReporter()` (see [Formatters and reporters](#formatters-and-reporters)).

An unknown name fails when the configuration is next resolved, with this error:

```
Environment 'qa' not found in configuration. Available environments: production, staging, development, local
```

`initTesty()` resolves immediately, so it throws at the call. `setTestyEnvironment()` alone throws on the next check or configuration lookup.

### Resolution order

An instance's mode is resolved on every check, so changes after import take effect immediately:

1. If the active environment has an entry for the instance name with a `mode`, that mode wins.
2. Otherwise the resolved `runtime.mode` applies: the default, then the environment's `mode`, then runtime overrides, with the last one set winning.

Instance entries win over runtime overrides. With the `staging` environment active, `overrideTestyConfig({ mode: 'report-fast' })` changes instances without an entry, but `assert` and `testy` stay `fail-fast`:

```javascript
initTesty({ environment: 'staging', overrides: { mode: 'report-fast' } });

getInstanceConfig('assert');   // { mode: 'fail-fast', enabled: true }
getInstanceConfig('audit');    // { mode: 'report-fast', enabled: true }
```

`enabled` resolves to the entry's explicit `enabled` if present, otherwise to `true` unless the mode is `disabled` or `erased`.

## Per-instance configuration

`createTesty(config)` accepts:

| Option | Type | Default | Notes |
|---|---|---|---|
| `name` | `string` | `'default'` | Key for environment entries and build-time erasure. Registered with `registerInstance()`. |
| `enabled` | `boolean` | live from configuration | `false` skips every check of the instance. Omitted: `getInstanceConfig(name).enabled`, read on every check. |
| `formatter` | `Formatter` | `format.formatter` | Used only when a failure is reported. |
| `reporter` | `Reporter` | none | Receives every failure; the check returns `false` unless the reporter throws. |

A check runs only if all of these hold: the instance's resolved mode is not `disabled` or `erased`, and its `enabled` is true. So `enabled: true` cannot re-enable an instance whose mode is `disabled`.

The instances `assert` and `testy` exported by `@grokwich/testy` are created with `createTesty({ name: 'assert' })` and `createTesty({ name: 'testy' })` with a live `enabled` getter. Creating your own instance with the same name gives it the same environment behavior, including build-time erasure.

## Configuration API

All functions are exported by `@grokwich/testy` (and by the internal `@grokwich/testy-shared`). Configuration state is module-global: one per loaded copy of the package.

| Function | Description |
|---|---|
| `initTesty({ environment?, overrides? })` | Sets the environment and applies overrides, then resolves the configuration (throws on an unknown environment). |
| `setTestyEnvironment(name)` | Selects an environment. Takes priority over `TESTY_ENV`. |
| `overrideTestyConfig(overrides)` | Deep-merges runtime settings (`mode`, `format`) into previous overrides. Takes effect immediately. |
| `resetConfig()` | Clears the environment selection, overrides and registered instances. Intended for tests. |
| `getResolvedConfig()` | The full resolved `UnifiedTestyConfig` (cached until the next change). |
| `getRuntimeConfig()` | The resolved `runtime` section. |
| `getBabelConfig()` | The `babel` section (always the defaults). |
| `getInstanceConfig(name)` | The resolved `{ mode, enabled }` for an instance name. |
| `registerInstance(name)` | Adds a name to the registry. `createTesty()` does this for you. |
| `getRegisteredInstances()` | Registered names. Always includes `assert` and `testy`. |
| `defaultTestyConfig` | The built-in configuration object. |

Example:

```javascript
import { initTesty, overrideTestyConfig, getInstanceConfig, getRuntimeConfig } from '@grokwich/testy';

initTesty({ environment: process.env.TESTY_ENV });
overrideTestyConfig({ format: { colors: false } });

console.log(getInstanceConfig('assert'));
console.log(getRuntimeConfig());
```

With `TESTY_ENV=production` this prints:

```
{ mode: 'report-fast', enabled: true }
{ mode: 'fail-fast', format: { colors: false, formatter: 'default' } }
```

The registry is informational: `getInstanceConfig()` returns a result for any name, registered or not.

### Applying a generated file

`testy-cli config init` writes the defaults to a file (see [`config init`](#testy-cli-config-init)). Only its `runtime` section can be applied:

```javascript
// application entry point, before any check runs
import config from './testy.config.js';
import { overrideTestyConfig } from '@grokwich/testy';

overrideTestyConfig(config.runtime);
```

Edits to the file's `babel` and `environments` sections have no effect. Because overrides take precedence over environment runtime settings, applying the full generated `runtime` section also replaces values an environment sets there, such as the `local` environment's `formatter: 'graph'`. Per-instance environment modes still apply. To keep environment runtime settings, apply only the keys you changed.

## Build time vs runtime

| Concern | Decided at | Source |
|---|---|---|
| Which calls are Testy calls | Build | `babel` section (defaults) and the fixed official-package rules |
| Usage errors (wrong arity, bad `.msg()`, missing `.with()`) | Build | Always fail the build |
| Erasure of `erased` instances | Build | `getInstanceConfig(name).mode` in the build process (`TESTY_ENV` when Babel or the CLI runs) |
| Form of the runtime import | Build | Plugin option `moduleFormat` / CLI `--format` |
| Whether a check runs (`disabled`, `erased`, `enabled`) | Runtime, every check | Instance mode and `enabled` |
| Throw, report or continue | Runtime, every check | Instance `reporter`, then mode |
| Formatter for reported failures | Runtime | Instance `formatter`, then `format.formatter` |
| Colors | Runtime | `format.colors` |

The build-time instance name is resolved from the callee's binding:

| Callee | Name used for erasure |
|---|---|
| `import { testy as check } from '@grokwich/testy'` | `testy` (the imported name) |
| `const check = createTesty({ name: 'audit' })` | `audit` |
| `const check = createTesty()` | `default` |
| `const check = getTesty({ name: 'audit' })` (any factory call with a literal `name`) | `audit` |
| Anything else | The identifier at the call site |

The name must be a string literal in an object literal passed directly to the factory call. Otherwise it is not visible at build time: `createTesty(...)` then counts as `default`, and other factories fall back to the call-site name. Keep names literal so build-time erasure matches the runtime configuration. Erasing removes a chain used as a statement and replaces a chain inside an expression with `true`.

If the build runs without the production environment, `erased` checks remain in the output and are skipped at runtime when the application runs with it. They still cost a function call each.

## Call recognition

The plugin analyzes each file's imports and variable declarations. It does not follow imports into other files. Only calls whose callee is a plain identifier are considered.

### Official packages (fixed)

Imports from `@grokwich/testy` or `@grokwich/testy-core`, or a subpath of either, are always recognized:

| Binding | Recognized calls |
|---|---|
| `import { assert, testy } from '@grokwich/testy'` (aliases allowed) | `assert(...)`, `testy(...)` |
| `const { assert } = require('@grokwich/testy')` | `assert(...)` |
| `const check = createTesty(...)` with `createTesty` from an official package | `check(...)` |

Other packages, including `@grokwich/testy-runtime`, are not official sources.

### `babel.directImports`

Names imported from your own modules. Default: modules `testy`, `testies`; names `assert`, `testy`.

```javascript
import { assert } from './validation/testy.js';     // recognized
import { testy as check } from './lib/testies';      // recognized: matched by imported name
import { assert } from './testy-helpers.js';         // not recognized
```

The imported name, not the local alias, must be in `functionNames`. An empty `functionNames` list would accept every import from a matching module.

### `babel.clientFactories`

Instances created by your own factory. Default: modules `testy`, `testies`; factory `getTesty`.

```javascript
import { getTesty } from './validation/testy';
const verify = getTesty();
verify(order.total > 0);                             // recognized
```

The factory is matched by its imported name, so `import { getTesty as make }` with `const verify = make()` is recognized.

### Module pattern matching

A module pattern matches an import source exactly, never by substring. It matches when it equals one of:

- the whole specifier: `testy`
- the file name without extension: `./lib/testy.js`, `../testy.ts`
- the folder of an `index` module: `./testy/index`

`./testy-helpers`, `./my-testies` and `@grokwich/testy-runtime` do not match.

### `babel.debug.logBindingResolution`

Default `false`. When true, the plugin logs the loaded configuration, the bindings found per file and each recognized call at debug level. Like the rest of the `babel` section it cannot be changed yet. Most recognition details are logged at debug level regardless; see [Logging](#logging).

Changing `babel` settings is *planned / not yet implemented*.

## Babel plugin options

```javascript
// babel.config.js
module.exports = {
    plugins: [
        ['@grokwich/testy-babel-plugin', {
            enabled: true,
            moduleFormat: 'auto',
            includeImports: true
        }]
    ]
};
```

| Option | Values | Default | Effect |
|---|---|---|---|
| `enabled` | `boolean` | `true` | `false` turns the plugin into a no-op. Calls stay untransformed and check nothing. |
| `moduleFormat` | `'esm'` \| `'cjs'` \| `'auto'` | `'auto'` | Form of the added runtime import. `'auto'`: `require()` if the file has top-level `require()` declarations and no `import`s, otherwise `import`. |
| `includeImports` | `boolean` | `true` | `false` adds no runtime import and switches to name-based recognition. |

The runtime import is added only to files in which at least one call was transformed.

With `includeImports: false`, `__testy_validate` must be provided by the execution environment (for example as a global in a `vm` context), and recognition no longer looks at imports. Instead, every call with exactly one argument to an identifier named `testy` or `assert`, or to a member `<obj>.testy`, is transformed. Two-argument calls such as Node's `assert(value, message)` are left alone.

The plugin has no option for the environment. Set `TESTY_ENV` in the build process.

## CLI

`@grokwich/testy-cli` installs the binary `testy-cli`, also available as `testy`. It reads no configuration file. Note that its output starts with an emoji banner, so parse exit codes rather than text.

### `testy-cli transform <input...>`

Alias `t`. Runs the Babel plugin over files.

| Flag | Default | Description |
|---|---|---|
| `-o, --output <dir>` | in place | Output directory |
| `--no-preserve-structure` | structure preserved | Write all files flat into `--output` |
| `-f, --format <format>` | `auto` | `esm`, `cjs` or `auto` (the plugin's `moduleFormat`) |
| `--no-imports` | imports added | The plugin's `includeImports: false` |
| `--overwrite` | off | Allow replacing existing files |
| `--dry-run` | off | Transform without writing |
| `-v, --verbose` | off | Print the configuration, a line per file, and error details |
| `-e, --extensions <exts>` | `.js,.jsx,.ts,.tsx,.mjs,.cjs` | Comma-separated extensions to process |

Behavior:

- Inputs are files or glob patterns. Quote globs so the shell does not expand them. `node_modules` is ignored. A bare directory matches nothing.
- Without `--output`, files are rewritten in place. That requires `--overwrite`; without it every file fails with `Output file exists and overwrite is disabled`. The same applies to existing files in `--output`.
- With `--output`, paths are kept relative to the static base of the matching pattern, the part before the first wildcard: `src/**/*.ts` gives base `src`, so `src/a/b.ts` is written to `<output>/a/b.ts`.
- The parser accepts JSX and TypeScript syntax. Types are not stripped; the output keeps the input's syntax.
- The CLI uses the same `TESTY_ENV` rules as Babel, so `TESTY_ENV=production testy-cli transform ...` erases `testy()` calls.
- Exit code `1` if any file failed, otherwise `0`.

A run with `--output dist` over two files, one containing checks:

```
🧪 Testy CLI - Transform Mode

[INFO] [testy-cli:transform] Found 2 file(s) to process

Transformation Summary:
✓ 2 file(s) processed successfully
⚡ 1 file(s) contained Testy DSL and were transformed
○ 1 file(s) had no Testy DSL (unchanged)
```

Build errors are listed only with `--verbose`, including the code frame:

```
Errors:
  • <dir>/src/bad.js: <dir>/src/bad.js: [testy] Message template variable not found: a
  1 | import { testy } from "@grokwich/testy";
> 2 | export const f = (a) => testy(a > 0).msg("a is #{a}");
    |                         ^^^^^^^^^^^^
  3 |
```

### `testy-cli config init`

Writes the built-in configuration to a file, with a comment header explaining how to apply it.

| Flag | Default | Description |
|---|---|---|
| `-f, --format <format>` | `ts` | `ts`, `js` or `json` |
| `-o, --output <file>` | `./testy.config.<format>` | Output path |
| `--force` | off | Overwrite an existing file (otherwise the command fails with exit code 1) |
| `--minimal` | off | Write only the `runtime` section |

`testy-cli config init --minimal --format json` writes:

```json
{
  "runtime": {
    "mode": "fail-fast",
    "format": {
      "colors": "auto",
      "formatter": "default"
    }
  }
}
```

The generated TypeScript file imports the `UnifiedTestyConfig` type from `@grokwich/testy-shared`. If that package is not resolvable in your project, change the import to `@grokwich/testy`, which re-exports it.

### Other commands

| Command | Description |
|---|---|
| `testy-cli info` | Prints a feature overview and examples |
| `testy-cli watch <input...>` (alias `w`) | *Planned / not yet implemented.* Prints a hint and exits with code 1 |
| `testy-cli --help`, `--version` | Standard help and version |

## Formatters and reporters

All of these are exported by `@grokwich/testy`.

| Export | Kind | Behavior |
|---|---|---|
| `DefaultFormatter` | `Formatter` | Numbered list of sub-expressions and values, no colors |
| `GraphFormatter` | `Formatter` | Expression tree; colored according to `format.colors` |
| `FailFastReporter` | `Reporter` | `console.error(formattedMessage)`, then throws the error |
| `LogOnlyReporter` | `Reporter` | `console.error(formattedMessage)`; execution continues. Used by `report-fast` |
| `getDefaultReporter()` | function | `LogOnlyReporter` if `NODE_ENV` is `production` or `prod`, else `FailFastReporter`. Not used automatically |

The interfaces:

```typescript
interface Formatter {
    format(error: ValidationError): string;
}

interface Reporter {
    report(formattedMessage: string, error: ValidationError): void;
}
```

A failure is handled as follows:

1. Reporter: the instance `reporter`, else `LogOnlyReporter` in `report-fast` mode, else none.
2. The formatter is the instance `formatter`, else `GraphFormatter` if `format.formatter` is `'graph'`, else `DefaultFormatter`.
3. Without a reporter, the report is placed in the `ValidationError`'s `stack` and the error is thrown.
4. With a reporter, the runtime calls `reporter.report(formatter.format(error), error)` and the check returns `false`.

Errors other than a failed check are not routed through reporters. A `NodeEvaluationError` (a sub-expression threw or uses an unsupported form) is thrown in every mode.

## Logging

Testy's internal loggers write to the console with the prefix `[LEVEL] [logger-name]`.

| Variable | Values | Default |
|---|---|---|
| `TESTY_LOG_LEVEL` | `debug`, `info`, `warn`, `error` (case-insensitive) | `warn` |

The level applies to loggers created without an explicit level, which covers the plugin, the runtime and the configuration code. Invalid values fall back to `warn`. `getDefaultLogLevel()` returns the effective default. The CLI's own progress messages always log at `info`.

Useful levels:

| Level | Shows |
|---|---|
| `warn` | Problems only |
| `info` | Also calls named `assert` or `testy` that the plugin did not recognize |
| `debug` | Also import matching, every call checked, configuration resolution, and node-by-node evaluation |

`debug` is verbose, and at runtime it logs each evaluated node. Use it for builds or short reproductions, not in production.

## Planned features

These are not implemented. Do not rely on them.

| Feature | Current behavior |
|---|---|
| Loading a project configuration file | No file is read; apply a generated file's `runtime` section with `overrideTestyConfig()` |
| Overriding the `babel` section | Always the built-in defaults |
| Custom environments | Only `production`, `staging`, `development`, `local` |
| `.throws(ErrorType)` enforcement | Parsed and compiled, ignored at runtime |
| `testy-cli watch` | Prints a hint and exits |
