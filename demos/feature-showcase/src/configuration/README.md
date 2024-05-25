# Environment Configuration

This directory will contain environment-specific configurations demonstrating Testy's flexible deployment strategies.

## Planned Configurations (Phase 2 & 6)

- **production.js** - Production assertion configuration (assert only)
- **staging.js** - Staging environment settings (runtime disabled testy)
- **development.js** - Development configuration (all assertions enabled)

## Configuration Strategies

### Production Environment
- `assert()` assertions: **ENABLED** - Critical safety checks
- `testy()` assertions: **DISABLED** - Removed at build time
- **Goal**: Minimal overhead, essential protection

### Staging Environment  
- `assert()` assertions: **ENABLED** - Same as production
- `testy()` assertions: **RUNTIME DISABLED** - Transformed but skipped
- **Goal**: Production-like performance testing

### Development Environment
- `assert()` assertions: **ENABLED** - Critical checks
- `testy()` assertions: **ENABLED** - Full validation coverage
- **Goal**: Maximum bug detection capability

## Example Configuration

```javascript
// development.js
export const testyConfig = {
    assert: { enabled: true },
    testy: { enabled: true },
    verbose: true
};

// production.js  
export const testyConfig = {
    assert: { enabled: true },
    testy: { enabled: false }, // Build-time removal
    verbose: false
};
```

Implementation coming in **Phase 2: Core Implementation** and **Phase 6: Environment Demonstrations**.
