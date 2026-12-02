# Testy Integration Tests

This package holds the cross-package integration tests for the Testy validation system: the Babel plugin transform (layers 2–5, `packages/babel-plugin`) together with runtime validation and formatting (layer 6, `packages/runtime`).

## Purpose

The tests in this package focus exclusively on:

1. **End-to-End Integration Testing**: Testing the complete transformation pipeline from source code to runtime validation
2. **Runtime Validation (Layer 6)**: Testing runtime validation and error formatting with real-world scenarios
3. **Cross-Component Integration**: Ensuring all components work together correctly in a full system context

## Testing Approach

- **Vitest-Based Testing**: Using Vitest for all test execution
- **Isolated Test Cases**: Each test is isolated to ensure repeatability and reliability

## Test Organization

```
packages/test-integration/
├── src/
│   ├── integration.test.ts          # Plugin transform of complete DSL chains
│   ├── end-to-end.test.ts           # Transform → execute (CJS) → runtime validation
│   ├── vm-execution.test.ts         # Executing transformed code in a VM context
│   ├── context-arrow.test.ts        # ctx => ... predicates and with() values
│   ├── ast-finder.test.ts           # Detection of testy()/assert() calls and bindings
│   ├── short-circuit.test.ts        # &&, ||, ??, ?: skip operands; formatters show "(not evaluated)"
│   ├── runtime-config.test.ts       # mode, instance reporters/formatters, build-time erasure
│   ├── regressions.test.ts          # Fixed transform/runtime bugs
│   ├── formatter/
│   │   ├── default-formatter-v2.test.ts
│   │   └── graph-formatter-v2.test.ts
│   ├── validation-testing.ts        # Helpers: transform DSL, evaluate, capture ValidationError
│   ├── eval-transformed-code.ts     # Helper: evaluate transformed module code
│   └── fixtures/                    # DSL sample inputs (ESM, CJS, TS)
```

## Relationship to Other Tests

This package sits at the top of the testing hierarchy:

- **Unit Tests**: Co-located with the implementation in each package (`core`, `babel-plugin`, `runtime`, `shared`, ...)
- **Integration Tests**: Located in this package, exercising the transform and runtime together

This separation enforces a clear boundary between unit testing of individual components and integration testing of the complete system.
