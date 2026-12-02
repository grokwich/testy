# validation: Layered Architecture

## Overview

Testy implements a testy DSL system using a layered transformation approach. The system transforms code like `testy(x > 5).msg("Error message")` into optimized runtime validation functions that maintain detailed error reporting and contextual information.

This document outlines the layered architecture, the responsibilities of each layer, and how they interact to provide the complete validation system.

## Transformation Layers

Testy's architecture is divided into distinct layers, each with specific responsibilities in the transformation pipeline:

```mermaid
flowchart TD
    A[Source Code\ntesty(x > 5).msg("Error")] --> B[Layer 1: Core Types]
    B --> C[Layer 2: DSL Parsing]
    C --> D[Layer 3: Expression Generation]
    D --> E[Layer 4: Target Builder]
    E --> F[Layer 5: Script Generator]
    F --> G[Layer 6: Runtime Validation]
    
    style F fill:#ffcc99,stroke:#ff9933,stroke-width:2px
```

### Layer 1: Core Types and Utilities

**Purpose**: Define the fundamental types and utilities used throughout the system.

**Key Components**:
- Type definitions (`TestyAST`, `ExprNode`, `TestyTarget`, `TestyScript`)
- Error hierarchy (`TestyError`, `ValidationError`, `UserError`, `InternalError` and subclasses, `ErrorCodes`)
- Utility functions and TestyScript tuple index constants (`PARENT`, `LOC`, `EVAL`)
- Factory methods (`createTesty`, in `layer1/testy-dsl.ts`)

**Packages**:
- `@cmdr-dev/testy-core` (`layer1/` directory)

**Documentation**:
- [Core Schema Definitions](./testy-target-schema.md)
- [Schema Examples](./testy-target-schema-examples.md)

**Test Coverage**:
- `core/src/tests/L1-types.test.ts`: Type validations

### Layer 2: DSL Parsing

**Purpose**: Transform Babel AST of testy DSL into `TestyAST` structures.

**Input**: Babel AST of testy DSL (`testy(x > 5).msg("Error")`)  
**Output**: `TestyAST` object with expression details

**Key Components**:
- TestyDSL parser (`babelToTestyAST`)
- Testy call and binding detection (`findTestyCalls`, `isTestyCall` in `ast-finder.ts`), driven by the `babel` configuration section; module patterns and function names match exactly, never by substring (`matchesModulePattern`)

**Packages**:
- `@cmdr-dev/testy-babel-plugin` (`layer2/` directory)

**Documentation**:
- [DSL Parsing Process](./testy-dsl-parser.md)

**Test Coverage**:
- `layer2/dsl-parser.test.ts`: DSL parsing
- `layer2/call-matching.test.ts`: Exact module/function name matching
- `test-integration/src/ast-finder.test.ts`: Testy call/binding detection

### Layer 3: Expression Generation

**Purpose**: 
Build expression nodes from TestyAST testy()/with() source expressions.
A set of Expression Nodes are built for the testy() expression and each of the with() expressions.

**Input**: `TestyAST` object  
**Output**: Expression nodes with parent references (no evaluator functions yet; those are generated in Layer 5).

**Key Components**:
- Expression generator (`buildExpressionNodes`, `ExprNodeGenerator`)
- Parent-child relationship establishment
- Global ID sequencing: one `ExprNodeGenerator` is shared for the testy() expression and all with() expressions of a call, so node IDs are unique across the whole target

**Packages**:
- `@cmdr-dev/testy-babel-plugin` (`layer3/` directory)

**Documentation**:
- [Expression Node Generation](./testy-expression-node-generator.md)

**Test Coverage**:
- `layer3/expr-generator.test.ts`: Expression generation

### Layer 4: Target Builder

**Purpose**: Assemble the complete validation expression structure.

**Input**: `TestyAST` and expression nodes  
**Output**: Complete `TestyTarget` with nodes, context, and metadata

**Key Components**:
- Target builder (`compileTestyAST`, which runs Layer 3 and then `buildTestyTarget`)
- Target validator for structure validation (e.g. message template variables must be defined via `with()`)
- Error handling utilities
- Source location tracking

**Packages**:
- `@cmdr-dev/testy-babel-plugin` (`layer4/` directory)

**Documentation**:
- [Validation Expression Building](./testy-target-builder.md)

**Test Coverage**:
- `layer4/target-builder.test.ts`: Validation expression building

### Layer 5: Script Generator

