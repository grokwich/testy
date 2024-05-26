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

Create a `.testy.json` file in your project root to get started:

```json
{
  "runtime": {
    "instances": {
      "assert": { "enabled": true },
      "testy": { "enabled": true }
    },
    "format": {
      "colors": true
    }
  },
  "environments": {
    "production": {
      "instances": {
        "testy": { "enabled": false }
      }
    }
  }
}
```

### Production Fail-Fast Configuration

For production environments where you want `assert` to report errors and fail fast:

```json
{
  "runtime": {
    "instances": {
      "assert": { "enabled": true },
      "testy": { "enabled": true }
    },
    "format": {
      "colors": false
    }
  },
  "environments": {
    "production": {
      "instances": {
        "assert": { "enabled": true },
        "testy": { "enabled": false }
      },
      "format": {
        "colors": false
      }
    },
    "development": {
      "format": {
        "colors": true
      }
    }
  }
}
```

This configuration ensures:
- `assert()` remains enabled in production for critical safety checks
- `testy()` is disabled in production for performance
- ValidationErrors are reported (fail-fast behavior)
- Colors are disabled in production for clean logs

## Configuration Overview

### Configuration Hierarchy

Testy uses a layered configuration system where each layer can override the previous:

1. **Built-in Defaults** - Hardcoded fallback values
2. **Template Configuration** - From `packages/testy/.testy.json` (if available)
3. **Project Configuration** - Your project's `.testy.json`
4. **Environment Overrides** - Environment-specific settings
5. **Runtime Overrides** - Dynamic programmatic changes

### Configuration File Location

Testy looks for configuration in this order:
- `./testy.json` (current directory)
- Template from `node_modules/@cmdr-dev/testy/.testy.json`
- Built-in defaults if no files found

## Configuration Reference

### Complete Schema

```json
{
  "runtime": {
    "instances": {
      "<instanceName>": {
        "enabled": boolean
      }
    },
    "format": {
      "colors": boolean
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
      // Any of the above sections can be overridden
    }
  }
}
```

### Runtime Configuration

Controls runtime behavior of Testy instances:

#### `runtime.instances`
Configure individual Testy instances:
```json
{
  "runtime": {
    "instances": {
      "assert": { "enabled": true },    // Always enabled for production safety
      "testy": { "enabled": true },     // Development-time validations
      "apiCheck": { "enabled": false }, // Custom instance
      "dbAssert": { "enabled": true }   // Custom instance
    }
  }
}
```

#### `runtime.format`
Control output formatting:
```json
{
  "runtime": {
    "format": {
      "colors": true  // Enable/disable colored console output
    }
  }
}
```

### Babel Plugin Configuration

Controls how the Babel plugin detects and transforms Testy calls:

#### `babel.clientFactories`
Configure factory function detection:
```json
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
Configure direct import detection:
```json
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
Enable debugging for binding resolution:
```json
{
  "babel": {
    "debug": {
      "logBindingResolution": true  // Log detailed binding information
    }
  }
}
```

### CLI Configuration

Configure CLI tool behavior:

```json
{
  "cli": {
    "defaultExtensions": [".js", ".jsx", ".ts", ".tsx", ".mjs", ".cjs"],
    "defaultModuleFormat": "auto"  // "auto" | "esm" | "cjs"
  }
}
```

## Environment Configuration

### Environment-Specific Overrides

Define different configurations for different environments:

```json
{
  "runtime": {
    "instances": {
      "assert": { "enabled": true },
      "testy": { "enabled": true }
    },
    "format": {
      "colors": true
    }
  },
  "environments": {
    "production": {
      "instances": {
        "testy": { "enabled": false }
      },
      "format": {
        "colors": false
      }
    },
    "staging": {
      "instances": {
        "assert": { "enabled": true },
        "testy": { "enabled": true }
      }
    },
    "development": {
      "format": {
        "colors": true
      },
      "babel": {
        "debug": {
          "logBindingResolution": true
        }
      }
    },
    "local": {
      "babel": {
        "debug": {
          "logBindingResolution": false
        }
      }
    }
  }
}
```

### Environment Selection

Testy determines the current environment using:
1. `TESTY_ENV` environment variable
2. `NODE_ENV` environment variable
3. No environment (uses base configuration)

```bash
# Use production environment settings
TESTY_ENV=production npm run build

# Use development environment settings  
NODE_ENV=development npm run dev
```

### Custom Environments

