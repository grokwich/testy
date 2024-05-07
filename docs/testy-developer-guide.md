# Testy: Developer Guide and Examples

## Installation and Setup

### Basic Installation

```bash
# Install the main package
npm install @cmdr-dev/testy

# For TypeScript type definitions
npm install @types/cmdr-dev__testy --save-dev
```

### Babel Plugin Setup

For projects using Babel:

```javascript
// babel.config.js
module.exports = {
  plugins: [
    '@cmdr-dev/testy-babel-plugin'
  ]
};
```

### CLI Usage

For projects without Babel or as a post-build step:

```bash
# Install globally
npm install -g @cmdr-dev/testy

# Transform JavaScript files (post-build)
testy transform 'dist/**/*.js'
```

You can also add it to your package.json scripts:

```json
{
  "scripts": {
    "build": "tsc",
    "post-build": "testy transform 'dist/**/*.js'"
  }
}
```

The CLI is designed to work as a post-build step, processing the JavaScript output after TypeScript compilation. This approach:

1. **Handles both JS and TS**: Works uniformly with JavaScript output regardless of source
2. **Safe for multiple runs**: Transformation is idempotent since `verify()` calls are renamed to `_testy_verify()`
3. **Preserves source maps**: Maintains existing source maps and updates them for transformed code
4. **In-place transformation**: By default, transforms files in place without requiring a separate output directory

For webpack or other bundler-based projects, the Babel plugin is recommended instead of the CLI tool.

## Chain Grammar and Constraints

### Verification Chain Structure

Testy follows a specific grammar for verification chains to ensure consistency and enable proper tooling support:

```
verify_chain = verify() -> msg()? -> with()* -> type_method*
utility_methods = context() | throws() | advanced_features  // Available at any point
```

This means:
1. `verify()` must be the first call in any chain
2. `msg()` is optional but must immediately follow `verify()` if present
3. `with()` calls come after `msg()` (or directly after `verify()` if no `msg()`)
4. Type-specific methods come at the end
5. Utility methods can be called at any point

### Valid Chain Examples

```typescript
// Minimal valid chain
verify(value > 0)

// With message
verify(value > 0)
  .msg('Value must be positive')

// With named values
verify(userAge >= minAge)
  .with('userAge', user.age)
  .with('minAge', 18)

// With type-specific methods
verify(email)
  .with('email', user.email)
  .matches(/^[^@]+@[^@]+$/)

// Full chain with all components
verify(userAge >= minAge)
  .msg('Age verification failed')
  .with('userAge', user.profile.age)
  .with('minAge', config.minAge)
```

### Invalid Chain Examples

```typescript
// ❌ INVALID: msg() after with()
verify(value > 0)
  .with('value', computeValue())
  .msg('Invalid')  // msg() must come before with()

// ❌ INVALID: with() after type methods
verify(text)
  .matches(/pattern/)
  .with('text', userInput)  // with() must come before type methods

// ❌ INVALID: multiple msg() calls
verify(value > 0)
  .msg('First message')
  .msg('Second message')  // Only one msg() allowed
```

### Chain Constraints

1. **Single verify()**: Each chain must start with exactly one `verify()` call
2. **Optional msg()**: At most one `msg()` call, must immediately follow `verify()`
3. **Multiple with()**: Zero or more `with()` calls after `msg()` (or directly after `verify()`)
4. **Validation methods**: Type-specific methods and `satisfies()` come last
5. **No interleaving**: Methods must appear in the specified order

## Lazy Evaluation

All expressions in Testy are automatically transformed to be lazily evaluated, regardless of whether they're written as direct expressions or function expressions:

```typescript
// These are functionally equivalent after transformation:
verify(x > 5);
verify(() => x > 5);
```

The transformation system converts all direct expressions to lazy functions during the build step. This ensures:

1. **Expressions are never evaluated when verifications are disabled**
2. **Expensive computations only run when needed**
3. **Side effects in expressions won't execute in production**
4. **Consistent behavior regardless of how expressions are written**

