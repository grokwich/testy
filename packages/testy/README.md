# @cmdr-dev/testy

The main package for the Testy assertion library - a Power Assert library for defensive programming and Design By Contract.

## 🚀 Quick Start

```bash
npm install @cmdr-dev/testy @cmdr-dev/testy-babel-plugin
```

### Basic Usage

```javascript
import { assert, testy } from '@cmdr-dev/testy';

// Production-safe assertions (always enabled)
assert(order.total > 0)
    .msg("Order total must be positive")
    .with("order", order);

// Development assertions (disabled in production)
testy(validateComplexBusinessRules(order))
    .msg("Complex business validation failed")
    .with("order", order);
```

### Babel Configuration

```javascript
// babel.config.js
module.exports = {
  plugins: [
    ['@cmdr-dev/testy-babel-plugin', {
      environment: process.env.NODE_ENV || 'development'
    }]
  ]
};
```

## 📦 What's Included

This package automatically includes:

- **Main API**: `assert()`, `testy()`, `expect()` functions
- **Runtime functions**: Automatically included for transformed code
- **Type definitions**: Full TypeScript support
- **Core utilities**: Everything needed for assertion creation

## 🔧 Advanced Usage

### Custom Assertion Functions

```javascript
import { createTesty } from '@cmdr-dev/testy';

export const myAssert = createTesty({
    name: 'myAssert',
    enabled: true,
    environment: 'production'
});
```

### Environment Configuration

```javascript
// Different configurations per environment
const config = {
  development: {
    enableAssert: true,
    enableTesty: true,
    verboseLogging: true
  },
  production: {
    enableAssert: true,
    enableTesty: false,
    verboseLogging: false
  }
};
```

## 🎯 Two-Tier Strategy

### `assert()` - Production Assertions
- ✅ Always enabled (even in production)
- ✅ Lightweight performance impact
- ✅ Critical safety checks
- ✅ Essential business rule validation

### `testy()` - Development Assertions  
- ✅ Development/staging only
- ✅ Comprehensive validation
- ✅ Rich debugging information
- ✅ Performance-intensive checks

## 📖 API Reference

### Core Functions

- `assert(condition)` - Production-safe assertion
- `testy(condition)` - Development assertion
- `expect(condition)` - Test framework assertion
- `createTesty(config)` - Create custom assertion function

### Configuration Types

- `TestyConfig` - Configuration interface
- `TestyTarget` - Validation target
- `ValidationError` - Error types
- `PluginOptions` - Babel plugin options

## 🔗 Related Packages

- **[@cmdr-dev/testy-babel-plugin](../babel-plugin/)** - Babel transformation
- **[@cmdr-dev/testy-cli](../cli/)** - Command-line tool
- **[@cmdr-dev/testy-runtime](../runtime/)** - Runtime functions (auto-installed)

## 📚 Documentation

- [Package Structure Guide](../../docs/testy-package-structure.md)
- [Feature Showcase Demo](../../demos/feature-showcase/)
- [Developer Guide](../../docs/testy-developer-guide.md)

## 🐛 Troubleshooting

### Common Issues

**Babel plugin not found**
```bash
npm install --save-dev @cmdr-dev/testy-babel-plugin
```

**Runtime functions missing**
The runtime is automatically included as a dependency. If you see errors, try:
```bash
npm install --force
```

**TypeScript errors**
Ensure your tsconfig includes node_modules for type resolution:
```json
{
  "compilerOptions": {
    "skipLibCheck": true
  }
}
```

## 📄 License

MIT

---

**Next Steps**: Check out the [feature showcase demo](../../demos/feature-showcase/) to see Testy in action!
