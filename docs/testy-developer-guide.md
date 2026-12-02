# Testy Developer Guide

A comprehensive guide to using Testy for defensive programming and fail-fast bug detection.

## Table of Contents

- [What is Testy?](#what-is-testy)
- [Why Choose Testy?](#why-choose-testy)
- [Quick Start](#quick-start)
- [Core Concepts](#core-concepts)
- [API Reference](#api-reference)
- [Usage Patterns](#usage-patterns)
- [Integration & Setup](#integration--setup)
- [Examples & Recipes](#examples--recipes)
- [Configuration](#configuration)

## What is Testy?

Testy is a **Power Assert library** for JavaScript/TypeScript that enables **defensive programming** through rich assertion capabilities. Inspired by Groovy's Power Assert and Design By Contract principles, Testy helps you catch bugs early with detailed debugging context.

### Key Features

- **Fail-Fast Detection**: Catch bugs where they occur, not downstream
- **Rich Debugging Context**: Detailed variable inspection when assertions fail
- **Two-Tier System**: Production-safe and development-enhanced assertions
- **Environment Flexibility**: Different assertion coverage per deployment stage
- **Zero-to-Minimal Overhead**: Build-time transformation into compact runtime calls; calls whose instance is `erased` in the build environment (e.g. `testy()` with `TESTY_ENV=production`) are removed at build time
- **Design By Contract**: Preconditions, postconditions, and invariants

## Why Choose Testy?

### Traditional Approach
```javascript
// Basic assertion - limited debugging info
console.assert(user.age >= 18, "User must be adult");

// Manual logging - verbose and inconsistent
if (order.total <= 0) {
    console.error("Invalid order total:", order.total, "for order:", order.id);
    throw new Error("Order total must be positive");
}
```

### Testy Approach
```javascript
// Rich assertion with automatic context
assert(user.age >= 18)
    .msg("User must be adult")
    .with("user", user)
    .with("minimumAge", 18);

// Concise with powerful debugging
assert(order.total > 0)
    .msg("Order total must be positive: #{total}")
    .with("total", order.total)
    .with("order", order);
```

### Benefits Over Traditional Methods

| Traditional | Testy |
|-------------|--------|
| Basic error messages | Rich context with variable inspection |
| Manual debugging setup | Automatic expression breakdown |
| All-or-nothing enabling | Two-tier production/development strategy |
| Runtime performance impact | Build-time optimization available |
| Inconsistent error handling | Standardized assertion patterns |

## Quick Start

### Installation

```bash
npm install @cmdr-dev/testy
npm install --save-dev @cmdr-dev/testy-babel-plugin   # build-time transformation (required)
```

### Your First Assertion

```javascript
import { assert } from '@cmdr-dev/testy';

function processOrder(order) {
    // Production-safe assertion
    assert(order && order.id)
        .msg("Order must exist with valid ID")
        .with("order", order);
        
    // Your business logic here...
}
```

### When It Fails

If `order` has no `id` (e.g. `{ total: 5 }`), a `ValidationError` is thrown (message: `Order must exist with valid ID`). It carries the failed expression, the `with()` context and every intermediate value, which the runtime formatters render as rich debugging output, e.g. with `DefaultFormatter.format(error)`:
```
FAILED: Order must exist with valid ID
at <source location>

testy(order && order.id):
1. order && order.id → undefined ✗
2. order → {total: 5}
3. order.id → undefined ✗
4. order → {total: 5}

with("order", order):
1. order → {total: 5}
```

Evaluation short-circuits like JavaScript itself: if `order` is `null`, `order.id` is never evaluated and the call fails with a normal `ValidationError`; the skipped operand is listed as not evaluated:

```
testy(order && order.id):
1. order && order.id → null ✗
2. order → null ✗
3. order.id → (not evaluated)
```

(`GraphFormatter.format(error)` shows the same as a colored tree. In the default `fail-fast` mode the error is thrown without console output and you apply a formatter yourself; with a `reporter` or in `report-fast` mode the runtime formats the failure automatically, see [Configuration](#configuration).)

### Build Integration

Add Babel plugin to transform assertions:
```javascript
// babel.config.js
module.exports = {
    plugins: [
        ['@cmdr-dev/testy-babel-plugin']
    ]
};
```

## Core Concepts

### Two-Tier Assertion System

Testy provides two conventional assertion levels:

#### `assert()` - Production Assertions
- **Always enabled** - even in production
- **Lightweight checks** - minimal performance impact  
- **Critical safety** - prevent data corruption and security issues

```javascript
import { assert } from '@cmdr-dev/testy';

assert(userId && typeof userId === 'string')
    .msg("User ID must be valid string");
```

#### `testy()` - Development Assertions
- **Development/staging only** - disabled in production  
- **Comprehensive validation** - deep business rule checking
- **Rich debugging** - detailed context for troubleshooting

```javascript
import { testy } from '@cmdr-dev/testy';

testy(validateComplexBusinessRules(order))
    .msg("Complex business validation failed")
    .with("order", order)
    .with("validationReport", getValidationReport(order));
```

### Environment-Based Configuration

By default (built-in `production` environment, selected with `TESTY_ENV=production`):
- `assert()`: **Always enabled** (production-safe; mode `report-fast` in production)
- `testy()`: **Enabled in development**, **disabled in production** (mode `erased`)

These modes are enforced: when `TESTY_ENV=production` is set for the build, the Babel plugin removes `testy()` calls (mode `erased`); at runtime `__testy_validate` skips checks of `erased` / `disabled` instances and, in `report-fast` mode, logs a failed `assert()` instead of throwing. See [Configuration Modes](./testy-developer-config.md#configuration-modes).

```javascript
// Development: Both active
assert(condition);  // ✅ Active
testy(condition);   // ✅ Active

// Production: Only assert active  
assert(condition);  // ✅ Active
testy(condition);   // ❌ Disabled (removed at build time)
```

### Design By Contract

Use Testy to implement Design By Contract patterns:

```javascript
function calculateDiscount(order, customer) {
    // Preconditions
    assert(order && order.total > 0)
        .msg("Order must exist with positive total");
    
    assert(customer && customer.tier)
        .msg("Customer must exist with tier");
    
    // Business logic
    const discount = computeDiscount(order.total, customer.tier);
    
    // Postconditions
    assert(discount >= 0 && discount <= order.total)
        .msg("Discount must be between 0 and order total")
        .with("discount", discount)
        .with("orderTotal", order.total);
    
    return discount;
}
```

## API Reference

### DSL Methods

All assertion functions return a fluent DSL with these methods:

#### `.msg(template)`
Set a custom error message with variable interpolation:
```javascript
assert(age >= 21)
    .msg("Age must be at least 21, got #{age}")
    .with("age", age);
```

#### `.with(name, value)`
Add context variables for debugging:
```javascript
assert(users.length > 0)
    .msg("Must have active users")
    .with("users", users)
    .with("totalCount", users.length)
    .with("filters", activeFilters);
```

#### `.throws(ErrorType)`
Expect a specific error type:
```javascript
testy(parseConfig(invalidJson))
    .msg("Should throw SyntaxError for invalid JSON")
    .throws(SyntaxError);
```

> **Planned / not yet implemented**: `.throws()` is parsed and emitted, but the runtime does not check it yet. Only `ctx => ...` arrow functions are treated specially; other function arguments are evaluated as plain values.

### Configuration Options

When creating custom instances with `createTesty()`:

```javascript
import { createTesty } from '@cmdr-dev/testy';

const myAssert = createTesty({
    name: 'my-assert',           // Instance name
    enabled: true,               // Whether assertions are active
    formatter: customFormatter, // Custom error formatting (used when a failure is reported)
    reporter: customReporter    // Custom error reporting (called instead of throwing)
});
```

`formatter` must implement `{ format(error: ValidationError): string }` and `reporter` `{ report(formattedMessage: string, error: ValidationError): void }` (the `Formatter` / `Reporter` interfaces). With a `reporter`, a failed check calls `reporter.report(formatter.format(error), error)` and `__testy_validate` returns `false` instead of throwing (unless the reporter throws, like `FailFastReporter`). Without `formatter`, the `format.formatter` setting picks `DefaultFormatter` or `GraphFormatter`. If `enabled` is omitted, it is read live from the instance configuration (`getInstanceConfig(name).enabled`), so environment changes after import apply.

### Default Instances

The `@cmdr-dev/testy` package provides pre-configured instances:

```javascript
import { assert, testy } from '@cmdr-dev/testy';

// Roughly equivalent to (packages/testy/src/defaults.ts):
const assert = createTesty({ 
    name: 'assert', 
    get enabled() {   // resolved from configuration on each access
        const config = getInstanceConfig('assert');
        return config.enabled ?? (config.mode !== 'disabled' && config.mode !== 'erased');
    }
});

const testy = createTesty({ 
    name: 'testy', 
    get enabled() {
        const config = getInstanceConfig('testy');
        return config.enabled ?? (config.mode !== 'disabled' && config.mode !== 'erased');
    }
});
```

## Usage Patterns

### Pattern 1: Use Defaults (Recommended for Most Projects)

```javascript
import { assert, testy } from '@cmdr-dev/testy';

// Use throughout your application
function processPayment(amount, method) {
    assert(amount > 0).msg("Payment amount must be positive");
    testy(validatePaymentMethod(method)).msg("Invalid payment method");
}
```

### Pattern 2: Shared Module (For Customization)

Create a dedicated module for your application's assertions:

```javascript
// src/validation/testy.js
import { createTesty } from '@cmdr-dev/testy';

// Custom instances for this application
export const assert = createTesty({
    name: 'assert',
    enabled: true,
    formatter: myCustomFormatter,
    reporter: sendToMonitoring
});

export const testy = createTesty({
    name: 'testy', 
    enabled: process.env.NODE_ENV !== 'production',
    formatter: myDetailedFormatter
});

// Domain-specific instances
export const apiAssert = createTesty({
    name: 'api-assert',
    enabled: true,
    reporter: logToApiMetrics
});
```

Then import throughout your application:
```javascript
// business-logic/orders.js
import { assert, testy } from '../validation/testy.js';

// integration/api-client.js  
import { apiAssert } from '../validation/testy.js';
```

> **Detection rules**: the Babel plugin recognizes these imports because the module's file name (without extension) is exactly `testy` (default `babel.directImports.modulePatterns`: `testy`, `testies`; a pattern matches the whole import source, the file's base name, or the folder of an `index` module, never a substring, so `./testy-helpers.js` does not match) and the imported name is exactly `assert` or `testy` (default `babel.directImports.functionNames`). With the default configuration `assert` and `testy` are recognized, but `apiAssert` is **not**; until the `babel` section becomes configurable, export domain instances under a recognized name or create them with `createTesty` in the file that uses them. Inside a file, instances created with `createTesty` imported from `@cmdr-dev/testy` or `@cmdr-dev/testy-core` (or a subpath of either) are always recognized.

### Pattern 3: Domain-Specific Instances

Create specialized assertions for different areas:

```javascript
// Database assertions
const dbAssert = createTesty({
    name: 'db-assert',
    enabled: true,
    reporter: logToDatabaseMetrics
});

// API assertions  
const apiAssert = createTesty({
    name: 'api-assert',
    enabled: true,
    reporter: logToApiMetrics
});

// Security assertions
const securityAssert = createTesty({
    name: 'security-assert', 
    enabled: true,
    reporter: alertSecurityTeam
});
```

## Integration & Setup

### Babel Plugin Integration

The Babel plugin transforms assertions at build time for optimal performance:

```javascript
// babel.config.js
module.exports = {
    plugins: [
        ['@cmdr-dev/testy-babel-plugin']
    ]
};
```

The plugin uses the `babel` section of Testy's configuration (currently always the built-in defaults; there is no `.testy.json` file) for:
- Client factory detection patterns
- Direct import detection patterns  
- Debug settings

Plugin options: `enabled`, `moduleFormat` (`'esm' | 'cjs' | 'auto'`) and `includeImports`; see [Plugin Options](./testy-developer-config.md#plugin-options).

#### Environment-Specific Configuration

```javascript
// babel.config.js
module.exports = function(api) {
    api.cache(true);

    return {
        plugins: [
            ['@cmdr-dev/testy-babel-plugin', { enabled: true, moduleFormat: 'esm' }]
            // The Testy environment comes from TESTY_ENV (not Babel's env): set it for the
            // build (e.g. TESTY_ENV=production) to erase `erased` instances such as testy()
        ]
    };
};
```

### CLI Tool Integration

For post-build transformation or legacy projects:

```bash
# Transform files after build (in place, which requires --overwrite)
npx testy-cli transform "dist/**/*.js" --format esm --overwrite

# Preview changes (inputs are files or glob patterns, not directories)
npx testy-cli transform "src/**/*.js" --dry-run --verbose
```

### Webpack Integration

```javascript
// webpack.config.js
module.exports = {
    module: {
        rules: [
            {
                test: /\.(js|ts)$/,
                use: {
                    loader: 'babel-loader',
                    options: {
                        presets: ['@babel/preset-typescript'],   // needed for .ts files
                        plugins: [
                            ['@cmdr-dev/testy-babel-plugin']
                        ]
                    }
                }
            }
        ]
    }
};
```

### TypeScript Integration

Testy works seamlessly with TypeScript:

```typescript
import { assert, testy } from '@cmdr-dev/testy';

interface User {
    id: string;
    age: number;
}

function processUser(user: User): void {
    assert(user.age >= 0)
        .msg("User age cannot be negative")
        .with("user", user);
}
```

## Examples & Recipes

### Business Logic Validation

```typescript
// Order processing with defensive assertions
function processOrder(order: Order, customer: Customer): OrderResult {
    // Preconditions
    assert(order && order.items.length > 0)
        .msg("Order must exist with items")
        .with("order", order);
    
    assert(customer && customer.id)
        .msg("Customer must be valid")
        .with("customer", customer);
    
    // Business rules
    const total = calculateTotal(order.items);
    
    assert(total > 0)
        .msg("Order total must be positive")
        .with("total", total)
        .with("items", order.items);
    
    // Development-only complex validation
    testy(validateBusinessRules(order, customer))
        .msg("Complex business rule validation failed")
        .with("order", order)
        .with("customer", customer)
        .with("appliedRules", getAppliedRules(order));
    
    return { orderId: generateId(), total };
}
```

### API Response Validation

```typescript
// External API contract validation
async function fetchUserData(userId: string): Promise<User> {
    const response = await fetch(`/api/users/${userId}`);
    const data = await response.json();
    
    // API contract assertions
    assert(data && data.id)
        .msg("API response must include user ID")
        .with("response", data)
        .with("userId", userId);
    
    assert(typeof data.email === 'string')
        .msg("User email must be string")
        .with("data", data);
    
    // Development validation
    testy(validateUserSchema(data))
        .msg("User data failed schema validation")
        .with("data", data)
        .with("schema", getUserSchema());
    
    return data;
}
```

### Data Integrity Checks

```typescript
// Database operations with integrity checks
class UserRepository {
    async updateUser(userId: string, updates: Partial<User>): Promise<User> {
        // Input validation
        assert(userId && typeof userId === 'string')
            .msg("User ID must be valid string")
            .with("userId", userId);
        
        assert(Object.keys(updates).length > 0)
            .msg("Updates cannot be empty")
            .with("updates", updates);
        
        const existingUser = await this.findById(userId);
        
        // State validation
        assert(existingUser)
            .msg("User must exist before update")
            .with("userId", userId);
        
        const updatedUser = await this.performUpdate(userId, updates);
        
        // Postcondition validation
        assert(updatedUser.id === userId)
            .msg("Updated user ID must match original")
            .with("originalId", userId)
            .with("updatedUser", updatedUser);
        
        return updatedUser;
    }
}
```

### Testing Framework Integration

```javascript
// Using Testy in test frameworks
describe('User Service', () => {
    it('should create valid user', () => {
        const userData = { name: 'John', email: 'john@example.com' };
        const user = userService.createUser(userData);
        
        // Use testy for rich test assertions
        testy(user && user.id)
            .msg("Created user should have ID")
            .with("user", user)
            .with("userData", userData);
        
        testy(user.createdAt instanceof Date)
            .msg("User should have creation timestamp")
            .with("user", user);
    });
});
```

### Error Handling Patterns

```typescript
// Custom error handling with Testy
function processPayment(payment: Payment): PaymentResult {
    try {
        assert(payment.amount > 0)
            .msg("Payment amount must be positive")
            .with("payment", payment);
        
        return processPaymentInternal(payment);
        
    } catch (error) {
        if (error instanceof ValidationError) {   // import { ValidationError } from '@cmdr-dev/testy'
            // Log assertion failures with context
            logger.error('Payment validation failed', {
                error: error.message,
                context: error.context,
                payment: payment
            });
            
            throw new PaymentValidationError(error.message);
        }
        throw error;
    }
}
```

### Configuration Examples

```javascript
// Advanced configuration examples
const productionAssert = createTesty({
    name: 'production-assert',
    enabled: true,
    formatter: {
        // Sanitize sensitive data for production logs
        format: (error) => `Validation failed: ${error.message}`
    },
    reporter: {
        // Send to monitoring service
        report: (formattedMessage, error) => monitoringService.reportError(formattedMessage, error)
    }
});

const developmentTesty = createTesty({
    name: 'development-testy',
    enabled: process.env.NODE_ENV === 'development',
    formatter: GraphFormatter,     // from '@cmdr-dev/testy': rich tree output
    reporter: FailFastReporter     // from '@cmdr-dev/testy': console.error + throw
});
```

Without a reporter (default `fail-fast` mode), format the thrown error explicitly:

```javascript
import { GraphFormatter, ValidationError } from '@cmdr-dev/testy';

try {
    runCheckout(order);
} catch (error) {
    if (error instanceof ValidationError) {
        console.error(GraphFormatter.format(error));
    }
    throw error;
}
```

---

## Configuration

Testy uses a unified configuration system that supports environment-specific settings, runtime overrides, and build tool integration.

For complete configuration documentation, see the **[Testy Configuration Guide](./testy-developer-config.md)**, which covers:

- **Quick Start**: Generating a config file and applying it with `overrideTestyConfig()`
- **Environment Configuration**: Production vs development settings
- **Build Integration**: Babel and CLI tool setup
- **Runtime Configuration**: Dynamic instance management
- **Debugging**: Configuration troubleshooting

### Basic Configuration

Testy needs no configuration file (there is no `.testy.json`). Defaults live in `packages/shared/src/default-config.ts`; select an environment with `TESTY_ENV` and adjust runtime settings programmatically:

```javascript
import { overrideTestyConfig } from '@cmdr-dev/testy';

overrideTestyConfig({
    format: {
        colors: 'auto',      // 'auto' (default): colors only on capable terminals; true: always; false: never
        formatter: 'graph'   // 'default' | 'graph'
    }
});
```

The built-in `production` environment keeps `assert()` enabled for critical safety checks (mode `report-fast`: failures are logged, execution continues) while marking `testy()` as `erased` (removed at build time when the build runs with `TESTY_ENV=production`, otherwise skipped at runtime).

## Next Steps

- **Get Started**: Install Testy and try the quick start examples
- **Configuration**: Review the [Configuration Guide](./testy-developer-config.md) for setup details
- **Integration**: Set up Babel plugin or CLI tool for your build process
- **Patterns**: Adopt the shared module pattern for team consistency

For technical implementation details, see the [architecture documentation](./testy-layered-architecture.md) and [transformation model](./testy-transformation-architecture.md).