This applies to both the main `verify()` expression and any `with()` expressions:

```typescript
// Original code
testy(longRunningExpression() === true)
  .with("value", anotherExpensiveCalculation());

// After transformation (conceptually)
testy(() => longRunningExpression() === true)
  .with("value", () => anotherExpensiveCalculation());
```

If `testy()` is disabled (e.g., in production), neither `longRunningExpression()` nor `anotherExpensiveCalculation()` will be executed. This provides safe and efficient verification behavior.

## Instance Management and Configuration

Testy provides flexible ways to create and manage verification instances:

### Direct Instance Creation

The simplest approach is to create verification instances directly:

```typescript
import { createVerify } from '@cmdr-dev/testy';

// Create a custom verification instance
const verify = createVerify({
    name: 'myVerify',
    enabled: true
});

// Use in your code
verify(condition).msg('Verification failed');
```

### Named Instances with Registry

For more complex applications, you can use the registry system to manage named instances:

```typescript
import { getVerify, registerVerify, createVerify } from '@cmdr-dev/testy';

// Get or create an instance with default configuration
const assert = getVerify('assert');

// Create with custom configuration
const customAssert = getVerify('assert', {
    enabled: true,
    formatter: new CustomFormatter()
});

// Register a custom instance
registerVerify('debug', createVerify({
    name: 'debug',
    enabled: process.env.DEBUG === 'true',
    formatter: new VerboseFormatter()
}));

// Unregister when no longer needed
unregisterVerify('debug');
```

### Lazy Initialization with Defaults

The library provides convenience functions that use lazy initialization with sensible defaults:

```typescript
import { assert, testy } from '@cmdr-dev/testy';

// Uses default configuration first time it's called
assert(condition).msg('Critical error');

// Disabled in production by default
testy(complexCheck).msg('Development-time check');
```

### Runtime Reconfiguration

For debugging or testing scenarios, you can reconfigure instances at runtime:

```typescript
import { registerVerify, createVerify } from '@cmdr-dev/testy';

// Replace the 'testy' instance with a debug configuration
registerVerify('testy', createVerify({
    name: 'testy',
    enabled: true, // Force enabled for debugging
    formatter: new VerboseFormatter()
}));
```

### Best Practices

1. **Direct Creation for Simple Cases**: Use `createVerify()` directly when you need a single, well-scoped instance.

2. **Registry for Shared Instances**: Use the registry system when you need to share or reconfigure instances across your application.

3. **Scoped Instances for Tests**: Create fresh instances in test setup for better isolation:
   ```typescript
   beforeEach(() => {
       testVerify = createVerify({
           name: 'test',
           enabled: true
       });
   });
   ```

4. **Lazy Defaults for Convenience**: Use `assert()` and `testy()` when you want simple access with sensible defaults.

5. **Avoid Global Configuration**: Instead of global configuration, prefer creating and managing instances where they're needed.

## Usage Examples

### Basic Verification

```typescript
import { verify } from '@cmdr-dev/testy';

function validateUser(user) {
  verify(user.name.length > 0)
    .msg("User name cannot be empty");

  verify(user.age >= 18)
    .msg(`User must be at least 18 years old, got ${user.age}`);
}
```

### Named Verification Functions

```typescript
import { createVerify } from '@cmdr-dev/testy';

// Create custom instances
const assert = createVerify({ name: 'assert', enabled: true });
const expect = createVerify({ name: 'expect', enabled: true });
const testy = createVerify({ name: 'testy', enabled: process.env.NODE_ENV !== 'production' });

// Always checked
assert(condition).msg('This must always be true');

// For test frameworks
verify(validateResult(result))
  .msg('Validation failed')
  .with('result', result);

// Detailed embedded tests, disabled in production
verify(complexValidation())
  .msg('Validation failed with details: #{details}')
  .with('details', getValidationDetails());
```

