# validation: Project Layout

## Overview

The project is a pnpm monorepo, organized into several packages, 
each with a specific responsibility in the validation system:

```
packages/
├── shared/            # Logger, unified configuration, color helpers (no Testy deps)
├── core/              # Layer 1: core types, errors, createTesty() factory
├── babel-plugin/      # Layers 2-5: Babel transformation plugin
├── runtime/           # Layer 6: __testy_validate, formatters, reporters
├── testy/             # Main user-facing package (re-exports + default assert/testy instances)
├── cli/               # testy-cli command-line tool
├── test-utils/        # Testing utilities
├── test-fixtures/     # DSL source fixtures for tests (private)
└── test-integration/  # Cross-package integration / end-to-end tests (private)
```

The repository root `package.json` is named `testy-monorepo` (private) and only orchestrates the workspace via turbo.

## Distribution Strategy

Testy is published to npm under the `@cmdr-dev` organization namespace:

1. Main package:
   - `@cmdr-dev/testy` - Comprehensive runtime package (re-exports core, runtime and shared)

2. Build-time / tooling packages (installed separately, see [Package Structure](./testy-package-structure.md)):
   - `@cmdr-dev/testy-babel-plugin`
   - `@cmdr-dev/testy-cli`

3. Internal packages (dependencies of the above, not documented for end users):
   - `@cmdr-dev/testy-core`
   - `@cmdr-dev/testy-runtime`
   - `@cmdr-dev/testy-shared`

4. Development-only packages (not published):
   - `@cmdr-dev/testy-test-utils`
   - `@cmdr-dev/testy-test-fixtures`
   - `@cmdr-dev/testy-test-integration`

This approach provides:
- Simple installation experience for users: `npm install @cmdr-dev/testy`
- Clean internal code organization
- Easy maintenance and evolution of the codebase

## Core Package

The core package (Layer 1) defines the fundamental types, errors and the client factory:

```
packages/core/
├── src/
│   ├── index.ts              # Public API (re-exports layer1)
│   ├── layer1/
│   │   ├── types.ts          # Core type definitions
│   │   ├── errors.ts         # TestyError hierarchy, ValidationError, ErrorCodes
│   │   ├── constants.ts      # TestyScriptNode tuple indices (PARENT, LOC, EVAL)
│   │   ├── utils.ts          # Helper utilities
│   │   └── testy-dsl.ts      # createTesty() factory and TestyDSL implementation
│   └── tests/
│       └── L1-types.test.ts
```

### Key Components:
- `TestyAST` interface - DSL parsing output
- `ExprNode`/`ExprNodes` types - Expression node structure
- `TestyTarget` interface - Validation structure built at transform time
- `TestyScript` / `TestyScriptNode` - Compact runtime format
- `ValidationError` and the `TestyError` / `UserError` / `InternalError` hierarchy
- `createTesty` factory function - Creates testy instances

## Runtime Package

The runtime package (Layer 6) contains the code that transformed programs call:

```
packages/runtime/
├── src/
│   ├── index.ts                  # Public API (re-exports __testy_validate, formatters, reporters)
│   ├── layer6/
│   │   ├── validation.ts         # __testy_validate (lazy evaluation, mode/reporter handling)
│   │   ├── validation.test.ts
│   │   ├── reporters.ts          # FailFastReporter, LogOnlyReporter, getDefaultReporter
│   │   ├── default-formatter.ts  # DefaultFormatter (step-by-step text)
│   │   ├── graph-formatter.ts    # GraphFormatter (tree view)
│   │   ├── format-utils.ts       # Shared formatting helpers
│   │   └── stack-trace-utils.ts  # Caller location extraction
```

## Babel Plugin Package

The babel plugin package handles transformation of testy DSL, organized in a layered architecture with co-located tests:

```
packages/babel-plugin/
├── src/
│   ├── index.ts              # Package entry point (re-exports layer5 plugin as default, PluginOptions, utils)
│   ├── types.d.ts            # Type definitions
│   ├── layer2/               # Layer 2: DSL Parsing
│   │   ├── ast-finder.ts     # Testy call/binding detection (findTestyCalls, isTestyCall)
│   │   ├── babel-to-testy-ast.ts # TestyAST construction
│   │   ├── call-matching.test.ts # Exact module/function name matching (matchesModulePattern, isTestyCall)
│   │   ├── dsl-parser.test.ts # Tests for DSL parsing
│   │   └── index.ts          # Layer exports
│   ├── layer3/               # Layer 3: Expression Generation
│   │   ├── expr-generator.ts # Expression node generation (ExprNodeGenerator)
│   │   ├── expr-generator.test.ts # Tests for expression generation
│   │   └── index.ts          # Layer exports (buildExpressionNodes)
│   ├── layer4/               # Layer 4: Target Builder
│   │   ├── error-handling.ts # Error management
│   │   ├── target-builder.ts # TestyTarget assembly
│   │   ├── target-builder.test.ts # Tests for target building
│   │   ├── target-validator.ts # Validation utilities
│   │   └── index.ts          # Layer exports
│   ├── layer5/               # Layer 5: Script Generator + plugin
│   │   ├── plugin.ts         # Babel plugin visitor (default export)
│   │   ├── build-errors.test.ts # Usage errors fail the build
│   │   ├── testy-script-generator.ts # TestyTarget -> TestyScript AST, __testy_validate call
│   │   ├── testy-script-generator.test.ts
│   │   └── index.ts          # Layer exports
│   └── utils/                # Shared utilities
│       ├── babel-helpers.ts  # Babel-specific utilities (parseCode, findNodes, getLocation, ...)
│       ├── transform-js-code.ts # transformJsCode(): transform a JS module string (testing API)
│       ├── transform-js-code.test.ts
│       ├── test-helpers.ts   # createExprNode() test helper
│       └── index.ts          # Utils exports
```