You can define any environment name:

```json
{
  "environments": {
    "testing": {
      "instances": {
        "assert": { "enabled": true },
        "testy": { "enabled": true }
      }
    },
    "ci": {
      "instances": {
        "assert": { "enabled": true },
        "testy": { "enabled": false }
      },
      "format": {
        "colors": false
      }
    }
  }
}
```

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

The plugin automatically reads your `.testy.json` configuration for:
- Client factory detection patterns
- Direct import detection patterns
- Debug settings

### Environment-Specific Babel Configuration

```javascript
// babel.config.js
module.exports = function(api) {
  const isProduction = api.env('production');
  
  return {
    plugins: [
      ['@cmdr-dev/testy-babel-plugin', {
        // Plugin will read .testy.json automatically
        // Additional plugin-specific options can go here
      }]
    ]
  };
};
```

### CLI Tool Usage

The CLI tool respects your `.testy.json` configuration:

```bash
# Transform files using project configuration
npx testy-cli transform src/**/*.js

# Override environment
TESTY_ENV=production npx testy-cli transform dist/**/*.js

# Dry run to see what would be transformed
npx testy-cli transform src/ --dry-run
```

## Runtime Configuration

### Dynamic Instance Registration

Register new instances at runtime:

```javascript
import { registerInstance, getInstanceConfig } from '@cmdr-dev/testy-shared';

// Register a new instance
registerInstance('apiValidator');

// Check instance configuration
const config = getInstanceConfig('apiValidator');
console.log(config.enabled); // true (default for unregistered instances)
```

### Runtime Configuration Overrides

Apply temporary configuration changes:

```javascript
import { overrideTestyConfig, getRuntimeConfig } from '@cmdr-dev/testy-shared';

// Apply runtime overrides
overrideTestyConfig({
  instances: {
    testy: { enabled: false }
  },
  format: {
    colors: false
  }
});

// Get current runtime configuration
const config = getRuntimeConfig();
```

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

The system uses ESM imports for configuration files, avoiding any filesystem operations that might not be available in certain environments.

### Default Configuration

Testy loads its default configuration from a TypeScript file:

```typescript
// Inside Testy's configuration system
import { defaultTestyConfig } from './default-config.js';
```

The default configuration is defined in `packages/shared/src/default-config.ts`, which serves as the single source of truth for all default configuration values in the Testy system.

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

This will generate a configuration file with all available options and helpful comments.

### Application Configuration

For applications using Testy, the recommended approach is to:

1. Generate a configuration file using the CLI
2. Customize it for your application's needs
3. Import it in your application
4. Apply it using `overrideTestyConfig()`

Example:

```typescript
// In your application entry point
import config from './testy.config.js';
import { overrideTestyConfig } from '@cmdr-dev/testy-shared';

overrideTestyConfig(config);
```

### Configuration Modes

The configuration system supports different runtime modes:

- `erased` - Remove DSL at build-time (zero runtime overhead)
- `disabled` - Keep DSL but disable at runtime  
- `fail-fast` - Enabled, throw ValidationError on failure
- `report-fast` - Enabled, log/report but continue execution

Example configuration with different modes:

```typescript
const config = {
  // Default runtime behavior (applies to all instances unless overridden)
  runtime: {
    mode: 'fail-fast',
    format: {
      colors: true,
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

Enable debug logging to see how configuration is resolved:

```json
{
  "babel": {
    "debug": {
      "logBindingResolution": true
    }
  }
}
```

This will log:
- Which configuration files are loaded
- How environment overrides are applied
- Binding resolution details during transformation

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
2. Verify your import patterns match the `babel.clientFactories` or `babel.directImports` patterns
3. Enable `babel.debug.logBindingResolution` to see binding detection

#### Environment Overrides Not Applied
1. Check the `TESTY_ENV` or `NODE_ENV` environment variables
2. Verify the environment name exists in your `environments` configuration
3. Ensure the environment structure matches the base configuration structure

#### Instance Not Found
1. Check that the instance is registered with `registerInstance()`
2. Verify the instance name in your `.testy.json` configuration
3. Check that the instance configuration has the correct `enabled` setting

### Configuration Validation

The configuration system includes built-in validation:
- Invalid JSON will fallback to built-in defaults with warnings
- Missing configuration files are handled gracefully
- Runtime overrides are merged safely without affecting the base configuration

For more advanced debugging, check the console logs when `babel.debug.logBindingResolution` is enabled.