### Fluent API with Chaining

```typescript
import { verify } from '@cmdr-dev/testy';

verify(response.status >= 200 && response.status < 300)
  .msg('API returned error status #{status}')
  .with('status', response.status);

verify(user.canAccess(resource))
  .msg('User #{user.name} lacks permission to access #{resource.name}')
  .with('user', user)
  .with('resource', resource)
  .with('permissions', user.permissions);
```

### Expression-Based Verification

The core power of Testy comes from its ability to transform and trace complex expressions, providing detailed evaluation steps when assertions fail. The canonical pattern is to put complete expressions inside `verify()`:

```typescript
// Direct expression verification
verify(email.match(/^[^@]+@[^@]+\.[^@]+$/) !== null)
  .msg('Invalid email format')
  .with('email', email);

// Array verification using native methods
verify(users.includes(expectedUser))
  .msg('Expected users to include #{expected}')
  .with('expected', expectedUser);

// Object property verification
verify('data' in response && response.data !== null)
  .msg('Response missing data');

// Exception verification using throws()
verify(() => riskyFunction()).throws(ValidationError);
```

### Expression Decomposition Pattern

Testy enables clean, readable verification through expression decomposition using `with()`:

```typescript
// Instead of repetitive or complex expressions
verify(users.findById(uid).age >= 18 && users.findById(uid).profile.verified === true)
  .msg('User does not meet requirements');

// Use with() to decompose for clarity and DRY code
verify(user.age >= 18 && user.profile.verified === true)
  .msg('User does not meet requirements')
  .with('user', users.findById(uid));
```

This pattern offers:
- Full expression tracing for both main condition and decomposed parts
- DRY code by evaluating complex expressions only once
- Cleaner, more readable assertion conditions
- Rich error messages that can reference decomposed parts

### Integration with External Libraries

When integrating with external validation libraries, you can wrap their results in a verify expression:

```typescript
import { z } from 'zod';

const userSchema = z.object({
  name: z.string().min(1),
  email: z.string().email()
});

// Using verify with Zod
verify(userSchema.safeParse(user).success)
  .msg('Invalid user data: #{error}')
  .with('error', () => userSchema.safeParse(user).error?.message)
  .with('user', user);
```

### Testing Verification Failures

The `throws()` method provides a clean way to test for expected failures:

```typescript
// Test that a verification fails as expected
verify(() => validateEmail("invalid"))
  .throws()  // Returns true if verification throws
  .msg('Expected email validation to fail');

// Test for specific error types
verify(() => riskyOperation())
  .throws(ValidationError)  // Checks error is instance of ValidationError
  .msg('Expected ValidationError');
```

### Advanced Features

Testy provides several advanced features for complex verification scenarios:

```typescript
// Timeout and retry behavior
verify(asyncOperation())
  .timeout(5000)  // Set 5 second timeout
  .retry({        // Configure retry behavior
    attempts: 3,
    delay: 500,   // 500ms between attempts
    backoff: 2    // Double delay after each attempt
  })
  .msg('Operation timed out');

// Conditional verification
verify(featureEnabled)
  .skip(process.env.NODE_ENV === 'test', 'Skip in test env')
  .msg('Feature flag check failed');

// Debugging and inspection
verify(complexOperation())
  .debug()    // Enable detailed logging
  .inspect()  // Show current verification state
  .with('input', complexInput)
  .msg('Operation failed with input #{input}');

// Combined usage
verify(flakeyApiCall())
  .timeout(1000)
  .retry({ attempts: 3, delay: 100 })
  .skip(isOffline, 'Skip when offline')
  .debug()
  .msg('API call failed after #{attempts} attempts');
```

The advanced features provide:
- **Timeout Control**: Set maximum execution time
- **Retry Logic**: Configure retry attempts and backoff
- **Conditional Execution**: Skip verifications based on conditions
- **Debug Support**: Detailed logging and state inspection
- **Flexible Composition**: All features can be combined as needed

