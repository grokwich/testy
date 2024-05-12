# Testy: Project Layout

## Overview

The project is a pnpm monorepo, organized into several packages, 
each with a specific responsibility in the verification system:

```
packages/
├── core/               # Core verification types and runtime
├── babel-plugin/      # Babel transformation plugin
├── babel-plugin-test/ # Plugin test suite
├── shared/            # Shared utilities
└── test-utils/        # Testing utilities
```

## Distribution Strategy

Testy is published to npm under the `@cmdr-dev` organization namespace:

1. Main package:
   - `@cmdr-dev/testy` - Comprehensive package with all functionality

2. Internal packages (not published separately):
   - `@cmdr-dev/testy-core`
   - `@cmdr-dev/testy-babel-plugin`
   - `@cmdr-dev/testy-test-utils`
   - `@cmdr-dev/testy-shared`
   - `@cmdr-dev/testy-babel-plugin-test`

This approach provides:
- Simple installation experience for users: `npm install @cmdr-dev/testy`
- Clean internal code organization
- Easy maintenance and evolution of the codebase

## Core Package

The core package defines the fundamental types and runtime verification:

```
packages/core/
├── src/
│   ├── index.ts           # Public API and factory function
│   ├── types.ts           # Core type definitions
│   ├── verify.ts          # Runtime verification
│   └── utils.ts           # Helper utilities
```

### Key Components:
- `SourceChain` interface - Chain parsing output
- `ExprNode`/`ExprNodes` types - Expression node structure
- `VerifyExpression` interface - Final verification structure
- `createVerify` factory function - Creates verification instances
- `_testy_verify` function - Runtime verification

## Babel Plugin Package

The babel plugin package handles transformation of verification chains:

```
packages/babel-plugin/
├── src/
│   ├── index.ts              # Plugin entry point
│   ├── chain-parser.ts       # AST to SourceChain parsing
│   ├── expr-generator.ts     # Expression node generation
│   ├── verify-builder.ts     # VerifyExpression assembly
│   └── utils/
│       ├── ast.ts           # AST utilities
│       └── evaluator.ts     # Evaluator generation
```

### Key Components:
- Chain parser (`parseVerifyChain`) - AST to SourceChain conversion
- Expression generator (`generateExpressionNodes`) - Expression to nodes conversion
- Verify builder (`generateVerifyExpression`) - Final structure assembly
- Babel plugin visitor - Chain identification and replacement

## Testing Infrastructure

The test packages provide comprehensive testing:

```
packages/babel-plugin-test/
├── src/
│   ├── chain-parser/        # Phase 1: SourceChain parsing tests
│   ├── expr-generator/      # Phase 2: Expression node generation tests
│   ├── verify-builder/      # Phase 3: VerifyExpression assembly tests
│   ├── runtime/             # Phase 4: Runtime verification tests
│   ├── test-runner.ts       # Test execution framework
│   └── fixtures/            # Test cases
│       ├── basic/           # Basic verifications
│       ├── messages/        # Message templates
│       └── errors/          # Error handling

packages/test-utils/
├── src/
│   ├── index.ts         # Testing utilities
│   ├── ast-utils.ts     # AST testing helpers
│   └── expr-utils.ts    # Expression testing helpers
```

## Shared Utilities

Common utilities used across packages:

```
packages/shared/
├── src/
│   ├── index.ts     # Public API
│   ├── logger.ts    # Logging system
│   └── errors.ts    # Error definitions
```

## Documentation

Project documentation is organized by topic:

```
docs/
├── testy-transformation-architecture.md  # Overall architecture
├── testy-source-chain-parser.md         # Chain parsing process
├── testy-expression-node-generator.md   # Node generation process
├── testy-verify-expression-builder.md   # Final assembly process
├── testy-verify-expr-schema.md          # Core schema definitions
├── testy-verify-expr-schema-examples.md # Schema examples
├── testy-runtime-verification.md        # Runtime verification details
├── testy-client-api.md                  # Factory function and chain API
├── testy-testing-strategy.md            # Testing approach
├── testy-development-plan.md            # Implementation plan
└── testy-project-layout.md              # Project structure
```

## Module Dependencies

The package dependencies are structured as follows:

```mermaid
graph TD
    Testy[@cmdr-dev/testy] --> A
    Testy --> B
    Testy --> C
    Testy --> E
    A[babel-plugin] --> B[core]
    A --> C[shared]
    D[babel-plugin-test] --> A
    D --> E[test-utils]
    E --> B
```

## Build System

The project uses:
- TypeScript for type safety
- pnpm workspaces for package management
- Turborepo for build orchestration
- Vitest for testing

Key configuration files:
```
/
├── tsconfig.base.json     # Base TypeScript config
├── pnpm-workspace.yaml    # Workspace definition
└── turbo.json            # Build pipeline config
```

## Development Workflow

1. **Factory Function and Client API** (`packages/core/src/index.ts`)
   - Implements `createVerify` factory function
   - Defines verification chain methods
   - Provides configuration options

2. **Chain Parsing Layer** (`packages/babel-plugin/src/chain-parser.ts`)
   - Traverses Babel AST
   - Extracts chain information
   - Produces SourceChain structure

3. **Expression Generation Layer** (`packages/babel-plugin/src/expr-generator.ts`)
   - Parses expressions into nodes
   - Establishes parent relationships
   - Generates evaluator functions

4. **Verify Expression Assembly** (`packages/babel-plugin/src/verify-builder.ts`)
   - Validates inputs
   - Combines components
   - Produces final structure

5. **Runtime Layer** (`packages/core/src/verify.ts`)
   - Evaluates expressions
   - Manages context
   - Handles errors
   - Formats messages

## TypeScript Configuration

Testy uses modern TypeScript settings optimized for server-side usage:

```json
{
  "target": "ES2022",
  "module": "Node16",
  "moduleResolution": "node16",
  "lib": ["ES2022"],
  "esModuleInterop": true,
  "skipLibCheck": true
}
```

These settings ensure:
- Latest ECMAScript features supported in modern Node.js versions
- ESM-compatible code aligning with Node.js's module system
- Proper resolution of ES modules including exports field in package.json
- Streamlined development workflow

## Testing Strategy

Tests are organized by transformation phase:

1. **Chain Parsing Tests**
   - AST traversal
   - Chain extraction
   - Error handling

2. **Expression Generation Tests**
   - Node generation
   - Parent relationships
   - Evaluator creation

3. **Assembly Tests**
   - Input validation
   - Structure assembly
   - Error handling

4. **Runtime Tests**
   - Expression evaluation
   - Context management
   - Error formatting

## Future Extensions

The modular architecture supports future additions through:

1. **New Expression Types**
   - Add to expr-generator.ts
   - Update node structure
   - Add evaluator types

2. **Optimization Strategies**
   - Node reuse
   - Constant folding
   - Dead code elimination

3. **Runtime Features**
   - Async expression support
   - Custom error formatters
   - Performance monitoring
