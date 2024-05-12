# Testy: Project Layout

## Overview

The project is organized into several packages, each with a specific responsibility in the verification system:

```
packages/
├── core/               # Core verification types and runtime
├── babel-plugin/      # Babel transformation plugin
├── babel-plugin-test/ # Plugin test suite
├── shared/            # Shared utilities
└── test-utils/        # Testing utilities
```

## Core Package

The core package defines the fundamental types and runtime verification:

```
packages/core/
├── src/
│   ├── index.ts           # Public API
│   ├── types.ts           # Core type definitions
│   ├── verify.ts          # Runtime verification
│   └── source-chain.ts    # Source chain types and utilities
```

### Key Components:
- `SourceChain` interface - Chain parsing output
- `ExprNodes` type - Expression node structure
- `VerifyExpression` interface - Final verification structure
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
- Chain parser - AST to SourceChain conversion
- Expression generator - Expression to nodes conversion
- Verify builder - Final structure assembly
- Babel plugin visitor - Chain identification and replacement

## Testing Infrastructure

The test packages provide comprehensive testing:

```
packages/babel-plugin-test/
├── src/
│   ├── test-runner.ts    # Test execution framework
│   ├── verify.test.ts    # Verification tests
│   └── fixtures/         # Test cases
│       ├── basic/        # Basic verifications
│       ├── messages/     # Message templates
│       └── errors/       # Error handling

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
├── testy-verify-expr-schema.md         # Core schema definitions
├── testy-verify-expr-schema-examples.md # Schema examples
└── testy-project-layout.md             # Project structure
```

## Module Dependencies

The package dependencies are structured as follows:

```mermaid
graph TD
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

1. **Chain Parsing Layer** (`packages/babel-plugin/src/chain-parser.ts`)
   - Traverses Babel AST
   - Extracts chain information
   - Produces SourceChain structure

2. **Expression Generation Layer** (`packages/babel-plugin/src/expr-generator.ts`)
   - Parses expressions into nodes
   - Establishes parent relationships
   - Generates evaluator functions

3. **Verify Expression Assembly** (`packages/babel-plugin/src/verify-builder.ts`)
   - Validates inputs
   - Combines components
   - Produces final structure

4. **Runtime Layer** (`packages/core/src/verify.ts`)
   - Evaluates expressions
   - Manages context
   - Handles errors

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
   - Async evaluation
   - Type checking
   - Performance monitoring
