# Testy Babel Plugin Integration Tests

This package contains integration and runtime (Layer 5+) tests for the Testy validation system.

## Purpose

The tests in this package focus on:

1. **Integration Testing**: Testing the complete transformation pipeline from source code to runtime validation
2. **Runtime Testing (Layer 5)**: Testing the runtime validation behavior with real-world scenarios
3. **End-to-End Testing**: Ensuring all components work together correctly

## Test Organization

```
packages/babel-plugin-test/
├── src/
│   ├── integration.test.ts    # Integration tests for the complete pipeline
│   ├── runtime.test.ts        # Layer 5: Runtime validation tests
│   └── fixtures/              # Test fixtures
```

## Relationship to Other Tests

This package complements the unit tests in the babel-plugin package:

- **Unit Tests (L1-L4)**: Co-located with implementation in babel-plugin package
- **Integration & Runtime Tests (L5+)**: Located in this package

This separation allows for focused testing of individual components while also ensuring they work together correctly.
