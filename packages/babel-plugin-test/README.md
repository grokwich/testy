# Testy Babel Plugin Integration Tests

This package is dedicated to Level 5 integration testing for the Testy validation system.

## Purpose

The tests in this package focus exclusively on:

1. **End-to-End Integration Testing**: Testing the complete transformation pipeline from source code to runtime validation
2. **Runtime Validation (Layer 5)**: Testing the runtime validation behavior with real-world scenarios
3. **Cross-Component Integration**: Ensuring all components work together correctly in a full system context

## Testing Approach

- **Vitest-Based Testing**: Using Vitest for all test execution
- **Console Logging**: Tests utilize the vi.spyOn functionality to verify logging behavior
- **Isolated Test Cases**: Each test is isolated to ensure repeatability and reliability

## Test Organization

```
packages/babel-plugin-test/
├── src/
│   ├── integration.test.ts    # Integration tests for the complete pipeline
│   ├── runtime.test.ts        # Layer 5: Runtime validation tests
│   └── fixtures/              # Test fixtures
```

## Relationship to Other Tests

This package sits at the top of the testing hierarchy:

- **Unit Tests (L1-L4)**: Co-located with implementation in babel-plugin package
- **Integration & Runtime Tests (L5+)**: Located exclusively in this package

This separation enforces a clear boundary between unit testing of individual components and integration testing of the complete system.
