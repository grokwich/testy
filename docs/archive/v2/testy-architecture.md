# Testy: Core Concepts and Architecture

## Introduction and Overview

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
   - Expression decomposition via `with()`
   - Runtime type detection for appropriate methods
   - Extensible verification types

3. **Power Assert capabilities** via recursive AST transformation
   - Single-pass expression evaluation that preserves semantics
   - Transforms both `verify()` and `with()` expressions
   - Detailed expression breakdown in error messages
   - Step-by-step evaluation display for all expressions

4. **Configurable verification behavior**
   - Enable/disable verification execution
   - Named configuration contexts
   - Lazy evaluation

5. **Expression Decomposition**
   - `with()` method for breaking down complex expressions
   - Named intermediate values for better error reporting
   - Context building for main expression evaluation
   - Evaluation order: with() expressions top-to-bottom, then verify()
   - Variables in with() override variables in closure scope

## Technical Stack and Build System

Testy is built using modern JavaScript tooling for optimal developer experience and performance:

1. **Language**: TypeScript with strict type checking
   - All code written in TypeScript
   - Strict mode enabled (`strict: true`)
   - Target ES2022 for modern JavaScript features

2. **Module System**: ESM (ECMAScript Modules)
   - All packages use `"type": "module"` in package.json
   - Import/export syntax throughout
   - No CommonJS compatibility layer

3. **Package Manager**: pnpm
   - Efficient disk space usage
   - Strict dependency resolution
   - Workspace protocol for monorepo links

4. **Build Tool**: Turborepo
   - Incremental builds
   - Parallel execution
   - Build caching
   - Pipeline orchestration

5. **Monorepo Structure**:
   ```
   testy/
   ├── packages/
   │   ├── core/
   │   ├── matchers/
   │   ├── babel-plugin/
   │   ├── cli/
   │   ├── runtime/
   │   └── testy/
   ├── package.json
   ├── pnpm-workspace.yaml
   ├── turbo.json
   └── tsconfig.base.json
   ```

## Package Structure

Testy uses a pnpm-based monorepo structure managed by Turborepo. A single published package includes all functionality, providing a smooth user experience while maintaining clean code separation internally.

### Monorepo Organization

```
testy/
├── packages/
│   ├── core/              # Core functionality
│   ├── matchers/          # Extended verification matchers
│   ├── babel-plugin/      # AST transformation
│   ├── babel-plugin-test/ # Transform testing
│   ├── cli/               # Command-line interface
│   ├── runtime/           # Runtime verification function
│   ├── test-utils/        # Shared testing utilities
│   └── testy/             # Main umbrella package
├── package.json           # Root package.json
├── pnpm-workspace.yaml    # pnpm workspace configuration
├── turbo.json            # Turborepo configuration
└── README.md
```

The project uses:
- **pnpm**: For efficient package management with workspace support
- **Turborepo**: For build orchestration, caching, and task running across packages

### Internal Package Dependencies

```mermaid
graph TD
    A[testy] --> B[core]
    A --> C[matchers]
    A --> D[babel-plugin]
    A --> E[cli]
    A --> F[runtime]
    C --> B
    D --> B
    D --> F
    E --> D
```

### Package Names and Structure

- `@grokwich/testy` - Main package that users install
- Internal packages (not published independently):
  - `@grokwich/testy-core`
  - `@grokwich/testy-matchers`
  - `@grokwich/testy-babel-plugin`
  - `@grokwich/testy-runtime`
  - `@grokwich/testy-cli`
  - `@grokwich/testy-test-utils`
  - `@grokwich/testy-babel-plugin-test`

## Core API Design

### `verify` Function

**Base Function:**
```typescript
function verify(expression: any): VerifyChain<any>;
```

**Verification Chain Interface:**
```typescript
interface VerifyChain<T> {
  // Core chain methods
  with(name: string, expression: any): VerifyChain<T>;
  msg(template: string): VerifyChain<T>;
  satisfies(predicate: (value: T) => boolean | ValidationResult): VerifyChain<T>;
  
  // Utility methods (available at any point)
  context(): Record<string, unknown>;  // Get current verification context
  throws(errorType?: Constructor<Error>): boolean;  // Test for expected failures


  //
  // Future additional (advanced) features...
  timeout(ms: number): VerifyChain<T>;
  retry(options: RetryOptions): VerifyChain<T>;
  skip(condition: boolean, reason?: string): VerifyChain<T>;
  
  inspect(): VerifyChain<T>;
  debug(): VerifyChain<T>;

}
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
The verify instances should be created by the consuming app, in a shared module that's exported.

```typescript
// by convention assert is enabled in all environments, including PROD.
export const assert = createVerify({ name: 'assert', enabled: true });