### Key Components:
- TestyDSL parser (`babelToTestyAST`) - DSL to TestyAST conversion
- Expression generator (`buildExpressionNodes` / `ExprNodeGenerator`) - Expression to nodes conversion
- Target builder (`compileTestyAST`, `buildTestyTarget`) - Final structure assembly
- Script generator (`targetToScriptAST`, `generateValidateCall`) - TestyScript and evaluator generation
- Babel plugin visitor (`layer5/plugin.ts`) - DSL identification and replacement

## CLI Package

```
packages/cli/
├── bin/testy-cli.js          # Executable (bins: testy-cli, testy)
├── src/
│   ├── index.ts              # Programmatic API (transformFile, transformFiles, printSummary, createProgram, runCLI)
│   ├── cli.ts                # commander program: transform, watch (placeholder), config init, info
│   ├── transform.ts          # File transformation via the Babel plugin
│   ├── transform.test.ts
│   └── config-generator.ts   # `config init` implementation
└── README.md
```

## Main Package

```
packages/testy/
├── src/
│   ├── index.ts              # Re-exports core API, shared and runtime
│   ├── defaults.ts           # Default `assert` and `testy` instances
│   └── index.test.ts
```

## Testing Infrastructure

The test packages provide comprehensive testing:

```
packages/test-integration/
├── src/
│   ├── integration.test.ts         # Babel plugin transformation of fixture files
│   ├── end-to-end.test.ts          # Transform + execute (vm) + __testy_validate
│   ├── vm-execution.test.ts        # vm.Script execution of transformed code
│   ├── ast-finder.test.ts          # Testy call/binding detection
│   ├── context-arrow.test.ts       # ctx => ... context arrow functions
│   ├── runtime-config.test.ts      # Modes, instance enabled/formatter/reporter, build-time erasure
│   ├── short-circuit.test.ts       # &&, ||, ??, ?: short-circuit evaluation
│   ├── regressions.test.ts         # Transform + runtime regression cases
│   ├── formatter/
│   │   ├── default-formatter-v2.test.ts
│   │   └── graph-formatter-v2.test.ts
│   ├── eval-transformed-code.ts    # Helpers: evalTransformedJSCode, expectTransformedCodeTo*
│   ├── validation-testing.ts       # Helpers: expectTransformEvalToSucceed / ...ToThrowValidationError
│   └── fixtures/                   # Source fixtures (minimal.ts, simple.ts, testies.ts, validation-tests.js, validation-tests-cjs.cjs)
└── README.md

packages/test-utils/
├── src/
│   ├── index.ts         # Re-exports
│   ├── babel-utils.ts   # parseJavascript, findFirstCallExpression, findCallExpression, predicates
│   ├── logger-spy.ts    # createLogSpies, withLogSpies
│   ├── logger-spy.test.ts
│   └── ansi-utils.ts    # stripAnsi, hasAnsiColors, extractAnsiCodes

packages/test-fixtures/
├── src/
│   ├── index.ts
│   └── dsl/
│       ├── basic/       # simple.ts, with-msg.ts
│       ├── context/     # with-obj.ts, with-vars.ts
│       └── errors/      # malformed.ts, throws.ts
```

## Shared Utilities

Common utilities used across packages:

```
packages/shared/
├── src/
│   ├── index.ts           # Public API
│   ├── logger.ts          # Logging system (getLogger, LogLevel, LogFormatter, LogWriter, getDefaultLogLevel; default level warn, TESTY_LOG_LEVEL)
│   ├── logger.test.ts
│   ├── config.ts          # Unified configuration system
│   ├── config.test.ts
│   ├── default-config.ts  # Default configuration values (exported as defaultTestyConfig)
│   ├── color-utils.ts     # `colors` helpers honoring format.colors
│   └── color-utils.test.ts
```

(Error definitions live in `packages/core/src/layer1/errors.ts`.)

## Documentation

Project documentation is organized by topic:

```
docs/
├── testy-developer-guide.md              # User guide
├── testy-developer-config.md             # Configuration guide
├── testy-client-api.md                   # Factory function and testy API
├── testy-package-structure.md            # Published packages
├── testy-project-layout.md               # Project structure
├── testy-layered-architecture.md         # Layers 1-6
├── testy-transformation-architecture.md  # Overall architecture
├── testy-dsl-parser.md                   # DSL parsing process
├── testy-expression-node-generator.md    # Node generation process
├── testy-target-builder.md               # Final assembly process
├── testy-target-schema.md                # Core schema definitions
├── testy-target-schema-examples.md       # Schema examples
├── testy-target-validation.md            # Runtime validation details
├── testy-graph-formatter.md              # Graph formatter
├── testy-domain-*.md                     # Domain model documents
├── testy-testing-strategy.md             # Testing approach
└── archive/                              # Historical documents (not current)
```

## Module Dependencies

The package dependencies are structured as follows:

```mermaid
graph TD
    Testy[@cmdr-dev/testy] --> R[runtime]
    Testy --> B
    Testy --> C
    A[babel-plugin] --> B[core]
    A --> C[shared]
    R --> B
    R --> C
    B --> C
    CLI[cli] --> A
    CLI --> B
    CLI --> C
    D[test-integration] --> A
    D --> R
    D --> E[test-utils]
    E --> B
    E --> C
    F[test-fixtures] --> B
```

(`test-integration` also depends on `core` and `shared`; `babel-plugin` has dev-dependencies on `runtime` and `test-utils`.)

## Build System

The project uses:
- TypeScript for type safety
- pnpm workspaces for package management
- Turborepo for build orchestration
- Vitest for testing
- ESLint (flat config with typescript-eslint) for linting
- Node.js 22 (exactly 22.17.1 pinned via `.nvmrc` and `use-node-version` in `.npmrc`; `engines.node` is `>=22`), pnpm >= 9

Key configuration files:
```
/
├── package.json           # Root "testy-monorepo": turbo-driven scripts
├── tsconfig.base.json     # Base TypeScript config (incl. @cmdr-dev/* path mappings)
├── tsconfig.json          # Solution file with project references
├── pnpm-workspace.yaml    # Workspace definition
├── turbo.json             # Build pipeline config
├── eslint.config.js       # ESLint flat config
├── .nvmrc / .npmrc        # Node version pin, pnpm settings
└── scripts/clean-generated.cjs  # Used by `pnpm clean:mess`
```

Root scripts: `pnpm build`, `pnpm test` (each package with tests runs `vitest run`; turbo builds first), `pnpm test:coverage`, `pnpm lint` (each package runs `eslint src`) and `pnpm clean` run via turbo across all packages; `clean:node`, `clean:turbo`, `clean:mess` and `cloc` are plain root scripts. Inside core, shared, testy, test-utils and cli, `pnpm test:watch` runs `vitest` in watch mode.

## Development Workflow

1. **Factory Function and Client API** (`packages/core/src/layer1/testy-dsl.ts`)
   - Implements `createTesty` factory function
   - Defines testy DSL methods
   - Provides configuration options

2. **DSL Parsing Layer** (`packages/babel-plugin/src/layer2/`)
   - Traverses Babel AST
   - Extracts TestyDSL information
   - Produces TestyAST structure

3. **Expression Generation Layer** (`packages/babel-plugin/src/layer3/expr-generator.ts`)
   - Parses expressions into nodes
   - Establishes parent relationships

4. **Testy Target Assembly** (`packages/babel-plugin/src/layer4/target-builder.ts`)
   - Validates inputs
   - Combines components
   - Produces final structure

5. **Script Generation Layer** (`packages/babel-plugin/src/layer5/testy-script-generator.ts`)
   - Converts TestyTarget to the compact TestyScript format
   - Generates evaluator functions
   - Emits the `__testy_validate(...)` call (`layer5/plugin.ts` wires it into Babel)

6. **Runtime Layer** (`packages/runtime/src/layer6/validation.ts`)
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
  "moduleResolution": "Node16",
  "lib": ["ES2022"],
  "strict": true,
  "esModuleInterop": true,
  "skipLibCheck": true,
  "composite": true,
  "declaration": true
}
```

(Excerpt of `tsconfig.base.json` `compilerOptions`; each package's `tsconfig.json` extends it.)

These settings ensure:
- Latest ECMAScript features supported in modern Node.js versions
- ESM-compatible code aligning with Node.js's module system
- Proper resolution of ES modules including exports field in package.json
- Streamlined development workflow

## Testing Strategy

Tests are organized by transformation phase (see [Testing Strategy](./testy-testing-strategy.md)):

1. **DSL Parsing Tests**
   - Parse DSL (from Babel AST)
   - TestyAST extraction
   - Error handling

2. **Expression Generation Tests**
   - Node generation
   - Parent relationships

3. **Assembly Tests**
   - Input validation
   - Structure assembly
   - Error handling

4. **Script Generation Tests**
   - TestyScript tuple format
   - Evaluator creation

5. **Runtime Tests**
   - Expression evaluation
   - Context management
   - Error formatting

## Future Extensions

The modular architecture supports future additions through:

1. **New Expression Types**
   - Add to expr-generator.ts (Layer 3)
   - Update node structure
   - Add evaluator generation in testy-script-generator.ts (Layer 5)

2. **Optimization Strategies**
   - Node reuse
   - Constant folding
   - Dead code elimination

3. **Runtime Features**
   - Async expression support
   - Performance monitoring
