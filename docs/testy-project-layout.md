# validation: Project Layout

## Overview

The project is a pnpm monorepo, organized into several packages, 
each with a specific responsibility in the validation system:

```
packages/
├── core/               # Core validation types and runtime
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

The core package defines the fundamental types and runtime validation:

```
packages/core/
├── src/
│   ├── index.ts           # Public API and factory function
│   ├── types.ts           # Core type definitions
│   ├── validation.ts          # Runtime validation
│   └── utils.ts           # Helper utilities
```

### Key Components:
- `TestyAST` interface - DSL parsing output
- `ExprNode`/`ExprNodes` types - Expression node structure
- `TestyTarget` interface - Final validation structure
- `createTesty` factory function - Creates testy instances
- `__testy_validate` function - Runtime validation

## Babel Plugin Package

The babel plugin package handles transformation of testy DSL, organized in a layered architecture with co-located tests:

```
packages/babel-plugin/
├── src/
│   ├── index.ts              # Plugin entry point
│   ├── types.d.ts            # Type definitions
│   ├── layer2/               # Layer 2: DSL Parsing
│   │   ├── ast-finder.ts     # AST traversal utilities
│   │   ├── babel-to-testy-ast.ts # TestyAST construction
│   │   ├── dsl-cursor.ts     # DSL navigation
│   │   ├── dsl-parser.test.ts # Tests for DSL parsing
│   │   └── index.ts          # Layer exports
│   ├── layer3/               # Layer 3: Expression Generation
│   │   ├── evaluator-factory.ts # Evaluator creation
│   │   ├── expr-generator.ts # Expression node generation
│   │   ├── expr-generator.test.ts # Tests for expression generation
│   │   └── index.ts          # Layer exports
│   ├── layer4/               # Layer 4: Target Builder
│   │   ├── error-handling.ts # Error management
│   │   ├── target-builder.ts # TestyTarget assembly
│   │   ├── target-builder.test.ts # Tests for target building
│   │   ├── target-validator.ts # Validation utilities
│   │   └── index.ts          # Layer exports
│   └── utils/                # Shared utilities
│       ├── babel-helpers.ts  # Babel-specific utilities
│       └── index.ts          # Utils exports
```

### Key Components:
- TestyDSL parser (`parseTestyDSL`) - DSL to TestyAST conversion
- Expression generator (`buildExpressionNodes`) - Expression to nodes conversion
-  builder (`buildTestyTarget`) - Final structure assembly
- Babel plugin visitor - DSL identification and replacement

## Testing Infrastructure

The test packages provide comprehensive testing:

```
packages/babel-plugin-test/
├── src/
│   ├── dsl-parser/        # Phase 1: TestyAST parsing tests
│   ├── expr-generator/      # Phase 2: Expression node generation tests
│   ├── testy-builder/      # Phase 3: TestyTarget assembly tests
│   ├── runtime/             # Phase 4: Runtime validation tests
│   ├── test-runner.ts       # Test execution framework
│   └── fixtures/            # Test cases
│       ├── basic/           # Basic validations
│       ├── messages/        # Message templates
│       └── errors/          # Error handling

packages/test-utils/
├── src/
│   ├── index.ts         # Testing utilities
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
├── testy-testy-dsl-parser.md         # DSL parsing process
├── testy-expression-node-generator.md   # Node generation process
├── testy-testy-expression-builder.md   # Final assembly process
├── testy-target-schema.md          # Core schema definitions
├── testy-testy-expr-schema-examples.md # Schema examples
├── testy-target-validation.md        # Runtime validation details
├── testy-client-api.md                  # Factory function and testy API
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
   - Implements `createTesty` factory function
   - Defines testy DSL methods
   - Provides configuration options

2. **DSL Parsing Layer** (`packages/babel-plugin/src/dsl-parser.ts`)
   - Traverses Babel AST
   - Extracts TestyDSL information
   - Produces TestyAST structure

3. **Expression Generation Layer** (`packages/babel-plugin/src/expr-generator.ts`)
   - Parses expressions into nodes
   - Establishes parent relationships
   - Generates evaluator functions

4. **Testy Target Assembly** (`packages/babel-plugin/src/target-builder.ts`)
   - Validates inputs
   - Combines components
   - Produces final structure

5. **Runtime Layer** (`packages/core/src/validation.ts`)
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

1. **DSL Parsing Tests**
   - Parse DSL (from Babel AST)
   - TestyAST extraction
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
