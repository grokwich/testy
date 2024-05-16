# Testy: Layered Architecture

## Overview

Testy implements a verification DSL system using a layered transformation approach. The system transforms code like `verify(x > 5).msg("Error message")` into optimized runtime verification functions that maintain detailed error reporting and contextual information.

This document outlines the layered architecture, the responsibilities of each layer, and how they interact to provide the complete verification system.

## Transformation Layers

Testy's architecture is divided into distinct layers, each with specific responsibilities in the transformation pipeline:

```mermaid
flowchart TD
    A[Source Code\nverify(x > 5).msg("Error")] --> B[Layer 1: Core Types]
    B --> C[Layer 2: DSL Parsing]
    C --> D[Layer 3: Expression Generation]
    D --> E[Layer 4: Verify Builder]
    E --> F[Layer 5: Runtime Verification]
    F --> G[Layer 6: Integration]
    G --> H[Final Result\n_testy_verify({...})]
```

### Layer 1: Core Types and Utilities

**Purpose**: Define the fundamental types and utilities used throughout the system.

**Key Components**:
- Type definitions (`VerifyAST`, `ExprNode`, `VerifyTarget`)
- Utility functions
- Factory methods

**Packages**:
- `@cmdr-dev/testy-core`
- `@cmdr-dev/testy-shared`

**Documentation**:
- [Core Schema Definitions](./testy-target-schema.md)
- [Schema Examples](./testy-verify-expr-schema-examples.md)

**Test Coverage**:
- `L1-types.test.ts`: Type validations
- `L1-utils.test.ts`: Utility functions

### Layer 2: DSL Parsing

**Purpose**: Transform Babel AST of verification DSL into `VerifyAST` structures.

**Input**: Babel AST of verify DSL (`verify(x > 5).msg("Error")`)  
**Output**: `VerifyAST` object with expression details

**Key Components**:
- VerifyDLS parser (`parseVerifyDSL`)
- Babel AST traversal utilities

**Packages**:
- `@cmdr-dev/testy-babel-plugin` (`dsl-parser.ts`)

**Documentation**:
- [DSL Parsing Process](./testy-verify-dsl-parser.md)

**Test Coverage**:
- `L2-dsl-parser.test.ts`: DSL parsing

### Layer 3: Expression Generation

**Purpose**: 
Build expression nodes from VerifyAST verify()/with() source expressions.
A set of Expression Nodes are built for the verify() expression and each of the with() expressions.

**Input**: `VerifyAST` object  
**Output**: Expression nodes with parent references.

**Key Components**:
- Expression generator (`buildExpressionNodes`)
- Parent-child relationship establishment
- Evaluator function generation

**Packages**:
- `@cmdr-dev/testy-babel-plugin` (`expr-generator.ts`)

**Documentation**:
- [Expression Node Generation](./testy-expression-node-generator.md)

**Test Coverage**:
- `L3-expr-gen.test.ts`: Expression generation

### Layer 4: Verify Target Builder

**Purpose**: Assemble the complete verification expression structure.

**Input**: `VerifyAST` and expression nodes  
**Output**: Complete `VerifyTarget` with nodes, context, and metadata

**Key Components**:
- Verify builder (`buildVerifyTarget`)
- Source location tracking
- Error type handling

**Packages**:
- `@cmdr-dev/testy-babel-plugin` (`target-builder.ts`)

**Documentation**:
- [Verification Expression Building](./testy-verify-expression-builder.md)

**Test Coverage**:
- `L4-verify-build.test.ts`: Verification expression building

### Layer 5: Runtime Verification

**Purpose**: Evaluate verification expressions at runtime.

**Input**: `VerifyTarget` object  
**Output**: Boolean result or thrown error

**Key Components**:
- Runtime verification (`_testy_verify`)
- Context management
- Error message formatting
- Error handling

**Packages**:
- `@cmdr-dev/testy-core` (`verify.ts`)

**Documentation**:
- [Runtime Verification](./testy-target-verification.md)

**Test Coverage**:
- `L5-runtime.test.ts`: Runtime verification

### Layer 6: Integration

**Purpose**: Full end-to-end integration of the transformation pipeline.

**Input**: Source code with verification DSL  
**Output**: Transformed code with verification calls

**Key Components**:
- Babel plugin
- AST transformation
- Import management

**Packages**:
- `@cmdr-dev/testy-babel-plugin` (`index.ts`)
- `@cmdr-dev/testy` (main package)

