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
│   └── chain.ts           # Chain building layer
```

### Key Components:
- `VerifyChain` interface - Chain building API
- `VerifyChainBuilder` - Chain construction and validation
- `VerifyInput` interface - Transformed verification structure
- `_testy_verify` function - Runtime verification

## Babel Plugin Package

The babel plugin package handles transformation of verification chains:

```
packages/babel-plugin/
├── src/
│   ├── index.ts              # Plugin entry point
│   ├── expression-builder.ts # Expression AST building
│   ├── chain-transformer.ts  # Chain transformation
│   └── utils/
│       ├── ast.ts           # AST utilities
│       └── evaluator.ts     # Evaluator generation
```

### Key Components:
- Expression building layer - AST nodes and evaluators
- Chain transformation layer - Final structure generation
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
│   └── chain-utils.ts   # Chain testing helpers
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
├── testy-detailed-chain-design.md    # Chain system design
├── testy-babel-transform.md          # Transformation process
├── testy-chain-examples.md           # Usage examples
├── testy-development-plan-POC.md     # Development roadmap
├── testy-project-layout.md           # Project structure
└── testy-testing-strategy.md         # Testing approach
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

1. **Chain Building Layer** (`packages/core/src/chain.ts`)
   - Defines chain building interfaces
   - Implements chain validation
   - Produces chain data structure

2. **Expression Building Layer** (`packages/babel-plugin/src/expression-builder.ts`)
   - Processes expressions into AST nodes
   - Tracks dependencies
   - Generates evaluator functions

3. **Chain Transformation Layer** (`packages/babel-plugin/src/chain-transformer.ts`)
   - Validates chain data
   - Combines components into VerifyInput
   - Generates final AST structure

4. **Runtime Layer** (`packages/core/src/verify.ts`)
   - Executes verifications
   - Manages context
   - Handles errors

## Testing Strategy

Tests are organized by layer:

1. **Chain Building Tests**
   - Method order validation
   - Expression validation
   - Chain data construction

2. **Expression Building Tests**
   - AST node creation
   - Dependency tracking
   - Evaluator generation

3. **Chain Transformation Tests**
   - VerifyInput structure
   - AST generation
   - Error handling

4. **Runtime Tests**
   - Context building
   - Expression evaluation
   - Error formatting

## Future Extensions

The modular architecture supports future additions through:

1. **New Chain Methods**
   - Add to VerifyChain interface
   - Implement in VerifyChainBuilder
   - Update transformation layer

2. **Expression Types**
   - Extend expression-builder.ts
   - Add AST node handlers
   - Update evaluator generation

3. **Runtime Features**
   - Add to VerifyInput interface
   - Implement in _testy_verify
   - Update error handling
