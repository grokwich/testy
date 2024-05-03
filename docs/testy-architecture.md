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
   - Type-aware methods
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
│   ├── cli/               # Command-line interface
│   ├── runtime/           # Runtime verification function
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

- `@cmdr-dev/testy` - Main package that users install
- Internal packages (not published independently):
  - `@cmdr-dev/testy-core`
  - `@cmdr-dev/testy-matchers`
  - `@cmdr-dev/testy-babel-plugin` 
  - `@cmdr-dev/testy-cli`
  - `@cmdr-dev/testy-runtime`

### Package: `@cmdr-dev/testy-core`

**Responsibilities:**
- Core verification function implementation
- Base types and interfaces
- Configuration management
- Error reporting

**Key Files:**
```
@cmdr-dev/testy-core/
├── src/
│   ├── verify.ts          // Main verification function
│   ├── config.ts          // Configuration options
│   ├── types.ts           // Type definitions
│   ├── reporting.ts       // Error reporting utilities
│   └── errors.ts          // Error handling
```

### Package: `@cmdr-dev/testy-matchers`

**Responsibilities:**
- Extended verification capabilities (matches, throws, etc.)
- Specialized matcher implementations
- Type-specific verification extensions

**Key Files:**
```
@cmdr-dev/testy-matchers/
├── src/
│   ├── index.ts           // Main exports
│   ├── string.ts          // String matchers
│   ├── array.ts           // Array matchers
│   ├── object.ts          // Object matchers
│   ├── exception.ts       // Exception matchers
│   └── type-matchers.ts   // Type verification
```

### Package: `@cmdr-dev/testy-babel-plugin`

**Responsibilities:**
- Recursive AST transformation for Power Assert
- Single-pass expression evaluation
- Preserving semantics of non-idempotent operations
- Code instrumentation for detailed reporting
- Chain detection and transformation for `verify().with().msg()`
- Context building from with expressions

**Key Files:**
```
@cmdr-dev/testy-babel-plugin/
├── src/
│   ├── index.ts                // Plugin entry point
│   ├── transform.ts            // AST transformation core
│   ├── chain-detector.ts       // Verify chain detection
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
│   ├── reporting.ts            // Reporting metadata generation
│   └── context-builder.ts      // With expression context building
```

### Package: `@cmdr-dev/testy-runtime`

**Responsibilities:**
- Runtime verification function (`_testy_verify`)
- Error formatting and reporting
- Context building from with expressions
- Execution orchestration

**Key Files:**
```
@cmdr-dev/testy-runtime/
├── src/
│   ├── verify.ts          // _testy_verify implementation
│   ├── error.ts           // VerificationError class
│   ├── formatter.ts       // Error formatting utilities
│   └── context.ts         // Context building from with expressions
```

### Package: `@cmdr-dev/testy-cli`

**Responsibilities:**
- Command-line tools for post-build transformation
- Project configuration
- Integration with build systems

**Key Files:**
```
@cmdr-dev/testy-cli/
├── src/
│   ├── index.ts           // CLI entry point
│   ├── commands/          // CLI commands
│   │   ├── transform.ts   // Transform command
│   │   └── init.ts        // Initialization command
│   └── config.ts          // CLI configuration
```

### Package: `@cmdr-dev/testy`

**Responsibilities:**
- Main package entry point
- Re-exports from core packages
- Simplified API for common use cases

**Key Files:**
```
@cmdr-dev/testy/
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
function verify<T>(expression: T | (() => T)): VerifyChain<T>;
```

**Verification Chain Interface:**
```typescript
interface VerifyChain<T> {
  // Expression decomposition
  with<K extends string, V>(name: K, expression: V | (() => V)): VerifyChain<T> & Record<K, V>;
  
  // Message customization
  msg(template: string): VerifyChain<T>;
  
  // Context setting
  context(description: string): VerifyChain<T>;
  
  // Custom validation
  satisfies<R>(predicate: (value: T) => R | {valid: boolean, message?: string}): VerifyChain<T>;
  
  // Special verification types
  throws<E extends Error>(errorType?: Constructor<E>): VerifyChain<T>;
  matches(pattern: RegExp): VerifyChain<T>;
  includes(value: any): VerifyChain<T>;
  hasProperty(name: string, value?: any): VerifyChain<T>;
  
  // Advanced features
  eventually(timeout?: number): VerifyChain<T>;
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
```typescript
const assert = createVerify({ name: 'assert', enabled: true });
const expect = createVerify({ name: 'expect', enabled: true });
const testy = createVerify({ name: 'testy', enabled: process.env.NODE_ENV !== 'production' });
```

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

### TypeScript Typing Strategy

Core types for extensibility:

```typescript
// Base verification chain
interface VerifyChain<T> {
  // Core expression decomposition
  with<K extends string, V>(name: K, expression: V | (() => V)): VerifyChain<T> & Record<K, V>;
  
  // Core methods
  msg(template: string): VerifyChain<T>;
  context(description: string): VerifyChain<T>;
  satisfies<R>(predicate: (value: T) => R | ValidationResult): VerifyChain<T>;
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

The typing strategy ensures:
1. Type-safe chain methods based on value type
2. Proper type inference for `with()` expressions
3. Context values accessible in message templates
4. Extensible for custom types

## Distribution Strategy

Testy is published to npm under the `@cmdr-dev` organization namespace:

1. Main package:
   - `@cmdr-dev/testy` - Comprehensive package with all functionality

2. Internal packages (not published separately):
   - `@cmdr-dev/testy-core`
   - `@cmdr-dev/testy-matchers`
   - `@cmdr-dev/testy-babel-plugin`
   - `@cmdr-dev/testy-runtime`
   - `@cmdr-dev/testy-cli`

This approach provides:
- Simple installation experience for users: `npm install @cmdr-dev/testy`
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

## Conclusion

Testy provides a modern, type-safe assertion library with several key advantages:

1. **Enhanced Debugging**: Power Assert capabilities show exactly what went wrong, including all with() expressions
2. **Expression Decomposition**: `with()` enables breaking down complex expressions into named parts
3. **Type Safety**: First-class TypeScript support with specialized matchers
4. **Flexible Usage**: Works in test frameworks and production code
5. **Extensible Design**: Easy to add custom matchers for domain-specific needs

The monorepo structure with a single published package simplifies both development and usage, while the recursive AST transformation approach handles both `verify()` and `with()` expressions correctly. This architecture ensures comprehensive error reporting with step-by-step evaluation of all expressions.

By addressing common pain points in testing and verification, Testy aims to make assertions more reliable, expressive, and maintainable across the JavaScript ecosystem.

---