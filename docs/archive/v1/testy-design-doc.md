# Testy: Type-Safe Assertion Library Design

## Overview

Testy is a TypeScript/JavaScript assertion library inspired by Groovy Power Assert, designed to provide clear, detailed feedback when assertions fail. The library focuses on type safety, extensibility, and developer experience.

Testy aims to solve several common problems in assertion libraries:

1. **Unclear Failure Messages**: Standard assertions often provide minimal context about why a test failed
2. **Non-type-safe APIs**: Many libraries lack proper TypeScript support
3. **Limited Expression Evaluation**: Most libraries can't show intermediate values in complex expressions
4. **Poor Production Integration**: Testing tools are often not designed for use in production code

## Core Concepts

1. **Named verification functions** with different semantic meanings:
   - `assert`: Invariants that must be true in all environments
   - `expect`: Test expectations within test frameworks
   - `testy`: Embedded white-box verifications

2. **Fluent API** with method chaining for building complex verifications
   - Consistent verification flow
   - Type-aware methods
   - Extensible verification types

3. **Power Assert capabilities** via recursive AST transformation
   - Single-pass expression evaluation that preserves semantics
   - Detailed expression breakdown in error messages  
   - Step-by-step evaluation display for clear failure reporting

4. **Configurable verification behavior**
   - Enable/disable verification execution
   - Named configuration contexts
   - Lazy evaluation

## Installation and Setup

### Basic Installation

```bash
# Install the main package
npm install @grokwich/testy

# For TypeScript type definitions
npm install @types/grokwich__testy --save-dev
```

### Babel Plugin Setup

For projects using Babel:

```javascript
// babel.config.js
module.exports = {
  plugins: [
    '@grokwich/testy-babel-plugin'
  ]
};
```

### CLI Usage

For projects without Babel or as a post-build step:

```bash
# Install globally
npm install -g @grokwich/testy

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

## Package Structure

Testy uses a monorepo structure with a single published package that includes all functionality. This provides a smooth user experience while maintaining clean code separation.

### Monorepo Organization

```
testy/
├── packages/
│   ├── core/              # Core functionality
│   ├── matchers/          # Extended verification matchers
│   ├── babel-plugin/      # AST transformation
│   ├── cli/               # Command-line interface
│   └── testy/             # Main umbrella package
├── package.json           # Root package.json
├── lerna.json            # Monorepo management
└── README.md
```

### Package Names and Structure

- `@grokwich/testy` - Main package that users install
- Internal packages (not published independently):
  - `@grokwich/testy-core`
  - `@grokwich/testy-matchers`
  - `@grokwich/testy-babel-plugin` 
  - `@grokwich/testy-cli`

### Package: `@grokwich/testy-core`

**Responsibilities:**
- Core verification function implementation
- Base types and interfaces
- Configuration management
- Error reporting

**Key Files:**
```
@grokwich/testy-core/
├── src/
│   ├── verify.ts          // Main verification function
│   ├── config.ts          // Configuration options
│   ├── types.ts           // Type definitions
│   ├── reporting.ts       // Error reporting utilities
│   └── errors.ts          // Error handling
```

### Package: `@grokwich/testy-matchers`

**Responsibilities:**
- Extended verification capabilities (matches, throws, etc.)
- Specialized matcher implementations
- Type-specific verification extensions

**Key Files:**
```
@grokwich/testy-matchers/
├── src/
│   ├── index.ts           // Main exports
│   ├── string.ts          // String matchers
│   ├── array.ts           // Array matchers
│   ├── object.ts          // Object matchers
│   ├── exception.ts       // Exception matchers
│   └── type-matchers.ts   // Type verification
```

### Package: `@grokwich/testy-babel-plugin`

**Responsibilities:**
- Recursive AST transformation for Power Assert
- Single-pass expression evaluation
- Preserving semantics of non-idempotent operations
- Code instrumentation for detailed reporting

**Key Files:**
```
@grokwich/testy-babel-plugin/
├── src/
│   ├── index.ts                // Plugin entry point
│   ├── transform.ts            // AST transformation core
│   ├── node-transformers/      // Node-specific transformers
│   │   ├── binary.ts           // Binary expressions
│   │   ├── member.ts           // Member expressions
│   │   ├── call.ts             // Call expressions
│   │   ├── assignment.ts       // Assignment expressions
│   │   ├── logical.ts          // Logical expressions
│   │   └── literals.ts         // Literal values
│   ├── utils/
│   │   ├── ast.ts              // AST utilities
│   │   ├── source.ts           // Source code extraction
│   │   └── unique-id.ts        // ID generation
│   └── reporting.ts            // Reporting metadata generation
```

### Package: `@grokwich/testy-cli`

**Responsibilities:**
- Command-line tools for post-build transformation
- Project configuration
- Integration with build systems

**Key Files:**
```
@grokwich/testy-cli/
├── src/
│   ├── index.ts           // CLI entry point
│   ├── commands/          // CLI commands
│   │   ├── transform.ts   // Transform command
│   │   └── init.ts        // Initialization command
│   └── config.ts          // CLI configuration
```

### Package: `@grokwich/testy`

**Responsibilities:**
- Main package entry point
- Re-exports from core packages
- Simplified API for common use cases

**Key Files:**
```
@grokwich/testy/
├── src/
│   ├── index.ts           // Main entry point
│   ├── core.ts            // Re-exports from core
│   ├── matchers.ts        // Re-exports from matchers
│   └── config.ts          // Simplified configuration
├── package.json           // Dependencies on all sub-packages
└── README.md             // Main documentation
```

## Core API Design

### `verify` Function

**Base Function:**
```typescript
function verify<T>(expression: T | (() => T), message?: string | (() => string)): VerifyChain<T>;
```

**Factory Function:**
```typescript
function createVerify(config: VerifyConfig): typeof verify;

interface VerifyConfig {
  name: string;
  enabled: boolean;
  formatter?: Formatter;
  reporter?: Reporter;
}
```

**Named Instances:**
```typescript
const assert = createVerify({ name: 'assert', enabled: true });
const expect = createVerify({ name: 'expect', enabled: true });
const testy = createVerify({ name: 'testy', enabled: process.env.NODE_ENV !== 'production' });
```

### Verification Chain Methods

```typescript
interface VerifyChain<T> {
  // Message customization
  msg(template: string): VerifyChain<T>;
  
  // Value contextualization
  with<K extends string, V>(name: K, value: V): VerifyChain<T> & Record<K, V>;
  
  // Context setting
  context(description: string): VerifyChain<T>;
  
  // Custom formatting
  format(name: string, formatter: (value: any) => any): VerifyChain<T>;
  
  // Custom validation
  satisfies<R>(predicate: (value: T) => R | {valid: boolean, message?: string}): VerifyChain<T>;
  
  // Special verification types
  throws<E extends Error>(errorType?: Constructor<E>): VerifyChain<T>;
  matches(pattern: RegExp): VerifyChain<T>;
  includes(value: any): VerifyChain<T>;
  hasProperty(name: string, value?: any): VerifyChain<T>;
  
  // Configuration and control
  timeout(ms: number): VerifyChain<T>;
  retry(options: RetryOptions): VerifyChain<T>;
  skip(condition: boolean, reason?: string): VerifyChain<T>;
  
  // Advanced features
  eventually(timeout?: number): VerifyChain<T>;
  diff(expected: any, options?: DiffOptions): VerifyChain<T>;
  inspect(): VerifyChain<T>;
  debug(): VerifyChain<T>;
}
```

### TypeScript Typing Strategy

Core types for extensibility:

```typescript
// Base verification chain
interface VerifyChain<T> {
  // Core methods
}

