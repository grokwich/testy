# Testy: Development Plan

This document outlines the implementation plan for the Testy verification system, focusing on the transformation pipeline and runtime verification.

## Phase 1: Core Transformation Pipeline

### 1.1 Core Types Implementation
- Implement essential types needed for transformation:
  - `SourceChain` interface in `packages/core/src/types.ts`
  - `ExprNode`/`ExprNodes` types in `packages/core/src/types.ts`
  - `VerifyExpression` schema in `packages/core/src/types.ts`
  - Helper utilities (propAccess, etc.) in `packages/core/src/utils.ts`

### 1.2 Chain Parser Implementation
- Implement Babel visitor to extract verify() chains
- Create AST traversal logic in `packages/babel-plugin/src/chain-parser.ts`
- Build SourceChain generation with proper location tracking
- Add validation for chain structure

### 1.3 Expression Node Generator
- Implement expression parsing in `packages/babel-plugin/src/expr-generator.ts`
- Create parent reference system for evaluation order
- Build evaluator function generation
- Add basic optimizations (constant folding, etc.)

### 1.4 VerifyExpression Builder
- Implement assembly logic in `packages/babel-plugin/src/verify-builder.ts`
- Create validation rules for the final structure
- Build error handling for malformed chains

### 1.5 End-to-End Transformation Test
- Create test harness for transformation pipeline
- Implement sample verification cases
- Validate complete transformation flow

## Phase 2: Runtime Implementation

### 2.1 Runtime Verification Function
- Implement `_testy_verify` function in `packages/core/src/verify.ts`
- Create context building from with expressions
- Implement expression evaluation with parent references
- Add error handling and message formatting

### 2.2 Factory Function Implementation
- Implement `createVerify` in `packages/core/src/index.ts`
- Create verification chain methods
- Add configuration options
- Implement auto-creation feature

### 2.3 Runtime Testing
- Create test framework for runtime verification
- Implement context mocking
- Add error verification utilities
- Test various verification scenarios

## Phase 3: Babel Plugin Integration

### 3.1 Plugin Implementation
- Update plugin entry point in `packages/babel-plugin/src/index.ts`
- Integrate transformation pipeline components
- Implement code generation for `_testy_verify` calls
- Add configuration options

### 3.2 Plugin Testing
- Create test cases in `packages/babel-plugin-test`
- Test different verification patterns
- Validate error handling
- Test edge cases

### 3.3 End-to-End Testing
- Test complete pipeline from source to runtime
- Verify error reporting
- Test optimization effectiveness

## Deliverables

### Core Package
- `types.ts`: Core type definitions
- `verify.ts`: Runtime verification
- `index.ts`: Factory function and public API
- `utils.ts`: Helper utilities

### Babel Plugin Package
- `chain-parser.ts`: Chain extraction
- `expr-generator.ts`: Expression node generation
- `verify-builder.ts`: VerifyExpression assembly
- `index.ts`: Plugin integration

### Test Package
- Chain parser tests
- Expression node generator tests
- VerifyExpression builder tests
- Runtime tests
- End-to-end tests

## Implementation Notes

### Naming Conventions
- Use `SourceChain` for parsed chain data
- Use `ExprNode` for expression nodes
- Use `VerifyExpression` for the final structure

### Directory Structure
Follow the project layout documented in `testy-project-layout.md`.

### Test Coverage
Aim for 100% coverage of transformation and runtime components.

### Performance Considerations
- Node reuse optimization
- Constant folding
- Efficient parent traversal
- Result caching