// by convention testy() is an instance used for white-box test verifications in live code.
// since their work may be more substantial, we normally would not enable this in PROD.
export const testy = createVerify({ name: 'testy', enabled: env.name === 'development' });

// this is an example of an instance that could be created for a test framework (inside the scope of a test).
const expect = createVerify({ name: 'expect', enabled: true });
```

### Lazy Evaluation Architecture

A key architectural feature of Testy is that all expressions are lazily evaluated, regardless of how they are provided. The `verify()` function and the transformation system work together to ensure this:

```typescript
// Base Function with lazy evaluation support:
function verify(expression: any): VerifyChain<any>;
```

The verification system handles both patterns transparently:

1. **Direct expressions**: `verify(x > 5)`
2. **Function expressions**: `verify(() => x > 5)`

In both cases, the expression is only evaluated when necessary:

- During transformation, direct expressions are automatically converted to function expressions
- The resulting function is only called when verifications are enabled
- If verifications are disabled (e.g., in production), the transformed function is never called

This architecture enables important features:

- **Zero-Cost Disabling**: When disabled, verification expressions have virtually no runtime impact
- **Safe Production Usage**: Side effects in expressions are never triggered in production
- **Performance Optimization**: Expensive computations only run when needed
- **Developer Flexibility**: Developers can use either style based on their preference

The same lazy evaluation applies to all `with()` expressions:

```typescript
// Both styles work and are lazily evaluated
verify(x > minValue)
  .with("x", getValue())
  .with("minValue", () => computeThreshold());
```

This consistent approach ensures all expressions follow the same evaluation rules regardless of where they appear in the verification chain.

### With Expression Usage

The `with()` method enables expression decomposition for clearer error reporting:

```typescript
verify(userAge >= minAge)
  .with("userAge", user.profile.settings.age)
  .with("minAge", config.requirements.minAge)
  .msg("User #{userAge} must be at least #{minAge} years old");
```

Key features:
- Each `with()` expression is fully transformed with AST tracking
- Creates a context object with named values
- Context is used for main expression evaluation
- All expressions appear in error reports with step-by-step breakdown
- All expressions are automatically transformed to be lazily evaluated
- Expressions are evaluated in order from top to bottom
- Variables defined in with() take precedence over closure scope variables
- Example of variable resolution:
  ```typescript
  // attempts in closure scope = 4
  verify(attempts <= maxRetries)
    .with("attempts", user.loginAttempts)  // attempts = 2
    .with("maxRetries", config.maxRetries); // maxRetries = 3
  // attempts in verify() resolves to 2 from context, not 4 from scope
  ```

### TypeScript Typing Strategy

With the decision to use `any` as the input type, Testy employs runtime type detection with minimal type-specific interfaces:

```typescript
// Base verification chain
interface VerifyChain<T> {
  // Core chain methods
  with(name: string, expression: any): VerifyChain<T>;
  msg(template: string): VerifyChain<T>;
  
  // Utility methods (available at any point)
  context(): Record<string, unknown>;
  throws(errorType?: Constructor<Error>): boolean;
  
  // Future advanced features
  timeout(ms: number): VerifyChain<T>;
  retry(options: RetryOptions): VerifyChain<T>;
  skip(condition: boolean, reason?: string): VerifyChain<T>;
  inspect(): VerifyChain<T>;
  debug(): VerifyChain<T>;
}

// Type-specific chains (minimal interfaces for type safety)
interface StringVerifyChain extends VerifyChain<string> {
  with<V>(name: string, value: V): StringVerifyChain;
  msg(template: string): StringVerifyChain;
  context(): Record<string, unknown>;
  throws(errorType?: Constructor<Error>): boolean;
}

interface ArrayVerifyChain<T> extends VerifyChain<T[]> {
  with<V>(name: string, value: V): ArrayVerifyChain<T>;
  msg(template: string): ArrayVerifyChain<T>;
  context(): Record<string, unknown>;
  throws(errorType?: Constructor<Error>): boolean;
}

interface ObjectVerifyChain<T extends object> extends VerifyChain<T> {
  with<V>(name: string, value: V): ObjectVerifyChain<T>;
  msg(template: string): ObjectVerifyChain<T>;
  context(): Record<string, unknown>;
  throws(errorType?: Constructor<Error>): boolean;
}

