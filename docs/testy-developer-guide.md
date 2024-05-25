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
- **Zero-to-Minimal Overhead**: Build-time optimization for production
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
    .msg("Order total must be positive: #{order.total}")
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

If `order` is `null`, you get rich debugging output:
```
AssertionError: Order must exist with valid ID

Expression: order && order.id
Result: false

Context:
  order: null

Source: processOrder.js:4:5
```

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

By default:
- `assert()`: **Always enabled** (production-safe)
- `testy()`: **Enabled in development**, **disabled in production**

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
testy(() => parseConfig(invalidJson))
    .throws(SyntaxError)
    .msg("Should throw SyntaxError for invalid JSON");
```

### Configuration Options

When creating custom instances with `createTesty()`:

```javascript
import { createTesty } from '@cmdr-dev/testy-core';

const myAssert = createTesty({
    name: 'my-assert',           // Instance name
    enabled: true,               // Whether assertions are active
    formatter: customFormatter, // Custom error formatting
    reporter: customReporter    // Custom error reporting
});
```

### Default Instances

The `@cmdr-dev/testy` package provides pre-configured instances:

```javascript
import { assert, testy } from '@cmdr-dev/testy';

// Equivalent to:
const assert = createTesty({ 
    name: 'assert', 
    enabled: true 
});

const testy = createTesty({ 
    name: 'testy', 
    enabled: process.env.NODE_ENV !== 'production' 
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
import { createTesty } from '@cmdr-dev/testy-core';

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

The plugin automatically reads your `.testy.json` configuration for:
- Client factory detection patterns
- Direct import detection patterns  
- Environment-specific behavior
- Debug settings

#### Environment-Specific Configuration

```javascript
// babel.config.js
module.exports = function(api) {
    const isProduction = api.env('production');
    
    return {
        plugins: [
            ['@cmdr-dev/testy-babel-plugin']
            // Plugin reads .testy.json automatically
            // Environment handling done through .testy.json environments section
        ]
    };
};
```

### CLI Tool Integration

For post-build transformation or legacy projects:

```bash
# Transform files after build
npx testy-cli transform dist/**/*.js --format esm --overwrite

# Preview changes
npx testy-cli transform src/ --dry-run --verbose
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

```javascript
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

```javascript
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

```javascript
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

```javascript
// Custom error handling with Testy
function processPayment(payment: Payment): PaymentResult {
    try {
        assert(payment.amount > 0)
            .msg("Payment amount must be positive")
            .with("payment", payment);
        
        return processPaymentInternal(payment);
        
    } catch (error) {
        if (error instanceof AssertionError) {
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
    formatter: (error) => {
        // Sanitize sensitive data for production logs
        return `Validation failed: ${error.message}`;
    },
    reporter: (error) => {
        // Send to monitoring service
        monitoringService.reportError(error);
    }
});

const developmentTesty = createTesty({
    name: 'development-testy',
    enabled: process.env.NODE_ENV === 'development',
    formatter: (error) => {
        // Rich formatting for development
        return `
${error.message}

Expression: ${error.expression}
Context: ${JSON.stringify(error.context, null, 2)}
Stack: ${error.stack}
        `;
    },
    reporter: (error) => {
        // Log to console in development
        console.error(error.message);
    }
});
```

---

## Configuration

Testy uses a unified configuration system that supports environment-specific settings, runtime overrides, and build tool integration.

For complete configuration documentation, see the **[Testy Configuration Guide](./testy-developer-config.md)**, which covers:

- **Quick Start**: Bootstrap `.testy.json` configuration
- **Environment Configuration**: Production vs development settings
- **Build Integration**: Babel and CLI tool setup
- **Runtime Configuration**: Dynamic instance management
- **Debugging**: Configuration troubleshooting

### Basic Configuration

Create a `.testy.json` file in your project root:

```json
{
  "runtime": {
    "instances": {
      "assert": { "enabled": true },
      "testy": { "enabled": true }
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

This ensures `assert()` stays enabled in production for critical safety checks, while `testy()` is disabled for performance.

## Next Steps

- **Get Started**: Install Testy and try the quick start examples
- **Configuration**: Review the [Configuration Guide](./testy-developer-config.md) for setup details
- **Read More**: Check out the [Power Assert Demo](../packages/demo-bug-detection/) for realistic examples
- **Integration**: Set up Babel plugin or CLI tool for your build process
- **Patterns**: Adopt the shared module pattern for team consistency

For technical implementation details, see the [architecture documentation](./testy-layered-architecture.md) and [transformation model](./testy-transformation-architecture.md).