**Purpose**: Transform the complete TestyTarget into an optimized TestyScript format for runtime efficiency.

**Input**: `TestyTarget` object  
**Output**: Optimized `TestyScript` with tuple-based node representation

**Key Components**:
- Script generator (`targetToScriptAST`, `generateValidateCall`)
- Tuple-based node representation
- Evaluator function generation (`(ctx, res) => ...`)
- Compact location representation
- The Babel plugin visitor (`layer5/plugin.ts`), which wires Layers 2-5 together, adds `instance: <callee>` to the TestyScript when the callee is bound in scope, erases calls of instances whose mode is `erased` in the build environment, turns usage errors into build errors (code frame at the call), and adds the runtime import (only to files in which a call was transformed)

**Packages**:
- `@cmdr-dev/testy-babel-plugin` (`layer5/` directory)

**Documentation**:
- [Target Schema](./testy-target-schema.md)
- [Transformation Model](./testy-domain-transformation-model.md)

**Test Coverage**:
- `babel-plugin/src/layer5/testy-script-generator.test.ts`: Script generation
- `babel-plugin/src/layer5/build-errors.test.ts`: Usage errors fail the build
- `test-integration/src/integration.test.ts`, `end-to-end.test.ts`, `vm-execution.test.ts`, `context-arrow.test.ts`, `regressions.test.ts`: Full plugin pipeline

### Layer 6: Runtime Validation

**Purpose**: Evaluate validation expressions at runtime.

**Input**: `TestyScript` object  
**Output**: Boolean result or thrown error

**Key Components**:
- Runtime validation (`__testy_validate`)
- Lazy, top-down evaluation process (children evaluated on first access through `res[id]`, so `&&`, `||`, `??` and `?:` short-circuit)
- Mode / instance handling (skip when `disabled` / `erased` or the instance is not enabled; throw in `fail-fast`, report in `report-fast` or with an instance reporter)
- Context management
- Error message formatting (template interpolation into `ValidationError.message`)
- Error handling
- Formatters (`DefaultFormatter`, `GraphFormatter`) that render a `ValidationError` for display
- Reporters (`FailFastReporter`, `LogOnlyReporter`, `getDefaultReporter`; `layer6/reporters.ts`)

> Note: formatters and reporters are exported for explicit use, and `__testy_validate` also uses them when it reports a failure: the reporter is the instance `reporter` (from `createTesty()`), else `LogOnlyReporter` in mode `report-fast`; the formatter is the instance `formatter`, else the one selected by `format.formatter`. With no reporter (mode `fail-fast`, the default) it throws the `ValidationError`.

**Packages**:
- `@cmdr-dev/testy-runtime` (`layer6/` directory)

**Documentation**:
- [Runtime Validation](./testy-target-validation.md)

**Test Coverage**:
- `runtime/src/layer6/validation.test.ts`: Runtime validation
- `test-integration/src/short-circuit.test.ts`: Short-circuit evaluation
- `test-integration/src/runtime-config.test.ts`: Modes, instance enabled/formatter/reporter, build-time erasure
- `test-integration/src/formatter/default-formatter-v2.test.ts`, `graph-formatter-v2.test.ts`: Formatters

## Package Structure

The Testy system is organized into several packages, each responsible for specific layers of the architecture:

```mermaid
graph TD
    Testy[@cmdr-dev/testy] --> B
    Testy --> C
    Testy --> D
    A[babel-plugin] --> B[core]
    A --> D[shared]
    B --> D
    C[runtime] --> B
    C --> D
    G[cli] --> A
    E[test-integration] --> A
    E --> C
    E --> F[test-utils]
    F --> B
```

(Simplified: `cli` also depends on `core` and `shared`, `test-integration` on `core` and `shared`, `test-utils` on `shared`, `test-fixtures` on `core`; `babel-plugin` has dev-dependencies on `runtime` and `test-utils`. See `deps.dot` at the repository root.)

### Package Responsibilities

1. **@cmdr-dev/testy-core**:
   - Contains Layer 1 (Core Types)
   - Provides fundamental types and utilities used by all other packages
   - Depends only on `@cmdr-dev/testy-shared` (logger, configuration)

2. **@cmdr-dev/testy-babel-plugin**:
   - Contains Layers 2-5 (DSL Parsing through Script Generation)
   - Responsible for build-time transformations
   - Depends on testy-core for types and testy-shared for logging/configuration (dev-dependencies on testy-runtime and testy-test-utils for tests)