// Type-specific chains (examples)
interface StringVerifyChain<T extends string> extends VerifyChain<T> {
  // String-specific methods
  matches(pattern: RegExp): StringVerifyChain<T>;
  startsWith(prefix: string): StringVerifyChain<T>;
  endsWith(suffix: string): StringVerifyChain<T>;
  includes(substring: string): StringVerifyChain<T>;
  length(len: number): StringVerifyChain<T>;
}

interface ArrayVerifyChain<T extends any[]> extends VerifyChain<T> {
  // Array-specific methods
  includes(item: any): ArrayVerifyChain<T>;
  length(len: number): ArrayVerifyChain<T>;
  contains(predicate: (item: any) => boolean): ArrayVerifyChain<T>;
  every(predicate: (item: any) => boolean): ArrayVerifyChain<T>;
  some(predicate: (item: any) => boolean): ArrayVerifyChain<T>;
}

interface ObjectVerifyChain<T extends object> extends VerifyChain<T> {
  // Object-specific methods
  hasProperty(key: string | symbol, value?: any): ObjectVerifyChain<T>;
  hasProperties(props: Record<string, any>): ObjectVerifyChain<T>;
}

// Type guard approach for proper inference
function verify<T>(value: T): TypedVerifyChain<T>;

type TypedVerifyChain<T> = 
  T extends string ? StringVerifyChain<T> :
  T extends any[] ? ArrayVerifyChain<T> :
  T extends Promise<infer U> ? PromiseVerifyChain<T, U> :
  T extends object ? ObjectVerifyChain<T> :
  VerifyChain<T>;
```

## Promise Support

The API automatically detects and handles promises:

```typescript
// Automatically works with promises
verify(asyncFunction()).eventually();

// Promise-specific chain methods
interface PromiseVerifyChain<T extends Promise<U>, U> extends VerifyChain<T> {
  resolves(): VerifyChain<U>;
  rejects(): VerifyChain<e>;
  eventually(timeout?: number): VerifyChain<U>;
}
```

## Message Templating

Testy supports expressive message templating with placeholders:

```typescript
verify(user.age >= 18).msg(`User ${user.name} must be at least 18 years old, got #{user.age}`);
```

The templating syntax:
- `${x}` - Captures from current closure environment (JavaScript template literals)
- `#{x}` - References values from the verify context (set by `with()`)

This allows for flexible message formatting while maintaining access to both local variables and verification-specific values.

### Message Templates With With-Values

```typescript
verify(user.age >= minAge)
  .with("user", user)
  .with("minAge", CONFIG.MIN_USER_AGE)
  .msg("User #{user.name} is #{user.age} years old, which is below the required #{minAge}");
```

When this verification fails, Testy will automatically interpolate the values from the `with()` calls into the message template.

## Extension Mechanisms

Testy provides several ways to extend its functionality with custom matchers and verifications.

### Basic Extension Registration

The simplest approach using the extension registry:

```typescript
// dateMatchers.ts
import { VerifyExtension, VerifyChain, registerExtension } from '@grokwich/testy';

// Define extension interface for better type hints
export interface DateVerifyChain<T extends Date> extends VerifyChain<T> {
  isBefore(date: Date): DateVerifyChain<T>;
  isAfter(date: Date): DateVerifyChain<T>;
  isBetween(start: Date, end: Date): DateVerifyChain<T>;
}

// Implement the extension
const dateVerifyExtension: VerifyExtension<Date> = {
  name: 'date',
  methods: {
    isBefore(date: Date): VerifyChain<Date> {
      return this.satisfies(
        (value) => value < date,
        `Expected date ${value} to be before ${date}`
      );
    },
    
    isAfter(date: Date): VerifyChain<Date> {
      return this.satisfies(
        (value) => value > date,
        `Expected date ${value} to be after ${date}`
      );
    },
    
    isBetween(start: Date, end: Date): VerifyChain<Date> {
      return this.satisfies(
        (value) => value >= start && value <= end,
        `Expected date ${value} to be between ${start} and ${end}`
      );
    }
  }
};

// Register the extension
registerExtension(dateVerifyExtension);
```

### Custom Class Extensions

For domain-specific classes, you can create specialized verifications that work automatically with the base `verify()` function:

```typescript
// user-verify.ts
import { VerifyChain, registerExtension, VerifyExtension } from '@grokwich/testy';

// Define a User class
class User {
  constructor(
    public id: string,
    public email: string,
    public name: string,
    public role: 'admin' | 'user' | 'guest',
    public lastLogin?: Date
  ) {}
  
  hasPermission(permission: string): boolean {
    // Implementation...
    return true;
  }
}

// Define type-specific chain for User objects
export interface UserVerifyChain<T extends User> extends VerifyChain<T> {
  hasValidEmail(): UserVerifyChain<T>;
  hasRole(role: string | string[]): UserVerifyChain<T>;
  hasPermission(permission: string): UserVerifyChain<T>;
  isActive(cutoffDays?: number): UserVerifyChain<T>;
}

// Implement the extension
const userVerifyExtension: VerifyExtension<User> = {
  name: 'user',
  methods: {
    hasValidEmail(): VerifyChain<User> {
      return this.satisfies(
        (user) => /^[^@]+@[^@]+\.[^@]+$/.test(user.email),
        `Expected user to have valid email, got ${this.email}`
      );
    },
    
    hasRole(role: string | string[]): VerifyChain<User> {
      const roles = Array.isArray(role) ? role : [role];
      return this.satisfies(
        (user) => roles.includes(user.role),
        `Expected user to have role ${roles.join(' or ')}, got ${this.role}`
      );
    },
    
    hasPermission(permission: string): VerifyChain<User> {
      return this.satisfies(
        (user) => user.hasPermission(permission),
        `User lacks permission: ${permission}`
      );
    },
    
    isActive(cutoffDays = 30): VerifyChain<User> {
      const cutoff = new Date();
      cutoff.setDate(cutoff.getDate() - cutoffDays);
      
      return this.satisfies(
        (user) => user.lastLogin !== undefined && user.lastLogin > cutoff,
        `User hasn't logged in within the last ${cutoffDays} days`
      );
    }
  }
};

// Register the extension
registerExtension(userVerifyExtension);

// Type augmentation for automatic type inference
declare module '@grokwich/testy' {
  interface TypedVerifyChain<T> {
    T extends User ? UserVerifyChain<T> : VerifyChain<T>;
  }
}

// Export everything
export { User };
```

Usage:
```typescript
import { verify } from '@grokwich/testy';
import { User } from './user-verify';

// Create a user
const user = new User('123', 'john@example.com', 'John Smith', 'admin', new Date());

// Verify with custom methods - no casting needed!
verify(user)
  .hasValidEmail()
  .hasRole('admin')
  .hasPermission('edit')
  .isActive()
  .msg('User validation failed');

// Works with collections too
const users: User[] = [/* ... */];
verify(users[0])
  .hasValidEmail()
  .hasRole(['admin', 'user'])
  .msg('First user must be valid');
```

### TypeScript Integration

#### Approach 1: Type Augmentation with Declaration Merging

This approach provides seamless typing with no explicit casts required:

```typescript
// dateMatchers.ts
import { VerifyChain } from '@grokwich/testy';

// Define the extension methods
export interface DateVerifyChain<T extends Date> extends VerifyChain<T> {
  isBefore(date: Date): DateVerifyChain<T>;
  isAfter(date: Date): DateVerifyChain<T>;
  isBetween(start: Date, end: Date): DateVerifyChain<T>;
}

// Augment the module declaration to add Date handling
declare module '@grokwich/testy' {
  // Add Date-specific condition to TypedVerifyChain
  interface TypedVerifyChain<T> {
    T extends Date ? DateVerifyChain<T> : VerifyChain<T>;
  }
}

