# Testy: Development Plan

This document outlines the implementation plan for the Testy verification system, focusing on the transformation pipeline and runtime verification.

## Phase 1: Core Transformation Pipeline

### 1.1 Core Types Implementation
- Implement essential types needed for transformation:
  - `VerifyAST` interface in `packages/core/src/types.ts`
  - `ExprNode`/`ExprNodes` types in `packages/core/src/types.ts`
  - `VerifyTarget` schema in `packages/core/src/types.ts`
  - Helper utilities (propAccess, etc.) in `packages/core/src/utils.ts`

### 1.2 VerifyDSL Parser Implementation
- Implement Babel-AST processor to extract the verify-DSL call-chain
- Create DSL traversal logic in `packages/babel-plugin/src/dsl-parser.ts`
- Build VerifyAST generation with proper location tracking
- Add validation for DSL structure
- Implement as documented in `testy-verify-dsl-parser.md`

### 1.3 Expression Node Generator
- Implement expression parsing in `packages/babel-plugin/src/expr-generator.ts`
- Create parent reference system for evaluation order
- Build evaluator function generation
- Add basic optimizations (constant folding, etc.)
- Implement as documented in `testy-expression-node-generator.md`

### 1.4 VerifyTarget Builder
- Implement assembly logic in `packages/babel-plugin/src/target-builder.ts`
- Create validation rules for the final structure
- Build error handling for malformed chains
- Implement as documented in `testy-verify-expression-builder.md`

### 1.5 End-to-End Transformation Test
- Create test harness for transformation pipeline
- Implement sample verification cases
- Validate complete transformation flow
- Test against examples in `testy-verify-expr-schema-examples.md`

## Phase 2: Runtime Implementation

### 2.1 Runtime Verification Function
- Implement `_testy_verify` function in `packages/core/src/verify.ts`
- Create context building from with expressions
- Implement expression evaluation with parent references
- Add error handling and message formatting
- Implement as documented in `testy-target-verification.md`

### 2.2 Factory Function Implementation
- Implement `createVerify` in `packages/core/src/index.ts`
- Create verification DSL methods (verify, msg, with, throws)
- Add configuration options (name, enabled, formatter, reporter)
- Implement auto-creation feature
- Implement as documented in `testy-client-api.md`

### 2.3 Runtime Testing
- Create test framework for runtime verification
- Implement context mocking
- Add error verification utilities
- Test various verification scenarios
- Follow testing approach in `testy-testing-strategy.md`

## Phase 3: Babel Plugin Integration

### 3.1 Plugin Implementation
- Update plugin entry point in `packages/babel-plugin/src/index.ts`
- Integrate transformation pipeline components:
  - parseVerifyDSL
  - buildExpressionNodes
  - buildVerifyTarget
- Implement code generation for `_testy_verify` calls
- Implement as documented in `testy-transformation-architecture.md`

### 3.2 Plugin Testing
- Create test cases in `packages/babel-plugin-test`
- Test different verification patterns:
  - Basic verifications
  - Message templates
  - With expressions
  - Throws conditions
- Validate error handling
- Test edge cases

### 3.3 End-to-End Testing
- Test complete pipeline from source to runtime
- Verify error reporting
- Test optimization effectiveness
- Validate against examples in docs

## Deliverables

### Core Package
- `types.ts`: Core type definitions (VerifyAST, ExprNode, VerifyTarget)
- `verify.ts`: Runtime verification (_testy_verify implementation)
- `index.ts`: Factory function and public API (createVerify, VerifyDSL)
- `utils.ts`: Helper utilities (propAccess, formatMessage)

### Babel Plugin Package
- `dsl-parser.ts`: DSL extraction (parseVerifyDSL)
- `expr-generator.ts`: Expression node generation (buildExpressionNodes)
- `target-builder.ts`: VerifyTarget assembly (buildVerifyTarget)
- `index.ts`: Plugin integration (visitor pattern implementation)

### Test Package
- DSL parser tests (VerifyDSL to VerifyAST)
- Expression node generator tests (strings to ExprNodes)
- VerifyTarget builder tests (assembly and validation)
- Runtime tests (evaluation and error handling)
- End-to-end tests (source to runtime verification)

## Implementation Notes

### Naming Conventions
- Use `VerifyAST` for parsed DSL
- Use `ExprNode`/`ExprNodes` for expression nodes
- Use `VerifyTarget` for the final structure

### Directory Structure
Follow the project layout documented in `testy-project-layout.md`:
- Core types and runtime in `packages/core/src/`
- Babel plugin in `packages/babel-plugin/src/`
- Tests in `packages/babel-plugin-test/src/`

### Test Coverage
Aim for 100% coverage of transformation and runtime components.

### Performance Considerations
- Node reuse optimization
- Constant folding
- Efficient parent traversal
- Result caching