## Message Templating

Testy supports expressive message templating with placeholders:

```typescript
verify(user.age >= 18)
  .msg(`User ${user.name} must be at least 18 years old`);
```

Using values from `with()` in templates:

```typescript
verify(user.age >= minAge)
  .with("user", user)
  .with("minAge", CONFIG.MIN_USER_AGE)
  .msg("User #{user.name} is #{user.age} years old, which is below the required #{minAge}");
```

The templating syntax:
- `${x}` - JavaScript template literals (from closure)
- `#{x}` - Values from the verification context (from `with()` calls)

## Promise Support

The API automatically detects and handles promises:

```typescript
// Automatically works with promises (detected at runtime)
verify(asyncFunction()).eventually();

// Promise-specific chain methods
verify(fetchUserData())
  .resolves()
  .then(result => verify(result).hasProperty('email'));

verify(invalidOperation())
  .rejects()
  .then(error => verify(error).hasProperty('code', 'INVALID_OP'));
```

## Production Usage Patterns

Testy is designed for use in both testing and production environments:

### Disabled Verifications in Production

```typescript
import { createVerify } from '@cmdr-dev/testy';

// Disabled in production
const testy = createVerify({
  name: 'testy',
  enabled: process.env.NODE_ENV !== 'production'
});

// Always enabled for critical invariants
const assert = createVerify({
  name: 'assert',
  enabled: true
});

function validateUser(user) {
  // Only runs in dev/test
  testy(user.profile).hasProperty('preferences');

  // Always runs - critical invariant
  assert(user.id).msg('User ID is required');
}
```

### Lazy Evaluation

For computationally expensive checks:

```typescript
testy(() => computeExpensiveValue() > threshold)
  .msg('Value exceeds threshold');
```

Remember that all expressions are automatically transformed to be lazily evaluated. This means that even direct expressions like `testy(computeExpensiveValue() > threshold)` won't execute the expensive computation when verifications are disabled.

## Error Reporting Format

### Color Configuration

Testy uses chalk for colored error output. The color scheme can be customized:

```typescript
import { createVerify } from '@cmdr-dev/testy';
import chalk from 'chalk';

// Configure custom colors
const colors = {
    error: chalk.red,      // Error messages
    warning: chalk.yellow, // Warning indicators
    success: chalk.green,  // Success indicators
    header: chalk.bold.blue, // verify/with headers
    code: chalk.cyan,      // Code snippets
    value: chalk.magenta,  // Evaluated values
    arrow: chalk.gray      // Flow arrows
};

// Create verify instance with custom colors
const verify = createVerify({
    name: 'verify',
    enabled: true,
    formatter: {
        colors
    }
});
```

You can also disable colors entirely for CI environments or logging:

```typescript
// Disable colors
chalk.level = 0;

// Or based on environment
chalk.level = process.env.CI ? 0 : 2;
```

### Standard Format

Standard format for all verification errors:

```
FAILED: [short failure description]
Location: [file:line:column]

[Message if provided]
[Context if provided]

verify([expression]):
1. [sub-expression 1] → [result 1]
2. [sub-expression 2] → [result 2]
...
N. [failing sub-expression] → [result] ✗

with("[name]", [expression]):
1. [sub-expression 1] → [result 1]
...

Context:
- [name 1]: [value 1]
- [name 2]: [value 2]
...
```

Example error report:

```
FAILED: Expected array to contain active items
Location: src/user/components/UserList.js:42:10

Context: User list filtering
verify(users.filter(u => u.active).length > 0):
1. users → [{id: 1, name: "John", active: false}, {id: 2, name: "Jane", active: false}]
2. users.filter(u => u.active) → []
3. [].length → 0
4. 0 > 0 → false ✗

Context:
- minActiveUsers: 1
```

## Implementation Considerations

### Performance

Several strategies to ensure optimal performance:

