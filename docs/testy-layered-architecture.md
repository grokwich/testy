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
- Utility functions
- Factory methods

**Packages**:
- `@cmdr-dev/testy-core`

**Documentation**:
- [Core Schema Definitions](./testy-target-schema.md)
- [Schema Examples](./testy-target-schema-examples.md)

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
- [DSL Parsing Process](./testy-dsl-parser.md)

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

### Layer 4: Target Builder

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
- [Validation Expression Building](./testy-target-builder.md)

**Test Coverage**:
- `layer4/target-builder.test.ts`: Validation expression building

### Layer 5: Script Generator

**Purpose**: Transform the complete TestyTarget into an optimized TestyScript format for runtime efficiency.

**Input**: `TestyTarget` object  
**Output**: Optimized `TestyScript` with tuple-based node representation

**Key Components**:
- Script generator (`targetToScriptAST`)
- Tuple-based node representation
- Optimized evaluator functions
- Compact location representation

**Packages**:
- `@cmdr-dev/testy-babel-plugin` (`layer5/` directory)

**Documentation**:
- [Target Schema](./testy-target-schema.md)
- [Transformation Model](./testy-domain-transformation-model.md)

**Test Coverage**:
- `babel-plugin-test/src/L5-script-generator.test.ts`: Script generation

### Layer 6: Runtime Validation

**Purpose**: Evaluate validation expressions at runtime.

**Input**: `TestyScript` object  
**Output**: Boolean result or thrown error

**Key Components**:
- Runtime validation (`__testy_validate`)
- Bottom-up evaluation process
- Context management
- Error message formatting
- Error handling

**Packages**:
- `@cmdr-dev/testy-runtime` (`layer6/` directory)

**Documentation**:
- [Runtime Validation](./testy-target-validation.md)

**Test Coverage**:
- `babel-plugin-test/src/L6-runtime.test.ts`: Runtime validation

## Package Structure

The Testy system is organized into several packages, each responsible for specific layers of the architecture:

```mermaid
graph TD
    Testy[@cmdr-dev/testy] --> A
    Testy --> B
    Testy --> C
    Testy --> E
    A[babel-plugin] --> B[core]
    A --> D[shared]
    C[runtime] --> B
    C --> D
    E[babel-plugin-test] --> A
    E --> C
    E --> F[test-utils]
    F --> B
```

### Package Responsibilities

1. **@cmdr-dev/testy-core**:
   - Contains Layer 1 (Core Types)
   - Provides fundamental types and utilities used by all other packages
   - No dependencies on other Testy packages

2. **@cmdr-dev/testy-babel-plugin**:
   - Contains Layers 2-5 (DSL Parsing through Script Generation)
   - Responsible for build-time transformations
   - Depends on testy-core for types

3. **@cmdr-dev/testy-runtime**:
   - Contains Layer 6 (Runtime Validation)
   - Provides runtime validation functionality
   - Depends on testy-core for types

4. **@cmdr-dev/testy-babel-plugin-test**:
   - Contains tests for all layers
   - Integration tests for the full pipeline
   - Depends on all other packages

5. **@cmdr-dev/testy-shared**:
   - Shared utilities used by multiple packages
   - Logging, error handling, etc.

