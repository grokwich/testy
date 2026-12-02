# Testy Configuration Guide

A comprehensive guide to configuring Testy's unified configuration system for optimal development and production behavior.

## Table of Contents

- [Quick Start](#quick-start)
- [Configuration Overview](#configuration-overview)
- [Configuration Reference](#configuration-reference)
- [Environment Configuration](#environment-configuration)
- [Build Tool Integration](#build-tool-integration)
- [Runtime Configuration](#runtime-configuration)
- [Debugging & Troubleshooting](#debugging--troubleshooting)

## Quick Start

### Bootstrap Configuration

Testy works without any configuration: the defaults in `packages/shared/src/default-config.ts` apply. To customize runtime behavior, generate a configuration file and apply its `runtime` section from your application entry point:

```bash
npx testy-cli config init            # writes ./testy.config.ts
```

```typescript
// In your application entry point, before any assertions run
import config from './testy.config.js';
import { overrideTestyConfig } from '@cmdr-dev/testy';   // also exported by @cmdr-dev/testy-shared

overrideTestyConfig(config.runtime);
```

Or apply overrides inline:

```javascript
import { initTesty } from '@cmdr-dev/testy';

initTesty({
  environment: process.env.TESTY_ENV,          // optional, e.g. 'production'
  overrides: {
    format: { colors: 'auto', formatter: 'default' }
  }
});
```

> **Not supported**: Testy does not read a `.testy.json` (or any other) configuration file from disk. Configuration comes only from the built-in defaults, the selected environment and programmatic overrides. File-based project configuration is **planned / not yet implemented**.

### Production Configuration

The built-in defaults already define a `production` environment (select it with `TESTY_ENV=production`):

```typescript
environments: {
  production: {
    testy: { mode: 'erased' },       // Zero-overhead removal (see Configuration Modes)
    assert: { mode: 'report-fast' }  // Report but don't throw (see Configuration Modes)
  }
}
```

To disable colors for clean logs, use `overrideTestyConfig({ format: { colors: false } })`. With the default `colors: 'auto'`, colors are already dropped automatically when output is not a terminal (e.g. log files, CI).

This configuration expresses:
- `assert()` remains enabled in production for critical safety checks
- `testy()` is removed from production builds (when the build runs with `TESTY_ENV=production`) and skipped at runtime otherwise
- Colors only where the output supports them

## Configuration Overview

### Configuration Hierarchy

Testy uses a layered configuration system where each layer can override the previous:

1. **Built-in Defaults** - `defaultTestyConfig` in `packages/shared/src/default-config.ts`
2. **Environment Overrides** - The `environments.<name>` entry selected via `setTestyEnvironment()` / `initTesty({ environment })` or the `TESTY_ENV` environment variable
3. **Runtime Overrides** - `overrideTestyConfig()` / `initTesty({ overrides })` (runtime section only)
4. **Instance Overrides** - Options passed to `createTesty(config)` (currently `enabled`)

Only the `runtime` section (and per-instance settings) can be changed after defaults; the `babel` and `cli` sections currently always use the built-in defaults.

### Configuration File Location

There is no configuration file lookup. `testy-cli config init` generates a `testy.config.ts|js|json` for you to import and apply programmatically (see [Application Configuration](#application-configuration)).

## Configuration Reference

### Complete Schema

The shape of `UnifiedTestyConfig` (`packages/shared/src/config.ts`):

```
{
  "runtime": {
    "mode": "erased" | "disabled" | "fail-fast" | "report-fast",   // default "fail-fast"
    "format": {
      "colors": boolean | "auto",                                // default "auto"
      "formatter": "default" | "graph"                           // default "default"
    }
  },
  "babel": {
    "clientFactories": {
      "modulePatterns": string[],
      "functionNames": string[]
    },
    "directImports": {
      "modulePatterns": string[],
      "functionNames": string[]
    },
    "debug": {
      "logBindingResolution": boolean
    }
  },
  "cli": {
    "defaultExtensions": string[],
    "defaultModuleFormat": "auto" | "esm" | "cjs"
  },
  "environments": {
    "<environmentName>": {
      "mode": ...,                 // optional runtime override
      "format": { ... },           // optional runtime override
      "<instanceName>": {          // any other key names a Testy instance
        "mode": ...,
        "enabled": boolean
      }
    }
  }
}
```

### Runtime Configuration

Controls runtime behavior of Testy instances:

#### `runtime.mode`
Default mode for all instances (`'fail-fast'` by default). See [Configuration Modes](#configuration-modes). Per-instance modes are set in an environment entry, keyed by instance name (there is no `runtime.instances` section).

#### `runtime.format`
Control output formatting:
```
{
  "runtime": {
    "format": {
      "colors": "auto",      // 'auto' | true | false
      "formatter": "default" // 'default' | 'graph'
    }
  }
}
```

- `colors: 'auto'` (default): emit ANSI colors only when stderr supports them, since reporters print failures with `console.error` (chalk's detection: TTY check, honors the `NO_COLOR` and `FORCE_COLOR` environment variables)
- `colors: true`: always emit ANSI colors, even when output is not a TTY
- `colors: false`: never emit colors

Colors are applied by the shared `colors` helpers, which `GraphFormatter` uses; `DefaultFormatter` always produces plain text.

`formatter` selects the formatter `__testy_validate` uses when it reports a failure (instance `reporter`, or mode `report-fast`) and the instance has no `formatter` of its own: `'graph'` → `GraphFormatter`, otherwise `DefaultFormatter`. In `fail-fast` mode the `ValidationError` is thrown unformatted; call `DefaultFormatter.format(error)` or `GraphFormatter.format(error)` yourself.

### Babel Plugin Configuration

Controls how the Babel plugin detects and transforms Testy calls:

> The `babel` section is read by the Babel plugin (`ast-finder.ts`) via `getBabelConfig()`, but there is currently no supported way to change it: it always holds the built-in defaults shown below. The examples show the shape for when project configuration is supported (planned).

Independently of this section, the plugin always recognizes (non-configurable) imports from `@cmdr-dev/testy` and `@cmdr-dev/testy-core` (or a subpath of either): `createTesty` factory results and the conventional `assert` / `testy` instances. Other packages such as `@cmdr-dev/testy-runtime` are not official sources.

Module patterns and function names match exactly, never as substrings: a module pattern matches the whole import/require source (`testy`), the imported file's base name without extension (`./lib/testy.js`), or the folder name of an index module (`./testy/index`). So `./testy-helpers` or `./my-testies` do not match `testy` / `testies`.

#### `babel.clientFactories`
Configure factory function detection (default: `modulePatterns: ["testy", "testies"]`, `functionNames: ["getTesty"]`). Variables assigned the result of a call to a matching factory (`const verify = getTesty()`) are recognized as Testy instances. The factory is matched by its imported name (for ES imports as for `require()`), so an aliased `import { getTesty as gt }` is recognized (`const verify = gt()`), while `import { other as getTesty }` is not:
```
{
  "babel": {
    "clientFactories": {
      "modulePatterns": ["testy", "testies", "validation"],
      "functionNames": ["getTesty", "createValidator"]
    }
  }
}
```

#### `babel.directImports`
Configure direct import detection (default: `modulePatterns: ["testy", "testies"]`, `functionNames: ["assert", "testy"]`). Module patterns match exactly as described above; the imported (not the local) name must equal a listed function name. With an empty `functionNames` list, every import from a matching module is recognized:
```
{
  "babel": {
    "directImports": {
      "modulePatterns": ["testy", "testies", "validators"],
      "functionNames": ["assert", "testy", "validate"]
    }
  }
}
```

#### `babel.debug`
Enable debugging for binding resolution (default `false`):
```
{
  "babel": {
    "debug": {
      "logBindingResolution": true  // Log detailed binding information
    }
  }
}
```

### CLI Configuration

CLI defaults (these are also the built-in defaults of the `testy-cli transform` options `--extensions` and `--format`; the CLI does not currently read this section, so use the command-line flags to change them):

```
{
  "cli": {
    "defaultExtensions": [".js", ".jsx", ".ts", ".tsx", ".mjs", ".cjs"],
    "defaultModuleFormat": "auto"  // "auto" | "esm" | "cjs"
  }
}
```

## Environment Configuration

### Environment-Specific Overrides

Each environment entry may contain runtime overrides (`mode`, `format`) and per-instance settings keyed by instance name. The built-in defaults define:

```typescript
environments: {
  production: {
    testy: { mode: 'erased' },
    assert: { mode: 'report-fast' }
  },
  staging: {
    assert: { mode: 'fail-fast' },
    testy: { mode: 'fail-fast' }
  },
  development: {
    // inherits defaults
  },
  local: {
    format: { formatter: 'graph' }
  }
}
```

For an instance listed in the active environment, `getInstanceConfig(name)` returns its `mode` (falling back to `runtime.mode`) and `enabled` (explicit value, otherwise `true` unless the mode is `'disabled'` or `'erased'`). Instances not listed fall back to `runtime.mode`.

### Environment Selection

Testy determines the current environment using:
1. `setTestyEnvironment(name)` or `initTesty({ environment })` (programmatic, highest priority)
2. `TESTY_ENV` environment variable
3. No environment (uses base configuration)

`NODE_ENV` is **not** used for configuration (it only affects `getDefaultReporter()` in `@cmdr-dev/testy-runtime`). Selecting an environment that is not defined throws an error listing the available environments.

```bash
# Use production environment settings
TESTY_ENV=production node app.js
```

### Custom Environments

Custom environment names are **planned / not yet supported**: the environments are part of the built-in defaults and cannot currently be extended, so `TESTY_ENV` must be one of `production`, `staging`, `development` or `local`. For ad-hoc changes use `overrideTestyConfig()`.

## Build Tool Integration

### Babel Plugin Integration

Add the Babel plugin to your `babel.config.js`:

```javascript
// babel.config.js
module.exports = {
  plugins: [
    ['@cmdr-dev/testy-babel-plugin']
  ]
};
```

The plugin uses the `babel` configuration section (built-in defaults) for:
- Client factory detection patterns
- Direct import detection patterns
- Debug settings

It also reads the instance modes of the build process's environment (`TESTY_ENV`) for build-time erasure (see [Configuration Modes](#configuration-modes)). The `__testy_validate` runtime import is added only to files in which at least one call was transformed. A malformed Testy call (e.g. `testy(a, b)`, a non-literal `.msg()` argument, or a `#{var}` without matching `.with()`) fails the build with a `[testy] ...` error and a code frame at the call.

### Plugin Options

The plugin accepts these options (`PluginOptions` in `packages/babel-plugin/src/layer5/plugin.ts`):

```javascript
// babel.config.js
module.exports = {
  plugins: [
    ['@cmdr-dev/testy-babel-plugin', {
      enabled: true,          // false skips the transformation entirely
      moduleFormat: 'auto',   // 'esm' | 'cjs' | 'auto': form of the generated runtime import
      includeImports: true    // false: don't add the __testy_validate import (e.g. vm.Script tests)
    }]
  ]
};
```

With `includeImports: false` (CLI: `--no-imports`) call recognition is also different: instead of the import-based rules, any single-argument call to an identifier named `testy` or `assert`, or to a member `<obj>.testy`, is transformed.

### CLI Tool Usage

```bash
# Transform files in place (without --output; requires --overwrite, otherwise every file fails
# with "Output file exists and overwrite is disabled")
npx testy-cli transform "src/**/*.js" --overwrite

# Write to an output directory, choosing the import format
npx testy-cli transform "src/**/*.ts" --output dist/ --no-preserve-structure --format esm

# Dry run to see what would be transformed
npx testy-cli transform src/ --dry-run
```

Inputs are files or glob patterns (quote them); a bare directory such as `src/` matches no files. With `--output`, the directory structure is preserved relative to the base directory of the input pattern that matched each file: the path before its first wildcard segment (`src/**/*.ts` → `src`, so `src/a/b.ts` is written to `<output>/a/b.ts`; `lib/a/*.js` → `lib/a`; `src/index.ts` → `src`; `*.js` → `.`). A file that is not inside that base is written flat into `--output` (by file name) rather than outside it.

`transform` options: `-o, --output <dir>`, `--no-preserve-structure`, `-f, --format <esm|cjs|auto>` (default `auto`), `--no-imports`, `--overwrite`, `--dry-run`, `-v, --verbose`, `-e, --extensions <exts>` (default `.js,.jsx,.ts,.tsx,.mjs,.cjs`). Other commands: `config init`, `info`; `watch` is not yet implemented.

## Runtime Configuration

### Dynamic Instance Registration

Register new instances at runtime (`createTesty()` does this automatically):

```javascript
import { registerInstance, getInstanceConfig, getRegisteredInstances } from '@cmdr-dev/testy-shared';

// Register a new instance
registerInstance('apiValidator');

// Check instance configuration
const config = getInstanceConfig('apiValidator');
console.log(config); // { mode: 'fail-fast', enabled: true } (falls back to runtime.mode)
```

### Runtime Configuration Overrides

Apply configuration changes (runtime section only; overrides are deep-merged and take effect immediately, even if configuration was already read):

```javascript
import { overrideTestyConfig, getRuntimeConfig } from '@cmdr-dev/testy-shared';

// Apply runtime overrides
overrideTestyConfig({
  mode: 'fail-fast',
  format: {
    colors: false
  }
});

// Get current runtime configuration
const config = getRuntimeConfig();
```

Use `resetConfig()` to clear environment, overrides and registered instances (mainly for tests).

### Early Initialization

Initialize Testy with specific environment and overrides:

```javascript
import { initTesty } from '@cmdr-dev/testy-shared';

// Initialize with specific settings
initTesty({
  environment: 'staging',
  overrides: {
    format: { colors: true }
  }
});
```

## ESM-Compatible Configuration

### Modern JavaScript Environments

The Testy configuration system is designed to be compatible with all JavaScript environments, including:

- Node.js applications
- Bundled web applications
- Edge functions
- Serverless environments

The configuration system performs no filesystem operations: defaults are an ESM import, and project configuration is imported and applied by your own code.

### Default Configuration

Testy loads its default configuration from a TypeScript file:

```typescript
// Inside Testy's configuration system
import { defaultTestyConfig } from './default-config.js';
```

The default configuration is defined in `packages/shared/src/default-config.ts` and exported as `defaultTestyConfig` from `@cmdr-dev/testy-shared`. It serves as the single source of truth for all default configuration values in the Testy system.

### Generating Project Configuration

The easiest way to create a project configuration file is to use the CLI:

```bash
# Generate a TypeScript configuration file (default)
npx testy-cli config init

# Generate a JavaScript configuration file
npx testy-cli config init --format js

# Generate a JSON configuration file
npx testy-cli config init --format json

# Specify a custom output path
npx testy-cli config init --output ./config/testy.config.ts

# Generate a minimal configuration (runtime section only)
npx testy-cli config init --minimal

# Overwrite an existing configuration file
npx testy-cli config init --force
```

This generates a configuration file containing the full default configuration (or only the `runtime` section with `--minimal`) and helpful comments. Without `--force`, an existing file is not overwritten.

### Application Configuration

For applications using Testy, the recommended approach is to:

1. Generate a configuration file using the CLI
2. Customize it for your application's needs
3. Import it in your application
4. Apply its `runtime` section using `overrideTestyConfig()`

Example:

```typescript
// In your application entry point
import config from './testy.config.js';
import { overrideTestyConfig } from '@cmdr-dev/testy-shared';

overrideTestyConfig(config.runtime);
```

`overrideTestyConfig()` accepts runtime settings only (`mode`, `format`). Changes to the generated `babel`, `cli` and `environments` sections currently have no effect. Because runtime overrides take precedence over environment overrides, applying the full generated `runtime` section also replaces an environment's own runtime settings (e.g. the `local` environment's `format.formatter: 'graph'`); per-instance environment modes (e.g. `testy: { mode: 'erased' }` in `production`) still apply.

### Configuration Modes

The configuration system supports different runtime modes:

- `erased` - Remove DSL at build-time (zero runtime overhead); skipped at runtime if the call was not erased
- `disabled` - Keep DSL but disable at runtime  
- `fail-fast` - Enabled, throw ValidationError on failure
- `report-fast` - Enabled, log/report but continue execution

How the modes are enforced:

- **Build time (`erased`)**: the Babel plugin looks up `getInstanceConfig(<instance name>).mode` in the environment of the build process (e.g. `TESTY_ENV=production` set when running Babel or `testy-cli transform`). The instance name is resolved from the callee's binding: the imported name for an aliased import (`import { testy as check }` → `testy`), the `name` passed to `createTesty({ name: 'testy' })` for a factory variable (`default` when no name is given), otherwise the name at the call site (the callee identifier, or the member property name in `obj.testy(...)`). If the mode is `erased`, the chain is removed: a chain used as a statement is deleted, a chain inside a larger expression is replaced with `true`. With the built-in defaults, `TESTY_ENV=production` erases `testy()` calls.
- **Runtime**: the plugin passes the calling instance to `__testy_validate` (`instance: <callee>`, when the callee is bound in scope). The runtime resolves the mode with `getInstanceConfig(instance.config.name).mode` (or `getRuntimeConfig().mode` without an instance) on every call, so `setTestyEnvironment()`, `initTesty()` and `overrideTestyConfig()` after import take effect. The check is skipped (returns `true`) when the mode is `disabled` or `erased` or the instance is not enabled.
- **On failure**: the reporter is the instance `reporter`, else `LogOnlyReporter` in `report-fast` mode. Without a reporter (`fail-fast`, the default) the `ValidationError` is thrown, with no console output. With a reporter, the failure is formatted (instance `formatter`, else `format.formatter`) and passed to `reporter.report(formattedMessage, error)`, and `__testy_validate` returns `false` (unless the reporter throws, like `FailFastReporter`).

`createTesty()` reads an instance's `enabled` flag live: `config.enabled ?? getInstanceConfig(name).enabled ?? true`, so the default `assert` / `testy` instances follow environment changes made after import.

Example configuration with different modes:

```typescript
const config = {
  // Default runtime behavior (applies to all instances unless overridden)
  runtime: {
    mode: 'fail-fast',
    format: {
      colors: 'auto',        // 'auto' | true | false
      formatter: 'default', // 'default' | 'graph'
    },
  },
  
  // Environment-specific instance overrides
  environments: {
    production: {
      testy: { mode: 'erased' },      // Zero-overhead removal
      assert: { mode: 'report-fast' }  // Report but don't throw
    },
    development: {
      // Full validation enabled (inherits defaults)
    }
  }
};
```

## Debugging & Troubleshooting

### Configuration Resolution Debugging

Enable binding resolution logging in the Babel plugin (`babel.debug.logBindingResolution`, default `false`; see the note under [Babel Plugin Configuration](#babel-plugin-configuration)):

```
{
  "babel": {
    "debug": {
      "logBindingResolution": true
    }
  }
}
```

This logs binding resolution details during transformation (which imports and factory results were recognized as Testy functions). Configuration resolution itself (applied environment, overrides) is logged at debug level by the `shared:config` logger.

Testy's internal loggers default to the `warn` level. Set `TESTY_LOG_LEVEL=debug|info|warn|error` to change the default level of loggers created without an explicit level (`getDefaultLogLevel()` from `@cmdr-dev/testy-shared` returns the effective default). The binding resolution output above is logged at debug level, so combine it with `TESTY_LOG_LEVEL=debug`.

### Check Current Configuration

Use the runtime API to inspect current configuration:

```javascript
import { getResolvedConfig, getRuntimeConfig } from '@cmdr-dev/testy-shared';

// Get complete resolved configuration
const fullConfig = getResolvedConfig();
console.log('Full config:', fullConfig);

// Get just runtime configuration
const runtimeConfig = getRuntimeConfig();
console.log('Runtime config:', runtimeConfig);
```

### Common Configuration Issues

#### Testy Calls Not Being Transformed
1. Check that the Babel plugin is properly configured
2. Verify your imports come from `@cmdr-dev/testy`, or match the `babel.clientFactories` / `babel.directImports` patterns exactly (module file name and function name, no substring matching)
3. Enable `babel.debug.logBindingResolution` to see binding detection

#### Environment Overrides Not Applied
1. Check the `TESTY_ENV` environment variable, or calls to `setTestyEnvironment()` / `initTesty()` (`NODE_ENV` is not used)
2. Verify the environment name exists in the `environments` configuration (an unknown name throws)
3. Build-time erasure uses the environment of the build process: set `TESTY_ENV` when running Babel / the CLI, not only at runtime (see [Configuration Modes](#configuration-modes))

#### Instance Not Found
1. Instances created with `createTesty()` are registered automatically; others can be added with `registerInstance()`
2. Instances without an entry in the active environment fall back to `runtime.mode`
3. Check `getInstanceConfig(name)` for the resolved `mode` / `enabled`

### Configuration Validation

The configuration system includes basic validation:
- Selecting an unknown environment throws an error listing the available environments
- Runtime overrides are merged without modifying the built-in defaults
- There is no schema validation of override values yet

For more advanced debugging, check the console logs when `babel.debug.logBindingResolution` is enabled.
