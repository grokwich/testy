# Testy Package Structure & Publishing Strategy

This document outlines how Testy packages are organized and published for optimal user experience.

## Published Packages (User-Facing)

### 1. `@cmdr-dev/testy` - Main Package
**Installation:** `npm install @cmdr-dev/testy`
**Purpose:** Primary API for writing assertions
**Contains:**
- Main assertion API (`assert()`, `testy()`, `expect()`)
- Re-exported runtime functions for convenience
- Automatic runtime dependency inclusion

**User imports:**
```javascript
import { assert, testy } from '@cmdr-dev/testy';
```

### 2. `@cmdr-dev/testy-babel-plugin` - Build-time Transformation
**Installation:** `npm install --save-dev @cmdr-dev/testy-babel-plugin`
**Purpose:** Babel plugin for transforming Testy DSL at build time
**Usage:**
```javascript
// babel.config.js
module.exports = {
  plugins: ['@cmdr-dev/testy-babel-plugin']
};
```

### 3. `@cmdr-dev/testy-cli` - CLI Tool (Optional)
**Installation:** `npm install -g @cmdr-dev/testy-cli`
**Purpose:** Command-line transformation for post-build scenarios
**Usage:**
```bash
testy-cli transform src/**/*.js --overwrite
```

### 4. `@cmdr-dev/testy-runtime` - Runtime Functions (Auto-installed)
**Installation:** Automatic dependency of `@cmdr-dev/testy`
**Purpose:** Minimal runtime functions called by transformed code
**Note:** Users should never need to install this directly

## Internal Packages (Implementation)

### `@cmdr-dev/testy-core`
- Core DSL parsing and validation logic
- Shared between packages but not user-facing
- May be published but not documented for end users

### `@cmdr-dev/testy-shared`
- Shared utilities and types
- Internal implementation detail
- May be published but not documented for end users

## User Installation Patterns

### Typical User Setup
```json
{
  "dependencies": {
    "@cmdr-dev/testy": "^0.1.0"
  },
  "devDependencies": {
    "@cmdr-dev/testy-babel-plugin": "^0.1.0"
  }
}
```

### Advanced Use Cases
```json
{
  "dependencies": {
    "@cmdr-dev/testy": "^0.1.0"
  },
  "devDependencies": {
    "@cmdr-dev/testy-babel-plugin": "^0.1.0"
  },
  "optionalDependencies": {
    "@cmdr-dev/testy-cli": "^0.1.0"
  }
}
```

## Design Principles

1. **Simplicity First**: Most users install one main package
2. **Automatic Dependencies**: Runtime is included automatically
3. **Clear Separation**: Dev-time vs runtime concerns
4. **Optional Tools**: CLI is separate for flexibility
5. **Zero Configuration**: Works out of the box

## Package Dependencies

```mermaid
graph TD
    A[@cmdr-dev/testy] --> B[@cmdr-dev/testy-runtime]
    A --> C[@cmdr-dev/testy-core]
    A --> D[@cmdr-dev/testy-shared]
    
    E[@cmdr-dev/testy-babel-plugin] --> C
    E --> D
    
    F[@cmdr-dev/testy-cli] --> E
    F --> C
    F --> D
    
    B --> C
    B --> D
    
    style A fill:#90EE90
    style E fill:#FFE4B5
    style F fill:#FFE4B5
    style B fill:#F0F0F0
```

**Green**: Main user package
**Orange**: Dev tools
**Gray**: Auto-installed dependencies

## Migration Guide

When upgrading from internal development to published packages:

1. **Remove internal dependencies** from user projects
2. **Install main package**: `npm install @cmdr-dev/testy`
3. **Add dev plugin**: `npm install --save-dev @cmdr-dev/testy-babel-plugin`
4. **Update imports**: Use `@cmdr-dev/testy` for all APIs
5. **Runtime is automatic**: No manual installation needed

This structure ensures users get a simple, reliable experience while maintaining internal flexibility for development and testing.