**Documentation**:
- [Transformation Architecture](./testy-transformation-architecture.md)

**Test Coverage**:
- `L6-integration.test.ts`: End-to-end tests

## Transformation Flow Example

Here's an example of how a verification expression transforms through the layers:

1. **Original Code**:
   ```js
   verify(x > 5).msg("Value #{x} must be greater than 5").with("x", x);
   ```

2. **After Layer 2 (DSL Parsing)**:
   ```js
   {
     verify: { expression: "x > 5", loc: [1, 10] },
     msg: { template: "Value #{x} must be greater than 5", loc: [1, 20] },
     with: [{ name: "x", expression: "x", loc: [1, 30] }]
   }
   ```

3. **After Layer 3 (Expression Generation)**:
   ```js
   {
     // VerifyAST from Layer 2
     // Added expression nodes with parent-child relationships
     nodes: {
       1: { code: "x > 5", parent: null, ... },
       2: { code: "x", parent: 1, ... },
       3: { code: "5", parent: 1, ... }
     }
   }
   ```

4. **After Layer 4 (Verify Builder)**:
   ```js
   {
     verify: {
       code: "x > 5",
       loc: [1, 10],
       nodes: { ... }
     },
     msg: {
       template: "Value #{x} must be greater than 5",
       loc: [1, 20]
     },
     with: [{
       name: "x",
       code: "x",
       loc: [1, 30],
       nodes: { ... }
     }]
   }
   ```

5. **After Layer 5 (Runtime) - at execution time**:
   - Evaluates `x > 5` with given context
   - If false, formats error message with interpolated values
   - Includes detailed context and evaluation steps in error

6. **After Layer 6 (Integration) - transformed code**:
   ```js
   import { _testy_verify } from '@cmdr-dev/testy-core';
   
   _testy_verify({
     verify: { code: "x > 5", loc: [1, 10], nodes: {...} },
     msg: { template: "Value #{x} must be greater than 5", loc: [1, 20] },
     with: [{ name: "x", code: "x", loc: [1, 30], nodes: {...} }]
   });
   ```

## Package Dependencies

The package dependencies are structured to support this layered architecture:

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

## Layer Testing Strategy

Each layer must be tested independently to ensure correct behavior before integration:

1. **Layer 1 Tests**
   - Validate type definitions
   - Test utility functions
   - Verify factory methods

2. **Layer 2 Tests**
   - Test DSL to VerifyAST conversion
   - Verify DSL parsing with different configurations
   - Test error handling during parsing

3. **Layer 3 Tests**
   - Verify expression node generation
   - Test parent-child relationships
   - Validate evaluator function creation

4. **Layer 4 Tests** 
   - Test complete VerifyTarget assembly
   - Verify location tracking
   - Test error type handling

5. **Layer 5 Tests**
   - Test runtime verification
   - Verify context handling
   - Test error formatting
   - Validate error reporting

6. **Layer 6 Tests**
   - Full end-to-end integration
   - Test Babel plugin transformation
   - Verify import handling

## Layer Dependencies

Each layer depends on the outputs of previous layers, creating a clear dependency chain:

| Layer | Inputs From | Outputs To |
|-------|-------------|------------|
| Layer 1: Core Types | None | All layers |
| Layer 2: DSL Parsing | Layer 1 | Layer 3, 4 |
| Layer 3: Expression Generation | Layer 1, 2 | Layer 4 |
| Layer 4: Verify Builder | Layer 1, 2, 3 | Layer 5, 6 |
| Layer 5: Runtime | Layer 1, 4 | None |
| Layer 6: Integration | Layer 1, 2, 3, 4, 5 | Final output |

## Implementation Status

The current implementation status by layer:

- **Layer 1**: Complete
- **Layer 2**: Complete
- **Layer 3**: Complete
- **Layer 4**: Complete
- **Layer 5**: Complete
- **Layer 6**: Complete

## Future Extensions

The layered architecture enables clean extension points at each layer:

1. **Layer 1 Extensions**
   - Additional types for specialized verifications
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
   - More metadata in verification expressions
   - Verification expression optimizations
   - Enhanced context handling

5. **Layer 5 Extensions**
   - Async verification support
   - Custom formatters
   - Performance monitoring
   - Verification recording

6. **Layer 6 Extensions**
   - Framework-specific integrations
   - Custom transformations
   - Development tools