6. **@cmdr-dev/testy**:
   - Main package that re-exports functionality from other packages
   - Entry point for users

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
       1: { 
         code: "x", 
         parent: 2, 
         nodeType: "Identifier",
         meta: {},
         eval: (ctx, res) => ctx.x !== undefined ? ctx.x : x 
       },
       2: { 
         code: "5", 
         parent: 3, 
         nodeType: "NumericLiteral",
         meta: {},
         eval: (ctx, res) => 5 
       },
       3: { 
         code: "x > 5", 
         parent: null, 
         nodeType: "BinaryExpression",
         meta: { operator: ">" },
         eval: (ctx, res) => res[1] > res[2] 
       }
     }
   }
   ```

4. **After Layer 4 (Target Builder)**:
   ```js
   {
     validation: {
       code: "x > 5",
       loc: [1, 10],
       nodes: {
         1: { 
           code: "x", 
           parent: 3, 
           nodeType: "Identifier",
           meta: {},
           eval: (ctx, res) => ctx.x !== undefined ? ctx.x : x 
         },
         2: { 
           code: "5", 
           parent: 3, 
           nodeType: "NumericLiteral",
           meta: {},
           eval: (ctx, res) => 5 
         },
         3: { 
           code: "x > 5", 
           parent: null, 
           nodeType: "BinaryExpression",
           meta: { operator: ">" },
           eval: (ctx, res) => res[1] > res[2] 
         }
       }
     },
     msg: {
       template: "Value #{x} must be greater than 5",
       loc: [1, 20]
     },
     with: [{
       name: "x",
       code: "x",
       loc: [1, 30],
       nodes: {
         1: { 
           code: "x", 
           parent: null, 
           nodeType: "Identifier",
           meta: {},
           eval: (ctx, res) => ctx.x !== undefined ? ctx.x : x 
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
       loc: [1, 10],
       nodes: {
         "1": [3, [0, 1], (ctx, res) => ctx.x !== undefined ? ctx.x : x],
         "2": [3, [4, 1], (ctx, res) => 5],
         "3": [null, null, (ctx, res) => res[1] > res[2]]
       }
     },
     msg: {
       template: "Value #{x} must be greater than 5",
       loc: [1, 20]
     },
     with: [{
       name: "x",
       code: "x",
       loc: [1, 30],
       nodes: {
         "1": [null, [0, 1], (ctx, res) => ctx.x !== undefined ? ctx.x : x]
       }
     }]
   }
   ```

6. **After Layer 6 (Runtime) - at execution time**:
   - Evaluates nodes in bottom-up order using the tuple representation
   - If false, formats error message with interpolated values
   - Includes detailed context and evaluation steps in error

7. **Final Transformed Code**:
   ```js
   import { __testy_validate } from '@cmdr-dev/testy-runtime';
   
   __testy_validate({
     testy: {
       code: "x > 5",
       loc: [1, 10],
       nodes: {
         "1": [3, [0, 1], (ctx, res) => ctx.x !== undefined ? ctx.x : x],
         "2": [3, [4, 1], (ctx, res) => 5],
         "3": [null, null, (ctx, res) => res[1] > res[2]]
       }
     },
     msg: {
       template: "Value #{x} must be greater than 5",
       loc: [1, 20]
     },
     with: [{
       name: "x",
       code: "x",
       loc: [1, 30],
       nodes: {
         "1": [null, [0, 1], (ctx, res) => ctx.x !== undefined ? ctx.x : x]
       }
     }]
   });
   ```

## Layer Testing Strategy

Each layer must be tested independently to ensure correct behavior before integration:

1. **Layer 1 Tests**
   - Validate type definitions
   - Test utility functions
   - Test factory methods

2. **Layer 2 Tests**
   - Test DSL to TestyAST conversion
   - Test DSL parsing with different configurations
   - Test error handling during parsing

3. **Layer 3 Tests**
   - Test expression node generation
   - Test parent-child relationships
   - Validate evaluator function creation

4. **Layer 4 Tests** 
   - Test complete TestyTarget assembly
   - Test location tracking
   - Test error type handling

5. **Layer 5 Tests**
   - Test TestyScript generation
   - Test tuple-based node representation
   - Test optimized evaluator functions

6. **Layer 6 Tests**
   - Test runtime validation
   - Test context handling
   - Test error formatting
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
| Layer 3: Expression Generation | Layer 1, 2 | Layer 4 |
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
   - Further optimizations for node representation
   - More compact serialization formats
   - Advanced code generation techniques

6. **Layer 6 Extensions**
   - Async validation support
   - Custom formatters
   - Performance monitoring
   - Validation recording