// Implement and register extension as before
// ...
```

Usage:
```typescript
import { verify } from '@grokwich/testy';
import './dateMatchers'; // Import extension for side effects

function verifyDateRange(date: Date): void {
  // No cast needed - TypeScript automatically recognizes Date type
  verify(date)
    .isBetween(startDate, endDate)
    .msg(`Date must be within the active period`);
}
```

#### Approach 2: Specialized Verify Functions

For more domain-specific verifications:

```typescript
// Create a specialized factory function for dates
export function verifyDate<T extends Date>(date: T): DateVerifyChain<T> {
  return verify(date) as DateVerifyChain<T>;
}
```

Usage:
```typescript
import { verifyDate } from './dateMatchers';

function checkDateRange(date: Date): void {
  // Use the specialized function with proper typing
  verifyDate(date)
    .isBetween(startDate, endDate)
    .msg(`Date must be within the active period`);
}
```

#### Approach 3: Extended Verify Function

Another approach is to extend the verify function itself:

```typescript
import { verify as baseVerify, VerifyChain } from '@grokwich/testy';

// Create a specialized verify function
export function verify<T>(value: T): T extends Date ? DateVerifyChain<T> : VerifyChain<T> {
  // Call the base verify function
  const chain = baseVerify(value);
  
  // Add date methods if it's a Date
  if (value instanceof Date) {
    Object.assign(chain, {
      // Date-specific methods
      isBefore(date: Date) { /* implementation */ },
      isAfter(date: Date) { /* implementation */ },
      isBetween(start: Date, end: Date) { /* implementation */ }
    });
  }
  
  // Return with proper typing
  return chain as any;
}
```

### Domain-Specific Extensions

The extension mechanism can be used for many domains:

- **Network**: `verify(response).hasStatus(200).hasContentType('application/json')`
- **DOM**: `verify(element).hasClass('active').isVisible()`
- **Finance**: `verify(transaction).hasAmount(100).hasCurrency('USD')`
- **Database**: `verify(result).hasRows().firstRow().hasColumn('id')`

## Usage Examples

### Basic Verification

```typescript
import { verify } from '@grokwich/testy';

function validateUser(user) {
  verify(user.name.length > 0).msg(`User name cannot be empty`);
  verify(user.age >= 18).msg(`User must be at least 18 years old, got ${user.age}`);
}
```

### Named Verification Functions

```typescript
import { createVerify } from '@grokwich/testy';

const assert = createVerify({ name: 'assert', enabled: true });
const expect = createVerify({ name: 'expect', enabled: true });
const testy = createVerify({ name: 'testy', enabled: process.env.NODE_ENV !== 'production' });

// Always checked
assert(condition, 'This must always be true');

// For test frameworks
expect(result).satisfies(validateResult);

// Detailed embedded tests, disabled in production
testy(() => complexValidation()).with('details', getValidationDetails());
```

### Fluent API with Chaining

```typescript
import { verify } from '@grokwich/testy';

verify(response.status)
  .context('API Authentication')
  .satisfies(status => status >= 200 && status < 300)
  .msg(`API returned error status ${response.status}`);

verify(() => user.canAccess(resource))
  .with('user', user)
  .with('resource', resource)
  .with('permissions', user.permissions)
  .msg(`User lacks permission to access ${resource.name}`);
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

## Production Usage Patterns

Testy is designed for use in both testing and production environments:

### Disabled Verifications in Production

Use the factory function with environment-specific configuration:

```typescript
import { createVerify } from '@grokwich/testy';

// Disabled in production, preserving zero runtime cost
const testy = createVerify({
  name: 'testy',
  enabled: process.env.NODE_ENV !== 'production'
});

// For invariants that must be checked in all environments
const assert = createVerify({
  name: 'assert',
  enabled: true
});

function validateUser(user) {
  // Only runs in dev/test 
  testy(user.profile).hasProperty('preferences');
  
  // Always runs - critical invariant
  assert(user.id, 'User ID is required');
}
```

### Lazy Evaluation

For computationally expensive checks:

```typescript
testy(() => computeExpensiveValue() > threshold)
  .msg('Value exceeds threshold');
```

The function is only evaluated when verifications are enabled, offering zero runtime cost when disabled.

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

Values:
- [name 1]: [value 1]
- [name 2]: [value 2]
...
```

## Runtime vs. Babel-Transformed Mode

Testy can operate in two modes:

1. **Runtime Mode**: No Babel plugin, simpler implementation with potential for re-evaluation of expressions.
   - Pro: No build step required
   - Con: May evaluate expressions twice, which could cause issues with non-idempotent operations

2. **Transformed Mode**: Uses Babel plugin, guarantees single evaluation of expressions.
   - Pro: Accurate handling of all expressions, including non-idempotent ones
   - Con: Requires build-time transformation

The Testy API works the same way in both modes, making it easy to start in runtime mode and add transformation later when needed.

## Babel Plugin Implementation Strategy

The Babel plugin transforms code at build time to enable Power Assert capabilities using a recursive AST transformation approach. This approach guarantees that expressions are evaluated exactly once in the correct order, preserving the semantics of the original code including non-idempotent operations.

### Recursive AST Transformation

The core of the transformation is a recursive function that processes each node in the expression AST:

```javascript
function transformExpression(node, prefix = "_expr") {
  // Process based on node type, returning:
  // 1. An array of variable declarations
  // 2. A reference to the result
  // 3. Metadata for reporting
}
```

Key features of this approach:
- Starts with terminal nodes (literals, identifiers) as base cases
- Builds complex expressions using results from sub-expressions
- Each node returns declarations, a reference, and metadata
- Parent nodes combine declarations from child nodes in proper order

### Example Transformation Steps

Original code:
```javascript
verify(obj.getItems().filter(i => i.active).length > 0);
```

Transformation process:
1. Each sub-expression is evaluated and assigned to a variable
2. References to previous results are used in later evaluations
3. All intermediate values are captured for reporting

Transformed code:
```javascript
_testy_verify(() => {
  const _expr_obj_1 = obj;
  const _expr_call_1 = _expr_obj_1.getItems();
  const _expr_filter_1 = _expr_call_1.filter(i => i.active);
  const _expr_len_1 = _expr_filter_1.length;
  const _expr_num_1 = 0;
  const _expr_bin_1 = _expr_len_1 > _expr_num_1;
  
  // Store results for reporting
  const _results = {
    "part_0": _expr_obj_1,
    "part_1": _expr_call_1,
    "part_2": _expr_filter_1,
    "part_3": _expr_len_1,
    "part_4": _expr_num_1,
    "part_5": _expr_bin_1,
    "result": _expr_bin_1
  };
  
  return _results;
}, {
  source: "obj.getItems().filter(i => i.active).length > 0",
  location: { file: "test.js", line: 42, column: 3 },
  parts: [
    { code: "obj", path: "part_0" },
    { code: "obj.getItems()", path: "part_1" },
    { code: "obj.getItems().filter(i => i.active)", path: "part_2" },
    { code: "obj.getItems().filter(i => i.active).length", path: "part_3" },
    { code: "0", path: "part_4" },
    { code: "obj.getItems().filter(i => i.active).length > 0", path: "part_5" }
  ]
});
```

### Handling Complex Language Features

The transformation correctly handles JavaScript features like:
- Optional chaining (`?.`) 
- Nullish coalescing (`??`)
- Destructuring assignments
- Short-circuit evaluation (`&&`, `||`)

### CLI Implementation

The CLI tool provides a convenient way to apply the Babel transformation to projects that don't use Babel directly:

```bash
# Transform JavaScript files (post-build)
npx @grokwich/testy transform 'dist/**/*.js'
```

This command will:
1. Find all JavaScript files matching the pattern
2. Transform them using the Babel plugin
3. Update files in place, preserving source maps

The CLI offers several configuration options:
```bash
# Get help
npx @grokwich/testy --help