3. **@cmdr-dev/testy-runtime**:
   - Contains Layer 6 (Runtime Validation)
   - Provides runtime validation, formatters and reporters
   - Depends on testy-core for types and testy-shared for logging/colors

4. **@cmdr-dev/testy-test-integration**:
   - Cross-package integration and end-to-end tests for the full pipeline (per-layer unit tests are co-located with each layer)
   - Depends on core, shared, babel-plugin, runtime and test-utils

5. **@cmdr-dev/testy-shared**:
   - Not part of a layer; used by all layers
   - Logging, unified configuration, color helpers
   - No dependencies on other Testy packages

6. **@cmdr-dev/testy**:
   - Main package that re-exports functionality from core, runtime and shared
   - Provides the default `assert` and `testy` instances
   - Entry point for users

7. **@cmdr-dev/testy-cli**:
   - Command-line wrapper around the Babel plugin (Layers 2-5) for transforming files, plus `config init`

8. **@cmdr-dev/testy-test-utils** / **@cmdr-dev/testy-test-fixtures**:
   - Test helpers and DSL fixtures used by tests

## Transformation Flow Example

Here's an example of how a validation expression transforms through the layers:

1. **Original Code**:
   ```js
   testy(x > 5).msg("Value #{x} must be greater than 5").with("x", x);
   ```

2. **After Layer 2 (DSL Parsing)**:
   ```js
   {
     validation: { expression: "x > 5", loc: [1, 6] },
     msg: { template: "Value #{x} must be greater than 5", loc: [1, 17] },
     with: [{ name: "x", expression: "x", loc: [1, 64] }]
   }
   ```

3. **After Layer 3 (Expression Generation)**:
   ```js
   {
     // TestyAST from Layer 2
     // Added expression nodes with parent-child relationships
     // (simplified: real nodes also carry absLoc and the Babel node; child nodes carry loc [start, length])
     // IDs are assigned pre-order (root first) and continue across the with() expressions
     nodes: {
       2: { 
         code: "x", 
         parent: 1, 
         loc: [0, 1],
         nodeType: "Identifier",
         meta: {}
       },
       3: { 
         code: "5", 
         parent: 1, 
         loc: [4, 1],
         nodeType: "NumericLiteral",
         meta: {}
       },
       1: { 
         code: "x > 5", 
         parent: null, 
         nodeType: "BinaryExpression",
         meta: { operator: ">" }
       }
     }
   }
   ```

4. **After Layer 4 (Target Builder)**:
   ```js
   {
     validation: {
       code: "x > 5",
       loc: [1, 6],
       nodes: {
         2: { 
           code: "x", 
           parent: 1, 
           loc: [0, 1],
           nodeType: "Identifier",
           meta: {}
         },
         3: { 
           code: "5", 
           parent: 1, 
           loc: [4, 1],
           nodeType: "NumericLiteral",
           meta: {}
         },
         1: { 
           code: "x > 5", 
           parent: null, 
           nodeType: "BinaryExpression",
           meta: { operator: ">" }
         }
       }
     },
     msg: {
       template: "Value #{x} must be greater than 5",
       loc: [1, 17]
     },
     with: [{
       name: "x",
       code: "x",
       loc: [1, 64],
       nodes: {
         4: { 
           code: "x", 
           parent: null, 
           nodeType: "Identifier",
           meta: {}
         }
       }
     }]
   }
   ```

5. **After Layer 5 (Script Generator)**:
   ```js
   {
     testy: {
       code: "x > 5",
       loc: [1, 6],
       nodes: {
         "1": [null, null, (ctx, res) => res[2] > res[3]],
         "2": [1, [0, 1], (ctx, res) => x],
         "3": [1, [4, 1], (ctx, res) => 5]
       }
     },
     msg: {
       template: "Value #{x} must be greater than 5",
       loc: [1, 17]
     },
     with: [{
       name: "x",
       code: "x",
       loc: [1, 64],
       nodes: {
         "4": [null, null, (ctx, res) => x]
       }
     }]
   }
   ```

   (Identifiers compile to closures over the surrounding scope; `with()` values are read through `ctx` only inside `ctx => ...` arrows.)