interface PromiseVerifyChain<T> extends VerifyChain<Promise<T>> {
  with<V>(name: string, value: V): PromiseVerifyChain<T>;
  msg(template: string): PromiseVerifyChain<T>;
  context(): Record<string, unknown>;
  throws(errorType?: Constructor<Error>): boolean;
  
  // Promise-specific methods (maintained as they provide unique functionality)
  resolves(): Promise<VerifyChain<T>>;
  rejects(): Promise<VerifyChain<Error>>;
  eventually(timeout?: number): Promise<VerifyChain<T>>;
}

// Runtime type detection approach
function verify(value: any): VerifyChain<any> {
  // Inspect value at runtime and return appropriate chain
  if (typeof value === 'string') {
    return createStringChain(value);
  }
  if (Array.isArray(value)) {
    return createArrayChain(value);
  }
  if (value instanceof Promise) {
    return createPromiseChain(value);
  }
  if (value !== null && typeof value === 'object') {
    return createObjectChain(value);
  }
  return createBaseChain(value);
}
```

The typing strategy ensures:
1. Simple, consistent API with `any` input
2. Runtime type detection for appropriate methods
3. Type-safe chain methods based on detected type
4. Extensible for custom types

## Distribution Strategy

Testy is published to npm under the `@grokwich` organization namespace:

1. Main package:
   - `@grokwich/testy` - Comprehensive package with all functionality

2. Internal packages (not published separately):
   - `@grokwich/testy-core`
   - `@grokwich/testy-matchers`
   - `@grokwich/testy-babel-plugin`
   - `@grokwich/testy-runtime`
   - `@grokwich/testy-cli`
   - `@grokwich/testy-test-utils`
   - `@grokwich/testy-babel-plugin-test`

This approach provides:
- Simple installation experience for users: `npm install @grokwich/testy`
- Clean internal code organization
- Easy maintenance and evolution of the codebase

The pnpm + Turborepo setup enables:
- Fast builds with intelligent caching
- Parallel task execution across packages
- Correct dependency resolution and linking
- Type checking and testing across package boundaries

## Comparison with Other Libraries

### Testy vs. Other Assertion Libraries

| Feature                   | Testy                | Chai                | Jest                | Node Assert         |
|---------------------------|----------------------|---------------------|---------------------|---------------------|
| Power Assert Capability   | ✅ (built-in)        | ❌                  | ❌                  | ❌                  |
| TypeScript Support        | ✅ (runtime-based)   | ⚠️ (partial)        | ⚠️ (partial)        | ⚠️ (minimal)        |
| Fluent API                | ✅                    | ✅                   | ✅                   | ❌                  |
| Production Usage          | ✅                    | ⚠️                   | ❌                  | ✅                   |
| Custom Matchers           | ✅                    | ✅                   | ✅                   | ❌                  |
| Async Support             | ✅                    | ✅                   | ✅                   | ⚠️                  |
| Error Reporting           | ✅ (detailed)         | ⚠️ (basic)          | ✅ (good)            | ⚠️ (minimal)        |
| Framework Integration     | ✅ (framework-agnostic) | ✅ (works with most) | ❌ (Jest only)      | ✅ (built-in)        |

Key advantages of Testy:
1. **Superior error messages** with Power Assert capabilities
2. **Runtime type detection** with appropriate method availability
3. **Production-ready** with configurable verification behavior
4. **Framework-agnostic** design that works anywhere

## Conclusion

Testy provides a modern assertion library with several key advantages:

1. **Enhanced Debugging**: Power Assert capabilities show exactly what went wrong, including all with() expressions
2. **Expression Decomposition**: `with()` enables breaking down complex expressions into named parts
3. **Runtime Type Safety**: Appropriate methods available based on runtime value type
4. **Flexible Usage**: Works in test frameworks and production code
5. **Extensible Design**: Easy to add custom matchers for domain-specific needs
6. **Zero-Cost Disabling**: Automatic lazy evaluation ensures expressions never execute when disabled

The monorepo structure with a single published package simplifies both development and usage, while the recursive AST transformation approach handles both `verify()` and `with()` expressions correctly. This architecture ensures comprehensive error reporting with step-by-step evaluation of all expressions.

By addressing common pain points in testing and verification, Testy aims to make assertions more reliable, expressive, and maintainable across the JavaScript ecosystem.