# Specify output directory (instead of in-place)
npx @grokwich/testy transform 'dist/**/*.js' --outDir build

# Preserve original files
npx @grokwich/testy transform 'dist/**/*.js' --keep-originals

# Enable verbose logging
npx @grokwich/testy transform 'dist/**/*.js' --verbose
```

## Handling Edge Cases

### Optional Chaining and Nullish Coalescing

Testy's AST transformation properly handles modern JavaScript features:

```typescript
// Original code
verify(user?.profile?.settings?.notifications ?? defaultSettings);

// Transformed to sequential evaluation
const _expr_user_1 = user;
const _expr_opt_1 = _expr_user_1 == null ? undefined : _expr_user_1.profile;
const _expr_opt_2 = _expr_opt_1 == null ? undefined : _expr_opt_1.settings;
const _expr_opt_3 = _expr_opt_2 == null ? undefined : _expr_opt_2.notifications;
const _expr_default_1 = defaultSettings;
const _expr_null_1 = _expr_opt_3 == null ? _expr_default_1 : _expr_opt_3;
```

### Short-Circuit Evaluation

Logical operators (`&&`, `||`) and conditional expressions are transformed to preserve short-circuit behavior:

```typescript
// Original code
verify(condition && performAction());

// Transformed to preserve evaluation order
const _expr_cond_1 = condition;
const _expr_logical_1 = _expr_cond_1 ? (() => {
  const _expr_call_1 = performAction();### Custom Class Extensions

For domain-specific classes, you can create specialized verifications that work automatically with the base `verify()` function:

```typescript
// user-verify.ts
import { VerifyChain, registerExtension, VerifyExtension } from '@grokwich/testy';

// Define a User class
class User {
  constructor(
    public id: string,
    public email: string,
    public name: string,
    public role: 'admin' | 'user' | 'guest',
    public lastLogin?: Date
  ) {}
  
  hasPermission(permission: string): boolean {
    // Implementation...
    return true;
  }
}

// Define type-specific chain for User objects
export interface UserVerifyChain<T extends User> extends VerifyChain<T> {
  hasValidEmail(): UserVerifyChain<T>;
  hasRole(role: string | string[]): UserVerifyChain<T>;
  hasPermission(permission: string): UserVerifyChain<T>;
  isActive(cutoffDays?: number): UserVerifyChain<T>;
}

// Implement the extension
const userVerifyExtension: VerifyExtension<User> = {
  name: 'user',
  methods: {
    hasValidEmail(): VerifyChain<User> {
      return this.satisfies(
        (user) => /^[^@]+@[^@]+\.[^@]+$/.test(user.email),
        `Expected user to have valid email, got ${this.email}`
      );
    },
    
    hasRole(role: string | string[]): VerifyChain<User> {
      const roles = Array.isArray(role) ? role : [role];
      return this.satisfies(
        (user) => roles.includes(user.role),
        `Expected user to have role ${roles.join(' or ')}, got ${this.role}`
      );
    },
    
    hasPermission(permission: string): VerifyChain<User> {
      return this.satisfies(
        (user) => user.hasPermission(permission),
        `User lacks permission: ${permission}`
      );
    },
    
    isActive(cutoffDays = 30): VerifyChain<User> {
      const cutoff = new Date();
      cutoff.setDate(cutoff.getDate() - cutoffDays);
      
      return this.satisfies(
        (user) => user.lastLogin !== undefined && user.lastLogin > cutoff,
        `User hasn't logged in within the last ${cutoffDays} days`
      );
    }
  }
};

// Register the extension
registerExtension(userVerifyExtension);

// Type augmentation for automatic type inference
declare module '@grokwich/testy' {
  interface TypedVerifyChain<T> {
    T extends User ? UserVerifyChain<T> : VerifyChain<T>;
  }
}

// Export everything
export { User };
```

Usage:
```typescript
import { verify } from '@grokwich/testy';
import { User } from './user-verify';

// Create a user
const user = new User('123', 'john@example.com', 'John Smith', 'admin', new Date());

// Verify with custom methods - no casting needed!
verify(user)
  .hasValidEmail()
  .hasRole('admin')
  .hasPermission('edit')
  .isActive()
  .msg('User validation failed');

// Works with collections too
const users: User[] = [/* ... */];
verify(users[0])
  .hasValidEmail()
  .hasRole(['admin', 'user'])
  .msg('First user must be valid');
```

This pattern combines an extension implementation with TypeScript declaration merging to provide a fully type-safe experience without requiring explicit casting.## Conclusion

Testy provides a modern, type-safe assertion library with several key advantages:

1. **Enhanced Debugging**: Power Assert capabilities show exactly what went wrong
2. **Type Safety**: First-class TypeScript support with specialized matchers
3. **Flexible Usage**: Works in test frameworks and production code
4. **Extensible Design**: Easy to add custom matchers for domain-specific needs

The monorepo structure with a single published package simplifies both development and usage, while the recursive AST transformation approach guarantees correct behavior for all JavaScript expressions.

By addressing common pain points in testing and verification, Testy aims to make assertions more reliable, expressive, and maintainable across the JavaScript ecosystem.## Implementation Considerations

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
- Runtime-only mode for environments without Babel## Development Roadmap

### Initial Release (v0.1.0)
- Core verification function
- Basic matchers
- Error reporting
- TypeScript definitions

### Short-term (v0.2.0)
- Babel plugin for AST transformation 
- Extended matchers
- Promise support
- CLI tool

### Mid-term (v0.5.0)
- Advanced TypeScript support
- Framework integrations (Jest, Mocha)
- Visual reporting improvements
- Performance optimizations

### Long-term (v1.0.0)
- Complete test framework integration
- Browser-specific features
- Visual test result viewer
- Snapshot testing capabilities## Comparison with Other Libraries

### Testy vs. Other Assertion Libraries

| Feature                   | Testy                | Chai                | Jest                | Node Assert         |
|---------------------------|----------------------|---------------------|---------------------|---------------------|
| Power Assert Capability   | ✅ (built-in)        | ❌                  | ❌                  | ❌                  |
| TypeScript Support        | ✅ (full)            | ⚠️ (partial)        | ⚠️ (partial)        | ⚠️ (minimal)        |
| Fluent API                | ✅                    | ✅                   | ✅                   | ❌                  |
| Production Usage          | ✅                    | ⚠️                   | ❌                  | ✅                   |
| Custom Matchers           | ✅                    | ✅                   | ✅                   | ❌                  |
| Async Support             | ✅                    | ✅                   | ✅                   | ⚠️                  |
| Error Reporting           | ✅ (detailed)         | ⚠️ (basic)          | ✅ (good)            | ⚠️ (minimal)        |
| Framework Integration     | ✅ (framework-agnostic) | ✅ (works with most) | ❌ (Jest only)      | ✅ (built-in)        |

Key advantages of Testy:
1. **Superior error messages** with Power Assert capabilities
2. **Type-safe API** with first-class TypeScript support
3. **Production-ready** with configurable verification behavior
4. **Framework-agnostic** design that works anywhere## Production Usage Patterns

Testy is designed for use in both testing and production environments:

### Disabled Verifications in Production

Use the factory function with environment-specific configuration:

```typescript
import { createVerify } from '@grokwich/testy';

// Disabled in production, preserving zero runtime cost
const testy = createVerify({
  name: 'testy',
  enabled: process.env.NODE_ENV !== 'production'
});

// For invariants that must be checked in all environments
const assert = createVerify({
  name: 'assert',
  enabled: true
});