6. **After Layer 6 (Runtime) - at execution time**:
   - Skips the check if the calling instance is not enabled or its mode is `disabled` / `erased`
   - Evaluates the `with` expressions first to build the context, then the testy nodes lazily from the root (short-circuiting like JavaScript) using the tuple representation
   - If false, throws a `ValidationError` whose message is the interpolated `msg` template (default `fail-fast`; with a reporter or in `report-fast` mode the formatted failure is reported and `false` is returned)
   - The error carries `failedTarget`, `context` and per-node `results`, which `DefaultFormatter` / `GraphFormatter` render as evaluation steps

7. **Final Transformed Code**:
   ```js
   import { __testy_validate } from '@cmdr-dev/testy-runtime';
   
   __testy_validate({
     testy: {
       code: "x > 5",
       loc: [1, 6],
       nodes: {
         "1": [null, null, (ctx, res) => res[2] > res[3]],
         "2": [1, [0, 1], (ctx, res) => x],
         "3": [1, [4, 1], (ctx, res) => 5]
       }
     },
     msg: {
       template: "Value #{x} must be greater than 5",
       loc: [1, 17]
     },
     with: [{
       name: "x",
       code: "x",
       loc: [1, 64],
       nodes: {
         "4": [null, null, (ctx, res) => x]
       }
     }]
   });
   ```

   When `testy` is bound in the file (e.g. `import { testy } from '@cmdr-dev/testy'`), the plugin also appends `instance: testy` to the TestyScript. If the build runs in an environment where `testy` is `erased` (e.g. `TESTY_ENV=production`), the statement is removed instead and no runtime import is added.

## Layer Testing Strategy

Each layer must be tested independently to ensure correct behavior before integration:

1. **Layer 1 Tests**
   - Validate type definitions
   - Test utility functions
   - Test factory methods

2. **Layer 2 Tests**
   - Test testy call/binding detection
   - Test DSL to TestyAST conversion
   - Test DSL parsing with different configurations
   - Test error handling during parsing

3. **Layer 3 Tests**
   - Test expression node generation
   - Test parent-child relationships
   - Test global ID sequencing

4. **Layer 4 Tests** 
   - Test complete TestyTarget assembly
   - Test location tracking
   - Test error type handling

5. **Layer 5 Tests**
   - Test TestyScript generation
   - Test tuple-based node representation
   - Test evaluator function generation

6. **Layer 6 Tests**
   - Test runtime validation
   - Test context handling
   - Test error formatting (`DefaultFormatter`, `GraphFormatter`, color handling)
   - Validate error reporting

7. **Integration Tests**
   - Full end-to-end integration
   - Test Babel plugin transformation
   - Test import handling

## Layer Dependencies

Each layer depends on the outputs of previous layers, creating a clear dependency chain:

| Layer | Inputs From | Outputs To |
|-------|-------------|------------|
| Layer 1: Core Types | None | All layers |
| Layer 2: DSL Parsing | Layer 1 | Layer 3, 4 |
| Layer 3: Expression Generation | Layer 1, 2 | Layer 4 (invoked by `compileTestyAST`) |
| Layer 4: Target Builder | Layer 1, 2, 3 | Layer 5 |
| Layer 5: Script Generator | Layer 1, 4 | Layer 6 |
| Layer 6: Runtime | Layer 1, 5 | None |

## Implementation Status

The current implementation status by layer:

- **Layer 1**: Complete
- **Layer 2**: Complete
- **Layer 3**: Complete
- **Layer 4**: Complete
- **Layer 5**: Complete
- **Layer 6**: Complete for validation, formatting, short-circuit evaluation, `mode` handling (`erased`, `disabled`, `fail-fast`, `report-fast`) and automatic formatter/reporter selection; `throws()` is parsed but not yet enforced at runtime

## Future Extensions

The layered architecture enables clean extension points at each layer:

1. **Layer 1 Extensions**
   - Additional types for specialized validations
   - Enhanced error reporting interfaces
   - More utility functions

2. **Layer 2 Extensions**
   - Support for more complex DSL methods
   - Extended DSL parsing capabilities
   - Custom call-chain patterns

3. **Layer 3 Extensions**
   - Advanced expression optimizations
   - New node types
   - Enhanced evaluator functions

4. **Layer 4 Extensions**
   - More metadata in validation expressions
   - Validation expression optimizations
   - Enhanced context handling

5. **Layer 5 Extensions**
   - Further optimizations for node representation
   - More compact serialization formats
   - Advanced code generation techniques

6. **Layer 6 Extensions**
   - Async validation support
   - Enforcing `throws()` expectations
   - Performance monitoring
   - Validation recording