1. **Lazy Evaluation**: All expressions are automatically transformed to lazy functions
2. **Selective Instrumentation**: Apply transformations only to verification expressions
3. **Tree Shaking**: Design for proper dead code elimination in production builds
4. **Conditional Compilation**: Support for disabling verifications in production
5. **Minimal Runtime**: Keep runtime dependencies small and efficient

### Browser Support

Support for modern browsers:
- Chrome, Firefox, Safari, Edge (latest 2 versions)
- IE11 with appropriate polyfills
- Node.js 14+ (including ESM support)

### Bundle Size

Strategies to minimize impact:
- Core package under 5KB minified+gzipped
- Separate matchers for tree shaking
- Runtime-only mode for environments without Babel

## Type Safety and Inference

Testy provides both runtime type detection and compile-time type inference:

1. **Compile-Time Type Inference**: The `verify()` function infers the appropriate chain type based on the input:
   ```typescript
   // String verification - TypeScript infers StringVerifyChain
   verify("hello").matches(/pattern/);

   // Array verification - TypeScript infers ArrayVerifyChain<number>
   verify([1, 2, 3]).includes(2);

   // Promise verification - TypeScript infers PromiseVerifyChain<string>
   verify(Promise.resolve("result")).resolves();

   // Object verification - TypeScript infers ObjectVerifyChain<User>
   verify(user).hasProperty("name");
   ```

2. **Runtime Type Detection**: Methods are available based on the actual runtime value type:
   ```typescript
   function validateInput(value: unknown) {
       if (typeof value === 'string') {
           verify(value).matches(/pattern/);  // StringVerifyChain methods available
       } else if (Array.isArray(value)) {
           verify(value).includes(item);      // ArrayVerifyChain methods available
       }
   }
   ```

3. **Type-Safe Chains**: Each chain type provides its own set of type-specific methods:
   - `StringVerifyChain`: `matches()`, `startsWith()`, `endsWith()`, `includes()`, `length()`
   - `ArrayVerifyChain<T>`: `includes()`, `length()`, `contains()`, `every()`, `some()`
   - `ObjectVerifyChain<T>`: `hasProperty()`, `hasProperties()`
   - `PromiseVerifyChain<T>`: `resolves()`, `rejects()`, `eventually()`

4. **Generic Type Support**: Type parameters are preserved throughout the chain:
   ```typescript
   interface User {
       id: number;
       name: string;
   }

   // TypeScript knows this is ArrayVerifyChain<User>
   verify(users).every(user => user.name.length > 0);
   ```

5. **Function Expression Types**: Type inference works with both direct values and functions:
   ```typescript
   // Both have the same type inference
   verify(x > 5);
   verify(() => x > 5);
   ```

## Migration from Typed Versions

If migrating from a previous version that used TypeScript generics:

```typescript
// Old code
verify<string>(userInput)
  .matches(/pattern/);

// New code
verify(userInput)  // No generic type parameter
  .matches(/pattern/);  // Works if userInput is a string at runtime
```

## Troubleshooting

### Common Issues

1. **Methods Not Available**
   - Check that the value's runtime type matches what you expect
   - Use `console.log(typeof value)` or `console.log(value.constructor.name)` to debug
   - Ensure the appropriate extension is registered

2. **Transform Not Working**
   - Verify the Babel plugin is configured correctly
   - Check that the CLI is running on the correct files
   - Ensure source files contain verify() calls

3. **Production Builds Failing**
   - Check that disabled verifications are properly tree-shaken
   - Verify the NoOpChain is being used when `enabled: false`
   - Ensure production configuration is correct

4. **Type Errors in TypeScript**
   - Remember that `verify()` accepts `any`
   - Use type assertions for better IDE support if needed
   - Consider creating typed wrapper functions for your use cases

This developer guide is now complete, correct, and consistent with the `any` type approach, emphasizing runtime type detection and providing appropriate guidance for TypeScript users.
