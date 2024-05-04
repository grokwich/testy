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
expect(result).satisfies(validateResult);

// Detailed embedded tests, disabled in production
testy(() => complexValidation())
  .with('details', getValidationDetails())
  .msg('Validation failed with details: #{details}');
```

### Fluent API with Chaining

```typescript
import { verify } from '@cmdr-dev/testy';

verify(response.status)
  .context('API Authentication')
  .satisfies(status => status >= 200 && status < 300)
  .msg(`API returned error status ${response.status}`);

verify(user.canAccess(resource))
  .with('user', user)
  .with('resource', resource)
  .with('permissions', user.permissions)
  .msg(`User #{user.name} lacks permission to access #{resource.name}`);
```

### Type-Specific Verifications

```typescript
// String verification
verify(email).matches(/^[^@]+@[^@]+\.[^@]+$/);

// Array verification
verify(users).includes(expectedUser);

// Object verification
verify(response).hasProperty('data');

// Exception verification
verify(() => riskyFunction()).throws(ValidationError);
```

### Custom Validation with Satisfies

```typescript
// Simple predicate
verify(userAge).satisfies(age => age >= 18);

// Complex validation with custom messaging
verify(user).satisfies(user => {
  if (!user.email) return { valid: false, message: "Email is required" };
  if (!user.name) return { valid: false, message: "Name is required" };
  return { valid: true };
});

// Using with external validation libraries
import { z } from 'zod';

const userSchema = z.object({
  name: z.string().min(1),
  email: z.string().email()
});

verify(user).satisfies(u => {
  const result = userSchema.safeParse(u);
  return {
    valid: result.success,
    message: result.success ? undefined : result.error.message
  };
});
```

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
// Automatically works with promises
verify(asyncFunction()).eventually();

// Promise-specific chain methods
interface PromiseVerifyChain<T extends Promise<U>, U> extends VerifyChain<T> {
  resolves(): VerifyChain<U>;
  rejects(): VerifyChain<Error>;
  eventually(timeout?: number): VerifyChain<U>;
}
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

The function is only evaluated when verifications are enabled.

## Error Reporting Format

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

1. **Lazy Evaluation**: Only compute expensive expressions when necessary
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
