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
    D --> E[Layer 4:  Builder]
    E --> F[Layer 5: Runtime Validation]
    F --> G[Layer 6: Integration]
    G --> H[Final Result\n__testy_validate({...})]
```

### Layer 1: Core Types and Utilities

**Purpose**: Define the fundamental types and utilities used throughout the system.

**Key Components**:
- Type definitions (`TestyAST`, `ExprNode`, `TestyTarget`)
- Utility functions
- Factory methods

**Packages**:
- `@cmdr-dev/testy-core`
- `@cmdr-dev/testy-shared`

**Documentation**:
- [Core Schema Definitions](./testy-target-schema.md)
- [Schema Examples](./testy-testy-expr-schema-examples.md)

**Test Coverage**:
- `L1-types.test.ts`: Type validations
- `L1-utils.test.ts`: Utility functions

### Layer 2: DSL Parsing

**Purpose**: Transform Babel AST of testy DSL into `TestyAST` structures.

**Input**: Babel AST of testy DSL (`testy(x > 5).msg("Error")`)  
**Output**: `TestyAST` object with expression details

**Key Components**:
- TestyDSL parser (`babelToTestyAST`)
- Babel AST traversal utilities
- DSL cursor for navigation

**Packages**:
- `@cmdr-dev/testy-babel-plugin` (`layer2/` directory)

**Documentation**:
- [DSL Parsing Process](./testy-testy-dsl-parser.md)

**Test Coverage**:
- `layer2/dsl-parser.test.ts`: DSL parsing

### Layer 3: Expression Generation

**Purpose**: 
Build expression nodes from TestyAST testy()/with() source expressions.
A set of Expression Nodes are built for the testy() expression and each of the with() expressions.

**Input**: `TestyAST` object  
**Output**: Expression nodes with parent references.

**Key Components**:
- Expression generator (`buildExpressionNodes`)
- Parent-child relationship establishment
- Evaluator function generation

**Packages**:
- `@cmdr-dev/testy-babel-plugin` (`layer3/` directory)

**Documentation**:
- [Expression Node Generation](./testy-expression-node-generator.md)

**Test Coverage**:
- `layer3/expr-generator.test.ts`: Expression generation

### Layer 4: Testy Target Builder

**Purpose**: Assemble the complete validation expression structure.

**Input**: `TestyAST` and expression nodes  
**Output**: Complete `TestyTarget` with nodes, context, and metadata

**Key Components**:
- Target builder (`buildTestyTarget`)
- Target validator for structure validation
- Error handling utilities
- Source location tracking

**Packages**:
- `@cmdr-dev/testy-babel-plugin` (`layer4/` directory)

**Documentation**:
- [Validation Expression Building](./testy-testy-expression-builder.md)

**Test Coverage**:
- `layer4/target-builder.test.ts`: Validation expression building

### Layer 5: Runtime Validation

**Purpose**: Evaluate validation expressions at runtime.

**Input**: `TestyTarget` object  
**Output**: Boolean result or thrown error

**Key Components**:
- Runtime validation (`__testy_validate`)
- Context management
- Error message formatting
- Error handling

**Packages**:
- `@cmdr-dev/testy-core` (`validation.ts`)

**Documentation**:
- [Runtime Validation](./testy-target-validation.md)

**Test Coverage**:
- `L5-runtime.test.ts`: Runtime validation

### Layer 6: Integration

**Purpose**: Full end-to-end integration of the transformation pipeline.

**Input**: Source code with testy DSL  
**Output**: Transformed code with validation calls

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

Here's an example of how a validation expression transforms through the layers:

1. **Original Code**:
   ```js
   testy(x > 5).msg("Value #{x} must be greater than 5").with("x", x);
   ```

2. **After Layer 2 (DSL Parsing)**:
   ```js
   {
     validation: { expression: "x > 5", loc: [1, 10] },
     msg: { template: "Value #{x} must be greater than 5", loc: [1, 20] },
     with: [{ name: "x", expression: "x", loc: [1, 30] }]
   }
   ```

3. **After Layer 3 (Expression Generation)**:
   ```js
   {
     // TestyAST from Layer 2
     // Added expression nodes with parent-child relationships
     nodes: {
       1: { code: "x > 5", parent: null, ... },
       2: { code: "x", parent: 1, ... },
       3: { code: "5", parent: 1, ... }
     }
   }
   ```

4. **After Layer 4 ( Builder)**:
   ```js
   {
     validation: {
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
   import { __testy_validate } from '@cmdr-dev/testy-core';
   
   __testy_validate({
     validation: { code: "x > 5", loc: [1, 10], nodes: {...} },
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
   -  factory methods

2. **Layer 2 Tests**
   - Test DSL to TestyAST conversion
   - Testy DSL parsing with different configurations
   - Test error handling during parsing

3. **Layer 3 Tests**
   - Testy expression node generation
   - Test parent-child relationships
   - Validate evaluator function creation

4. **Layer 4 Tests** 
   - Test complete TestyTarget assembly
   -  location tracking
   - Test error type handling

5. **Layer 5 Tests**
   - Test runtime validation
   -  context handling
   - Test error formatting
   - Validate error reporting

6. **Layer 6 Tests**
   - Full end-to-end integration
   - Test Babel plugin transformation
   -  import handling

## Layer Dependencies

Each layer depends on the outputs of previous layers, creating a clear dependency chain:

| Layer | Inputs From | Outputs To |
|-------|-------------|------------|
| Layer 1: Core Types | None | All layers |
| Layer 2: DSL Parsing | Layer 1 | Layer 3, 4 |
| Layer 3: Expression Generation | Layer 1, 2 | Layer 4 |
| Layer 4:  Builder | Layer 1, 2, 3 | Layer 5, 6 |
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
   - Async validation support
   - Custom formatters
   - Performance monitoring
   - Validation recording

6. **Layer 6 Extensions**
   - Framework-specific integrations
   - Custom transformations
   - Development tools