function validateUser(user) {
  // Only runs in dev/test 
  testy(user.profile).hasProperty('preferences');
  
  // Always runs - critical invariant
  assert(user.id, 'User ID is required');
}
```

### Lazy Evaluation

For computationally expensive checks:

```typescript
testy(() => computeExpensiveValue() > threshold)
  .msg('Value exceeds threshold');
```

The function is only evaluated when verifications are enabled, offering zero runtime cost when disabled.## Handling Edge Cases

### Optional Chaining and Nullish Coalescing

Testy's AST transformation properly handles modern JavaScript features:

```typescript
// Original code
verify(user?.profile?.settings?.notifications ?? defaultSettings);

// Transformed to sequential evaluation
const _expr_user_1 = user;
const _expr_opt_1 = _expr_user_1 == null ? undefined : _expr_user_1.profile;
const _expr_opt_2 = _expr_opt_1 == null ? undefined : _expr_opt_1.settings;
const _expr_opt_3 = _expr_opt_2 == null ? undefined : _expr_opt_2.notifications;
const _expr_default_1 = defaultSettings;
const _expr_null_1 = _expr_opt_3 == null ? _expr_default_1 : _expr_opt_3;
```

### Short-Circuit Evaluation

Logical operators (`&&`, `||`) and conditional expressions are transformed to preserve short-circuit behavior:

```typescript
// Original code
verify(condition && performAction());

// Transformed to preserve evaluation order
const _expr_cond_1 = condition;
const _expr_logical_1 = _expr_cond_1 ? (() => {
  const _expr_call_1 = performAction();
  return _expr_call_1;
})() : _expr_cond_1;
```

### Asynchronous Operations

Promise handling:

```typescript
// Original code
verify(await fetchData()).eventually().hasProperty('items');

// Automatically handles Promise resolution and continues verification
```

## Comparison with Other Libraries

### Testy vs. Other Assertion Libraries

| Feature                   | Testy                | Chai                | Jest                | Node Assert         |
|---------------------------|----------------------|---------------------|---------------------|---------------------|
| Power Assert Capability   | ✅ (built-in)        | ❌                  | ❌                  | ❌                  |
| TypeScript Support        | ✅ (full)            | ⚠️ (partial)        | ⚠️ (partial)        | ⚠️ (minimal)        |
| Fluent API                | ✅                    | ✅                   | ✅                   | ❌                  |
| Production Usage          | ✅                    | ⚠️                   | ❌                  | ✅                   |
| Custom Matchers           | ✅                    | ✅                   | ✅                   | ❌                  |
| Async Support             | ✅                    | ✅                   | ✅                   | ⚠️                  |
| Error Reporting           | ✅ (detailed)         | ⚠️ (basic)          | ✅ (good)            | ⚠️ (minimal)        |
| Framework Integration     | ✅ (framework-agnostic) | ✅ (works with most) | ❌ (Jest only)      | ✅ (built-in)        |

Key advantages of Testy:
1. **Superior error messages** with Power Assert capabilities
2. **Type-safe API** with first-class TypeScript support
3. **Production-ready** with configurable verification behavior
4. **Framework-agnostic** design that works anywhere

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

## Distribution Strategy

Testy is published to npm under the `@grokwich` organization namespace:

1. Main package:
   - `@grokwich/testy` - Comprehensive package with all functionality

2. Internal packages (not published separately):
   - `@grokwich/testy-core`
   - `@grokwich/testy-matchers`
   - `@grokwich/testy-babel-plugin`
   - `@grokwich/testy-cli`

This approach provides:
- Simple installation experience for users: `npm install @grokwich/testy`
- Clean internal code organization
- Easy maintenance and evolution of the codebase

## Development Roadmap

### Initial Release (v0.1.0)
- Core verification function
- Basic matchers
- Error reporting
- TypeScript definitions

### Short-term (v0.2.0)
- Babel plugin for AST transformation 
- Extended matchers
- Promise support
- CLI tool

### Mid-term (v0.5.0)
- Advanced TypeScript support
- Framework integrations (Jest, Mocha)
- Visual reporting improvements
- Performance optimizations

### Long-term (v1.0.0)
- Complete test framework integration
- Browser-specific features
- Visual test result viewer
- Snapshot testing capabilities

## Conclusion

Testy provides a modern, type-safe assertion library with several key advantages:

1. **Enhanced Debugging**: Power Assert capabilities show exactly what went wrong
2. **Type Safety**: First-class TypeScript support with specialized matchers
3. **Flexible Usage**: Works in test frameworks and production code
4. **Extensible Design**: Easy to add custom matchers for domain-specific needs

The monorepo structure with a single published package simplifies both development and usage, while the recursive AST transformation approach guarantees correct behavior for all JavaScript expressions.

By addressing common pain points in testing and verification, Testy aims to make assertions more reliable, expressive, and maintainable across the JavaScript ecosystem.
```

### Asynchronous Operations

Promise handling:

```typescript
// Original code
verify(await fetchData()).eventually().hasProperty('items');

// Automatically handles Promise resolution and continues verification
```### Runtime vs. Babel-Transformed Mode

Testy can operate in two modes:

1. **Runtime Mode**: No Babel plugin, simpler implementation with potential for re-evaluation of expressions.
   - Pro: No build step required
   - Con: May evaluate expressions twice, which could cause issues with non-idempotent operations

2. **Transformed Mode**: Uses Babel plugin, guarantees single evaluation of expressions.
   - Pro: Accurate handling of all expressions, including non-idempotent ones
   - Con: Requires build-time transformation

The Testy API works the same way in both modes, making it easy to start in runtime mode and add transformation later when needed.## Extension Mechanisms

Testy provides several ways to extend its functionality with custom matchers and verifications.

### Basic Extension Registration

The simplest approach using the extension registry:

```typescript
// dateMatchers.ts
import { VerifyExtension, VerifyChain, registerExtension } from '@grokwich/testy';

// Define extension interface for better type hints
export interface DateVerifyChain<T extends Date> extends VerifyChain<T> {
  isBefore(date: Date): DateVerifyChain<T>;
  isAfter(date: Date): DateVerifyChain<T>;
  isBetween(start: Date, end: Date): DateVerifyChain<T>;
}

// Implement the extension
const dateVerifyExtension: VerifyExtension<Date> = {
  name: 'date',
  methods: {
    isBefore(date: Date): VerifyChain<Date> {
      return this.satisfies(
        (value) => value < date,
        `Expected date ${value} to be before ${date}`
      );
    },
    
    isAfter(date: Date): VerifyChain<Date> {
      return this.satisfies(
        (value) => value > date,
        `Expected date ${value} to be after ${date}`
      );
    },
    
    isBetween(start: Date, end: Date): VerifyChain<Date> {
      return this.satisfies(
        (value) => value >= start && value <= end,
        `Expected date ${value} to be between ${start} and ${end}`
      );
    }
  }
};

// Register the extension
registerExtension(dateVerifyExtension);
```

### Custom Class Extensions

For domain-specific classes, you can create specialized verifications that work automatically with the base `verify()` function:

```typescript
// user-verify.ts
import { VerifyChain, registerExtension, VerifyExtension } from '@grokwich/testy';

// Define a User class
class User {
  constructor(
    public id: string,
    public email: string,
    public name: string,
    public role: 'admin' | 'user' | 'guest',
    public lastLogin?: Date
  ) {}
  
  hasPermission(permission: string): boolean {
    // Implementation...
    return true;
  }
}

// Define type-specific chain for User objects
export interface UserVerifyChain<T extends User> extends VerifyChain<T> {
  hasValidEmail(): UserVerifyChain<T>;
  hasRole(role: string | string[]): UserVerifyChain<T>;
  hasPermission(permission: string): UserVerifyChain<T>;
  isActive(cutoffDays?: number): UserVerifyChain<T>;
}

// Implement the extension
const userVerifyExtension: VerifyExtension<User> = {
  name: 'user',
  methods: {
    hasValidEmail(): VerifyChain<User> {
      return this.satisfies(
        (user) => /^[^@]+@[^@]+\.[^@]+$/.test(user.email),
        `Expected user to have valid email, got ${this.email}`
      );
    },
    
    hasRole(role: string | string[]): VerifyChain<User> {
      const roles = Array.isArray(role) ? role : [role];
      return this.satisfies(
        (user) => roles.includes(user.role),
        `Expected user to have role ${roles.join(' or ')}, got ${this.role}`
      );
    },
    
    hasPermission(permission: string): VerifyChain<User> {
      return this.satisfies(
        (user) => user.hasPermission(permission),
        `User lacks permission: ${permission}`
      );
    },
    
    isActive(cutoffDays = 30): VerifyChain<User> {
      const cutoff = new Date();
      cutoff.setDate(cutoff.getDate() - cutoffDays);
      
      return this.satisfies(
        (user) => user.lastLogin !== undefined && user.lastLogin > cutoff,
        `User hasn't logged in within the last ${cutoffDays} days`
      );
    }
  }
};

// Register the extension
registerExtension(userVerifyExtension);

// Type augmentation for automatic type inference
declare module '@grokwich/testy' {
  interface TypedVerifyChain<T> {
    T extends User ? UserVerifyChain<T> : VerifyChain<T>;
  }
}

// Export everything
export { User };
```

Usage:
```typescript
import { verify } from '@grokwich/testy';
import { User } from './user-verify';

// Create a user
const user = new User('123', 'john@example.com', 'John Smith', 'admin', new Date());

// Verify with custom methods - no casting needed!
verify(user)
  .hasValidEmail()
  .hasRole('admin')
  .hasPermission('edit')
  .isActive()
  .msg('User validation failed');

// Works with collections too
const users: User[] = [/* ... */];
verify(users[0])
  .hasValidEmail()
  .hasRole(['admin', 'user'])
  .msg('First user must be valid');
```

### TypeScript Integration

#### Approach 1: Type Augmentation with Declaration Merging

This approach provides seamless typing with no explicit casts required:

```typescript
// dateMatchers.ts
import { VerifyChain } from '@grokwich/testy';

// Define the extension methods
export interface DateVerifyChain<T extends Date> extends VerifyChain<T> {
  isBefore(date: Date): DateVerifyChain<T>;
  isAfter(date: Date): DateVerifyChain<T>;
  isBetween(start: Date, end: Date): DateVerifyChain<T>;
}

// Augment the module declaration to add Date handling
declare module '@grokwich/testy' {
  // Add Date-specific condition to TypedVerifyChain
  interface TypedVerifyChain<T> {
    T extends Date ? DateVerifyChain<T> : VerifyChain<T>;
  }
}

// Implement and register extension as before
// ...
```

Usage:
```typescript
import { verify } from '@grokwich/testy';
import './dateMatchers'; // Import extension for side effects

function verifyDateRange(date: Date): void {
  // No cast needed - TypeScript automatically recognizes Date type
  verify(date)
    .isBetween(startDate, endDate)
    .msg(`Date must be within the active period`);
}
```

#### Approach 2: Specialized Verify Functions

For more domain-specific verifications:

```typescript
// Create a specialized factory function for dates
export function verifyDate<T extends Date>(date: T): DateVerifyChain<T> {
  return verify(date) as DateVerifyChain<T>;
}
```

Usage:
```typescript
import { verifyDate } from './dateMatchers';

function checkDateRange(date: Date): void {
  // Use the specialized function with proper typing
  verifyDate(date)
    .isBetween(startDate, endDate)
    .msg(`Date must be within the active period`);
}
```

#### Approach 3: Extended Verify Function

Another approach is to extend the verify function itself:

```typescript
import { verify as baseVerify, VerifyChain } from '@grokwich/testy';

// Create a specialized verify function
export function verify<T>(value: T): T extends Date ? DateVerifyChain<T> : VerifyChain<T> {
  // Call the base verify function
  const chain = baseVerify(value);
  
  // Add date methods if it's a Date
  if (value instanceof Date) {
    Object.assign(chain, {
      // Date-specific methods
      isBefore(date: Date) { /* implementation */ },
      isAfter(date: Date) { /* implementation */ },
      isBetween(start: Date, end: Date) { /* implementation */ }
    });
  }
  
  // Return with proper typing
  return chain as any;
}
```

### Domain-Specific Extensions

The extension mechanism can be used for many domains:

- **Network**: `verify(response).hasStatus(200).hasContentType('application/json')`
- **DOM**: `verify(element).hasClass('active').isVisible()`
- **Finance**: `verify(transaction).hasAmount(100).hasCurrency('USD')`
- **Database**: `verify(result).hasRows().firstRow().hasColumn('id')`## Message Templating

Testy supports expressive message templating with placeholders:

```typescript
verify(user.age >= 18).msg(`User ${user.name} must be at least 18 years old, got #{user.age}`);
```

The templating syntax:
- `${x}` - Captures from current closure environment (JavaScript template literals)
- `#{x}` - References values from the verify context (set by `with()`)

This allows for flexible message formatting while maintaining access to both local variables and verification-specific values.

### Message Templates With With-Values

```typescript
verify(user.age >= minAge)
  .with("user", user)
  .with("minAge", CONFIG.MIN_USER_AGE)
  .msg("User #{user.name} is #{user.age} years old, which is below the required #{minAge}");
```

When this verification fails, Testy will automatically interpolate the values from the `with()` calls into the message template.## Installation and Setup

### Basic Installation

```bash
# Install the main package
npm install @grokwich/testy

# For TypeScript type definitions
npm install @types/grokwich__testy --save-dev
```

### Babel Plugin Setup

For projects using Babel:

```javascript
// babel.config.js
module.exports = {
  plugins: [
    '@grokwich/testy-babel-plugin'
  ]
};
```

### CLI Usage

For projects without Babel or as a post-build step:

```bash
# Install globally
npm install -g @grokwich/testy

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

For webpack or other bundler-based projects, the Babel plugin is recommended instead of the CLI tool.# Testy: Type-Safe Assertion Library Design

## Overview

Jesty is a TypeScript/JavaScript assertion library inspired by Groovy Power Assert, designed to provide clear, detailed feedback when assertions fail. The library focuses on type safety, extensibility, and developer experience.

## Core Concepts

1. **Named verification functions** with different semantic meanings:
   - `assert`: Invariants that must be true in all environments
   - `expect`: Test expectations within test frameworks
   - `testy`: Embedded white-box verifications

2. **Fluent API** with method chaining for building complex verifications
   - Consistent verification flow
   - Type-aware methods
   - Extensible verification types

3. **Power Assert capabilities** via recursive AST transformation
   - Single-pass expression evaluation that preserves semantics
   - Detailed expression breakdown in error messages  
   - Step-by-step evaluation display for clear failure reporting

4. **Configurable verification behavior**
   - Enable/disable verification execution
   - Named configuration contexts
   - Lazy evaluation

## Package Structure

Jesty uses a monorepo structure with a single published package that includes all functionality. This provides a smooth user experience while maintaining clean code separation.

### Monorepo Organization

```
testy/
├── packages/
│   ├── core/              # Core functionality
│   ├── matchers/          # Extended verification matchers
│   ├── babel-plugin/      # AST transformation
│   ├── cli/               # Command-line interface
│   └── testy/             # Main umbrella package
├── package.json           # Root package.json
├── lerna.json            # Monorepo management
└── README.md
```

### Package Names and Structure

- `@grokwich/testy` - Main package that users install
- Internal packages (not published independently):
  - `@grokwich/testy-core`
  - `@grokwich/testy-matchers`
  - `@grokwich/testy-babel-plugin` 
  - `@grokwich/testy-cli`

### Package: `@grokwich/testy-core`

**Responsibilities:**
- Core verification function implementation
- Base types and interfaces
- Configuration management
- Error reporting

**Key Files:**
```
@grokwich/testy-core/
├── src/
│   ├── verify.ts          // Main verification function
│   ├── config.ts          // Configuration options
│   ├── types.ts           // Type definitions
│   ├── reporting.ts       // Error reporting utilities
│   └── errors.ts          // Error handling
```

### Package: `@grokwich/testy-matchers`

**Responsibilities:**
- Extended verification capabilities (matches, throws, etc.)
- Specialized matcher implementations
- Type-specific verification extensions

**Key Files:**
```
@grokwich/testy-matchers/
├── src/
│   ├── index.ts           // Main exports
│   ├── string.ts          // String matchers
│   ├── array.ts           // Array matchers
│   ├── object.ts          // Object matchers
│   ├── exception.ts       // Exception matchers
│   └── type-matchers.ts   // Type verification
```

### Package: `@grokwich/testy-babel-plugin`

**Responsibilities:**
- Recursive AST transformation for Power Assert
- Single-pass expression evaluation
- Preserving semantics of non-idempotent operations
- Code instrumentation for detailed reporting

**Key Files:**
```
@grokwich/testy-babel-plugin/
├── src/
│   ├── index.ts                // Plugin entry point
│   ├── transform.ts            // AST transformation core
│   ├── node-transformers/      // Node-specific transformers
│   │   ├── binary.ts           // Binary expressions
│   │   ├── member.ts           // Member expressions
│   │   ├── call.ts             // Call expressions
│   │   ├── assignment.ts       // Assignment expressions
│   │   ├── logical.ts          // Logical expressions
│   │   └── literals.ts         // Literal values
│   ├── utils/
│   │   ├── ast.ts              // AST utilities
│   │   ├── source.ts           // Source code extraction
│   │   └── unique-id.ts        // ID generation
│   └── reporting.ts            // Reporting metadata generation
```

### Package: `@grokwich/testy-cli`

**Responsibilities:**
- Command-line tools for post-build transformation
- Project configuration
- Integration with build systems

**Key Files:**
```
@grokwich/testy-cli/
├── src/
│   ├── index.ts           // CLI entry point
│   ├── commands/          // CLI commands
│   │   ├── transform.ts   // Transform command
│   │   └── init.ts        // Initialization command
│   └── config.ts          // CLI configuration
```

### Package: `@grokwich/testy`

**Responsibilities:**
- Main package entry point
- Re-exports from core packages
- Simplified API for common use cases

**Key Files:**
```
@grokwich/testy/
├── src/
│   ├── index.ts           // Main entry point
│   ├── core.ts            // Re-exports from core
│   ├── matchers.ts        // Re-exports from matchers
│   └── config.ts          // Simplified configuration
├── package.json           // Dependencies on all sub-packages
└── README.md             // Main documentation
```

## Core API Design

### `verify` Function

**Base Function:**
```typescript
function verify<T>(expression: T | (() => T), message?: string | (() => string)): VerifyChain<T>;
```

**Factory Function:**
```typescript
function createVerify(config: VerifyConfig): typeof verify;

interface VerifyConfig {
  name: string;
  enabled: boolean;
  formatter?: Formatter;
  reporter?: Reporter;
}
```

**Named Instances:**
```typescript
const assert = createVerify({ name: 'assert', enabled: true });
const expect = createVerify({ name: 'expect', enabled: true });
const testy = createVerify({ name: 'testy', enabled: process.env.NODE_ENV !== 'production' });
```

### Verification Chain Methods

```typescript
interface VerifyChain<T> {
  // Message customization
  msg(template: string): VerifyChain<T>;
  
  // Value contextualization
  with<K extends string, V>(name: K, value: V): VerifyChain<T> & Record<K, V>;
  
  // Context setting
  context(description: string): VerifyChain<T>;
  
  // Custom formatting
  format(name: string, formatter: (value: any) => any): VerifyChain<T>;
  
  // Custom validation
  satisfies<R>(predicate: (value: T) => R | {valid: boolean, message?: string}): VerifyChain<T>;
  
  // Special verification types
  throws<E extends Error>(errorType?: Constructor<E>): VerifyChain<T>;
  matches(pattern: RegExp): VerifyChain<T>;
  includes(value: any): VerifyChain<T>;
  hasProperty(name: string, value?: any): VerifyChain<T>;
  
  // Configuration and control
  timeout(ms: number): VerifyChain<T>;
  retry(options: RetryOptions): VerifyChain<T>;
  skip(condition: boolean, reason?: string): VerifyChain<T>;
  
  // Advanced features
  eventually(timeout?: number): VerifyChain<T>;
  diff(expected: any, options?: DiffOptions): VerifyChain<T>;
  inspect(): VerifyChain<T>;
  debug(): VerifyChain<T>;
}
```

### TypeScript Typing Strategy

Core types for extensibility:

```typescript
// Base verification chain
interface VerifyChain<T> {
  // Core methods
}

// Type-specific chains (examples)
interface StringVerifyChain<T extends string> extends VerifyChain<T> {
  // String-specific methods
  matches(pattern: RegExp): StringVerifyChain<T>;
  startsWith(prefix: string): StringVerifyChain<T>;
  endsWith(suffix: string): StringVerifyChain<T>;
  includes(substring: string): StringVerifyChain<T>;
  length(len: number): StringVerifyChain<T>;
}

interface ArrayVerifyChain<T extends any[]> extends VerifyChain<T> {
  // Array-specific methods
  includes(item: any): ArrayVerifyChain<T>;
  length(len: number): ArrayVerifyChain<T>;
  contains(predicate: (item: any) => boolean): ArrayVerifyChain<T>;
  every(predicate: (item: any) => boolean): ArrayVerifyChain<T>;
  some(predicate: (item: any) => boolean): ArrayVerifyChain<T>;
}

interface ObjectVerifyChain<T extends object> extends VerifyChain<T> {
  // Object-specific methods
  hasProperty(key: string | symbol, value?: any): ObjectVerifyChain<T>;
  hasProperties(props: Record<string, any>): ObjectVerifyChain<T>;
}

// Type guard approach for proper inference
function verify<T>(value: T): TypedVerifyChain<T>;

type TypedVerifyChain<T> = 
  T extends string ? StringVerifyChain<T> :
  T extends any[] ? ArrayVerifyChain<T> :
  T extends Promise<infer U> ? PromiseVerifyChain<T, U> :
  T extends object ? ObjectVerifyChain<T> :
  VerifyChain<T>;
```

### Extension Mechanism

```typescript
// Extension registration
interface VerifyExtension<T> {
  name: string;
  methods: Record<string, (...args: any[]) => VerifyChain<T>>;
}

function registerExtension<T>(extension: VerifyExtension<T>): void;

// Example extension
const dateVerifyExtension: VerifyExtension<Date> = {
  name: 'date',
  methods: {
    isBefore(date: Date): VerifyChain<Date> {
      // Implementation
      return this;
    },
    isAfter(date: Date): VerifyChain<Date> {
      // Implementation
      return this;
    }
  }
};

registerExtension(dateVerifyExtension);
```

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

Values:
- [name 1]: [value 1]
- [name 2]: [value 2]
...
```

## Babel Plugin Implementation Strategy

