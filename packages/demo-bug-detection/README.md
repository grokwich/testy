# Testy Demo: Bug Detection & Design By Contract

A comprehensive demo showcasing **Testy as a Power Assert library** for defensive programming that catches bugs early with rich debugging context.

## 🎯 What This Demo Demonstrates

This project shows how Testy enables **fail-fast bug detection** through:

- **Two-tier assertion system**: `assert()` for production, `testy()` for development
- **Design By Contract**: Preconditions, postconditions, and invariants
- **Rich debugging context**: Detailed failure analysis when assumptions break
- **Environment flexibility**: Different assertion coverage per deployment stage
- **Integration approaches**: Both Babel plugin and CLI transformation

## 🏗 Project Status

**Phase 1: Infrastructure Setup** ✅ **COMPLETE**
- [x] Package structure created
- [x] Comprehensive design document
- [x] Basic configuration files

**Phase 2: Core Implementation** 🚧 **COMING NEXT**
- [ ] Custom assertion modules (`assert`, `testy`, `expect`)
- [ ] Environment configuration system
- [ ] Babel/CLI integration setup

## 🚀 Quick Start

```bash
# Install dependencies (when Phase 2 is complete)
pnpm install

# Run development demo scenarios
npm run demo

# Build with Babel plugin transformation
npm run build:babel

# Build with CLI transformation
npm run build:cli
```

## 📖 Key Concepts

### Power Assert Philosophy
Testy is inspired by **Groovy's Power Assert** and **Design By Contract**, focusing on:
- Catching bugs where they occur, not downstream
- Rich debugging information when assertions fail
- Defensive programming for "should never happen" scenarios

### Two-Tier Strategy

#### `assert()` - Production Assertions
```javascript
// Always enabled, lightweight, critical checks
assert(order.total > 0)
    .msg("Order total must be positive")
    .with("order", order);
```

#### `testy()` - Development Assertions  
```javascript
// Disabled in production, comprehensive validation
testy(validateComplexBusinessRules(order))
    .msg("Complex business validation failed")
    .with("order", order)
    .with("validationDetails", getValidationReport(order));
```

## 🏪 Demo Scenario: E-commerce Order System

This demo uses a realistic e-commerce platform to showcase bug detection in:

- **Order Processing**: Malformed data, invalid states
- **Pricing Engine**: Calculation errors, discount violations  
- **Inventory Management**: Race conditions, stock inconsistencies
- **Payment Processing**: Security violations, API failures
- **External Integration**: Contract violations, unexpected responses

## 📁 Project Structure

```
packages/demo-bug-detection/
├── design-doc.md              # Comprehensive technical design
├── README.md                  # This file
├── package.json               # Package configuration
├── src/
│   ├── testy-functions/       # Custom assertion modules
│   ├── business-logic/        # Core system with defensive assertions
│   ├── integration/           # External service contracts
│   ├── bug-scenarios/         # Simulated failure scenarios
│   └── configuration/         # Environment-specific configs
├── babel-config/              # Babel transformation configs
├── build-outputs/             # Transformation examples
└── docs/                      # Additional documentation
```

## 🎭 Environment Configurations

### Development
- Both `assert()` and `testy()` fully active
- Maximum bug detection coverage
- Rich debugging information

### Staging  
- `assert()` active, `testy()` runtime-disabled
- Production-like performance testing
- Configurable assertion coverage

### Production
- `assert()` active for critical checks
- `testy()` completely removed (zero overhead)
- Essential safety net only

## 📚 Documentation

- **[Design Document](./design-doc.md)** - Complete technical specification
- **[docs/design-by-contract.md](./docs/design-by-contract.md)** - DBC principles *(Phase 3)*
- **[docs/assertion-strategy.md](./docs/assertion-strategy.md)** - When to use which assertions *(Phase 3)*
- **[docs/bug-detection-examples.md](./docs/bug-detection-examples.md)** - Real failure scenarios *(Phase 5)*
- **[docs/deployment-strategies.md](./docs/deployment-strategies.md)** - Environment configuration *(Phase 6)*

## 🛠 Integration Examples

### Babel Plugin (Build-time)
```javascript
// babel.config.js
module.exports = {
    plugins: [
        ['@cmdr-dev/testy-babel-plugin', {
            // testy() calls removed in production
            enabled: process.env.NODE_ENV !== 'production'
        }]
    ]
};
```

### CLI Tool (Post-build)
```bash
# Transform after build
testy-cli transform dist/**/*.js --format esm --overwrite
```

## 🐛 Bug Categories Demonstrated

1. **Data Corruption**: Malformed orders, invalid pricing
2. **Race Conditions**: Concurrent updates, timing conflicts  
3. **API Violations**: External service contract breaks
4. **Business Rules**: Logic violations, invariant breaks
5. **State Inconsistencies**: Order/inventory mismatches

## 🚧 Development Roadmap

- **Phase 2**: Core assertion modules and basic integration
- **Phase 3**: Business logic with defensive assertions
- **Phase 4**: External integration patterns
- **Phase 5**: Bug simulation scenarios
- **Phase 6**: Environment demonstrations
- **Phase 7**: Complete documentation

## 🎓 Learning Objectives

After exploring this demo, you'll understand:

- How to implement **fail-fast bug detection** with Testy
- When to use `assert()` vs `testy()` assertions
- **Design By Contract** principles in practice
- Environment-specific deployment strategies
- Integration with existing build pipelines
- Rich debugging techniques for complex failures

## 📄 License

MIT

---

This demo showcases Testy's unique value as a **defensive programming tool** that helps developers catch bugs early with rich debugging context, following Design By Contract principles while maintaining production performance.