The Babel plugin transforms code at build time to enable Power Assert capabilities using a recursive AST transformation approach. This approach guarantees that expressions are evaluated exactly once in the correct order, preserving the semantics of the original code including non-idempotent operations.

### Recursive AST Transformation

The core of the transformation is a recursive function that processes each node in the expression AST:

```javascript
function transformExpression(node, prefix = "_expr") {
  // Process based on node type, returning:
  // 1. An array of variable declarations
  // 2. A reference to the result
  // 3. Metadata for reporting
}
```

Key features of this approach:
- Starts with terminal nodes (literals, identifiers) as base cases
- Builds complex expressions using results from sub-expressions
- Each node returns declarations, a reference, and metadata
- Parent nodes combine declarations from child nodes in proper order

### Example Transformation Steps

Original code:
```javascript
verify(obj.getItems().filter(i => i.active).length > 0);
```

Transformation process:
1. Each sub-expression is evaluated and assigned to a variable
2. References to previous results are used in later evaluations
3. All intermediate values are captured for reporting

Transformed code:
```javascript
_testy_verify(() => {
  const _expr_obj_1 = obj;
  const _expr_call_1 = _expr_obj_1.getItems();
  const _expr_filter_1 = _expr_call_1.filter(i => i.active);
  const _expr_len_1 = _expr_filter_1.length;
  const _expr_num_1 = 0;
  const _expr_bin_1 = _expr_len_1 > _expr_num_1;
  
  // Store results for reporting
  const _results = {
    "part_0": _expr_obj_1,
    "part_1": _expr_call_1,
    "part_2": _expr_filter_1,
    "part_3": _expr_len_1,
    "part_4": _expr_num_1,
    "part_5": _expr_bin_1,
    "result": _expr_bin_1
  };
  
  return _results;
}, {
  source: "obj.getItems().filter(i => i.active).length > 0",
  parts: [
    { code: "obj", path: "part_0" },
    { code: "obj.getItems()", path: "part_1" },
    { code: "obj.getItems().filter(i => i.active)", path: "part_2" },
    { code: "obj.getItems().filter(i => i.active).length", path: "part_3" },
    { code: "0", path: "part_4" },
    { code: "obj.getItems().filter(i => i.active).length > 0", path: "part_5" }
  ]
});
```

### Handling Complex Language Features

The transformation correctly handles JavaScript features like:
- Optional chaining (`?.`) 
- Nullish coalescing (`??`)
- Destructuring assignments
- Short-circuit evaluation (`&&`, `||`)

### CLI Implementation

The CLI tool provides a convenient way to apply the Babel transformation to projects that don't use Babel directly:

```bash
# Transform JavaScript files (post-build)
npx @grokwich/testy transform 'dist/**/*.js'
```

This command will:
1. Find all JavaScript files matching the pattern
2. Transform them using the Babel plugin
3. Update files in place, preserving source maps

The CLI offers several configuration options:
```bash
# Get help
npx @grokwich/testy --help

# Specify output directory (instead of in-place)
npx @grokwich/testy transform 'dist/**/*.js' --outDir build

# Preserve original files
npx @grokwich/testy transform 'dist/**/*.js' --keep-originals

# Enable verbose logging
npx @grokwich/testy transform 'dist/**/*.js' --verbose
```

## Error Reporting

When a verification fails, the error reporting system provides clear, actionable information:

```
FAILED: Expected array to contain active items
Location: src/user/components/UserList.js:42:10

Context: User list filtering
verify(users.filter(u => u.active).length > 0):
1. users → [{id: 1, name: "John", active: false}, {id: 2, name: "Jane", active: false}]
2. users.filter(u => u.active) → []
3. [].length → 0
4. 0 > 0 → false ✗

Values:
- minActiveUsers: 1
```

## Power Assert Improvements

The recursive AST transformation approach enables several powerful improvements beyond Groovy's Power Assert:

1. **Step-by-Step Evaluation Display**: Clearly shows how complex expressions are evaluated:
   ```
   verify(obj.getItems().filter(i => i.active).length > 0):
   1. obj → {items: Array(3)}
   2. obj.getItems() → [{id: 1, active: false}, {id: 2, active: false}, {id: 3, active: false}]
   3. [...].filter(i => i.active) → []
   4. [].length → 0
   5. 0 > 0 → false ✗
   ```

2. **Safe Evaluation of Side Effects**: Each sub-expression is evaluated exactly once in the correct order, preserving semantics of non-idempotent operations.

3. **Complete Expression Context**: All with-values and context information are displayed alongside the step evaluation:
   ```
   Context: User validation
   with("user", user):
   1. user → {id: "123", name: "Alice", age: 16}
   
   with("minAge", CONFIG.MIN_USER_AGE):
   1. CONFIG.MIN_USER_AGE → 18
   
   verify(user.age >= minAge):
   1. user.age → 16
   2. minAge → 18
   3. 16 >= 18 → false ✗
   ```

4. **Interactive Output**: For browser environments, provides expandable/collapsible sections for complex objects

5. **Diff Visualization**: Shows colored diffs between expected and actual values

6. **Custom Formatters**: Allows customizing how different types are displayed in failure messages
   
7. **Visual Expression Tree**: Alternative view showing the expression tree with evaluation results:
   ```
   verify(user.age > minAge)
   │
   ├─ user.age = 16
   │  └─ user = {id: "123", name: "Alice", age: 16}
   │
   ├─ minAge = 18
   │
   └─ 16 > 18 = false ❌
   ```

## Usage Examples

### Basic Verification

```typescript
import { verify } from '@grokwich/testy';

function validateUser(user) {
  verify(user.name.length > 0).msg(`User name cannot be empty`);
  verify(user.age >= 18).msg(`User must be at least 18 years old, got ${user.age}`);
}
```

### Named Verification Functions

```typescript
import { createVerify } from '@grokwich/testy';

const assert = createVerify({ name: 'assert', enabled: true });
const expect = createVerify({ name: 'expect', enabled: true });
const testy = createVerify({ name: 'testy', enabled: process.env.NODE_ENV !== 'production' });

// Always checked
assert(condition, 'This must always be true');

// For test frameworks
expect(result).satisfies(validateResult);

// Detailed embedded tests, disabled in production
testy(() => complexValidation()).with('details', getValidationDetails());
```

### Fluent API with Chaining

```typescript
import { verify } from '@grokwich/testy';

verify(response.status)
  .context('API Authentication')
  .satisfies(status => status >= 200 && status < 300)
  .msg(`API returned error status ${response.status}`);

verify(() => user.canAccess(resource))
  .with('user', user)
  .with('resource', resource)
  .with('permissions', user.permissions)
  .msg(`User lacks permission to access ${resource.name}`);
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

## Distribution Strategy

Testy is published to npm under the `@grokwich` organization namespace:

1. Main package:
   - `@grokwich/testy` - Comprehensive package with all functionality

2. Internal packages (not published separately):
   - `@grokwich/testy-core`
   - `@grokwich/testy-matchers`
   - `@grokwich/testy-babel-plugin`
   - `@grokwich/testy-cli`

This approach provides:
- Simple installation experience for users: `npm install @grokwich/testy`
- Clean internal code organization
- Easy maintenance and evolution of the codebase

## Future Evolution

The core design accommodates future evolution in several areas:

1. **Framework Integration**
   - Framework-specific adapters
   - Custom reporters for test frameworks

2. **Advanced TypeScript Support**
   - Generic type inference
   - Conditional types for better chainability

3. **Performance Optimizations**
   - Tree-shaking for production builds
   - Selective transformation

4. **Snapshot Testing**
   - Integration with serialization libraries
   - Snapshot diffing and management

5. **Visual Reporting**
   - Browser-based visualization
   - Interactive expression trees