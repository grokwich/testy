# Testy: Testing Strategy

This document outlines the testing approach for the verification system, organized by architectural layer.

## Test Organization

Tests are organized to match the system's layered architecture:

```
packages/babel-plugin-test/
├── src/
│   ├── chain-building/       # Chain building layer tests
│   ├── expression-building/  # Expression building layer tests
│   ├── transformation/       # Chain transformation layer tests
│   └── runtime/             # Runtime verification tests
```

## 1. Chain Building Layer Tests

### Method Order Validation
```typescript
describe('Chain Building', () => {
  it('enforces correct method order', () => {
    const builder = new VerifyChainBuilder('x > 5', location);
    
    // Valid order
    expect(() => {
      builder
        .msg('Value must be greater than 5')
        .with('value', getValue())
        .throws(ValidationError);
    }).not.toThrow();
    
    // Invalid order
    expect(() => {
      builder
        .with('value', getValue())
        .msg('Value must be greater than 5');
    }).toThrow('msg() must come before with()');
  });
});
```

### Expression Validation
```typescript
describe('Expression Validation', () => {
  it('validates main expression', () => {
    // Valid expressions
    expect(() => new VerifyChainBuilder('x > 5', location)).not.toThrow();
    expect(() => new VerifyChainBuilder('user.age >= minAge', location)).not.toThrow();
    
    // Invalid expressions
    expect(() => new VerifyChainBuilder('', location))
      .toThrow('Expression cannot be empty');
    expect(() => new VerifyChainBuilder('x >', location))
      .toThrow('Invalid expression syntax');
  });
  
  it('validates with expressions', () => {
    const builder = new VerifyChainBuilder('x > 5', location);
    
    // Valid with expression
    expect(() => builder.with('value', 'user.profile.age')).not.toThrow();
    
    // Invalid with expression
    expect(() => builder.with('value', ''))
      .toThrow('With expression cannot be empty');
  });
});
```

## 2. Expression Building Layer Tests

### AST Node Building
```typescript
describe('AST Node Building', () => {
  it('builds nodes for binary expressions', () => {
    const nodes = expressionBuilder.buildNodes('x > 5');
    
    expect(nodes).toEqual({
      n1: { code: 'x', dependencies: [] },
      n2: { code: '5', dependencies: [] },
      n3: { code: 'x > 5', dependencies: ['n1', 'n2'] }
    });
  });
  
  it('builds nodes for member expressions', () => {
    const nodes = expressionBuilder.buildNodes('user.profile.age');
    
    expect(nodes).toEqual({
      n1: { code: 'user', dependencies: [] },
      n2: { code: 'user.profile', dependencies: ['n1'] },
      n3: { code: 'user.profile.age', dependencies: ['n2'] }
    });
  });
});
```

### Evaluator Generation
```typescript
describe('Evaluator Generation', () => {
  it('generates evaluator for binary expressions', () => {
    const evaluator = expressionBuilder.buildEvaluator('x > 5');
    
    // Test with context
    expect(evaluator({ x: 10 })).toBe(true);
    expect(evaluator({ x: 3 })).toBe(false);
    
    // Test with scope
    const x = 7;
    expect(evaluator({})).toBe(true);
  });
  
  it('generates evaluator for member expressions', () => {
    const evaluator = expressionBuilder.buildEvaluator('user.profile.age');
    
    expect(evaluator({
      user: { profile: { age: 25 } }
    })).toBe(25);
    
    expect(evaluator({
      user: null
    })).toBeUndefined();
  });
});
```

## 3. Chain Transformation Layer Tests

### Chain Data Validation
```typescript
describe('Chain Data Validation', () => {
  it('validates chain data structure', () => {
    const validData = {
      expression: {
        code: 'x > 5',
        location: { line: 1, column: 1 }
      },
      withValues: []
    };
    
    expect(() => chainTransformer.transformChain(validData)).not.toThrow();
    
    const invalidData = {
      expression: { code: 'x > 5' } // Missing location
    };
    
    expect(() => chainTransformer.transformChain(invalidData))
      .toThrow('Invalid chain data structure');
  });
});
```

### VerifyInput Generation
```typescript
describe('VerifyInput Generation', () => {
  it('generates complete VerifyInput structure', () => {
    const chainData = {
      expression: {
        code: 'user.age >= minAge',
        location: { line: 1, column: 1 }
      },
      message: {
        template: 'User age must be at least #{minAge}',
        location: { line: 2, column: 1 }
      },
      withValues: [
        {
          name: 'age',
          code: 'user.profile.age',
          location: { line: 3, column: 1 }
        }
      ]
    };
    
    const { verifyInput } = chainTransformer.transformChain(chainData);
    
    expect(verifyInput).toMatchObject({
      chain: chainData,
      evaluators: {
        main: expect.any(Function),
        withExpressions: [
          {
            name: 'age',
            evaluate: expect.any(Function)
          }
        ]
      },
      ast: {
        code: 'user.age >= minAge',
        nodes: expect.any(Object),
        rootNode: expect.any(String),
        evalOrder: expect.any(Array)
      }
    });
  });
});
```

## 4. Runtime Layer Tests

### Context Building
```typescript
describe('Context Building', () => {
  it('builds context from with expressions', async () => {
    const input = {
      chain: { /* ... */ },
      evaluators: {
        withExpressions: [
          {
            name: 'age',
            evaluate: ctx => ctx.user?.profile?.age
          },
          {
            name: 'minAge',
            evaluate: ctx => ctx.config?.minAge
          }
        ]
      }
    };
    
    const context = {
      user: { profile: { age: 25 } },
      config: { minAge: 18 }
    };
    
    const result = await _testy_verify(input, context);
    expect(result).toBe(true);
  });
});
```

### Error Handling
```typescript
describe('Error Handling', () => {
  it('formats error messages with context', () => {
    const input = {
      chain: {
        expression: {
          code: 'user.age >= minAge',
          location: { line: 1, column: 1 }
        },
        message: {
          template: 'User age #{age} must be at least #{minAge}',
          location: { line: 2, column: 1 }
        }
      },
      evaluators: { /* ... */ }
    };
    
    const context = {
      age: 16,
      minAge: 18
    };
    
    expect(() => _testy_verify(input, context))
      .toThrow('User age 16 must be at least 18');
  });
});
```

## Integration Tests

Integration tests verify the complete transformation pipeline:

```typescript
describe('End-to-End Transformation', () => {
  it('transforms and executes verification chain', () => {
    const code = `
      verify(user.age >= minAge)
        .msg('User age #{age} must be at least #{required}')
        .with('age', user.profile.age)
        .with('required', config.minAge);
    `;
    
    const transformed = transformChainCode(code);
    
    expect(transformed).toMatchSnapshot();
    
    const context = {
      user: { profile: { age: 25 } },
      config: { minAge: 18 }
    };
    
    expect(() => eval(transformed)).not.toThrow();
  });
});
```

## Performance Tests

Performance tests measure transformation and runtime overhead:

```typescript
describe('Performance', () => {
  it('measures transformation time', () => {
    const start = performance.now();
    
    for (let i = 0; i < 1000; i++) {
      transformChainCode(`verify(x > ${i})`);
    }
    
    const duration = performance.now() - start;
    expect(duration).toBeLessThan(1000); // Less than 1ms per transformation
  });
  
  it('measures runtime overhead', () => {
    const input = getTestInput();
    const start = performance.now();
    
    for (let i = 0; i < 10000; i++) {
      _testy_verify(input, { x: i });
    }
    
    const duration = performance.now() - start;
    expect(duration).toBeLessThan(100); // Less than 0.01ms per verification
  });
});
```

## Test Utilities

Common test utilities are provided in the test-utils package:

```typescript
// AST testing utilities
export function expectNodes(nodes: Record<string, ExpressionNode>, expected: any) {
  expect(nodes).toMatchObject(expected);
}

// Chain testing utilities
export function buildTestChain(expression: string) {
  return new VerifyChainBuilder(expression, { line: 1, column: 1 });
}

// Transformation testing utilities
export function expectTransformed(code: string, expected: any) {
  const result = transformChainCode(code);
  expect(result).toMatchObject(expected);
}
```

## Test Coverage

Coverage requirements by layer:

1. Chain Building Layer: 100%
   - All chain methods
   - All validation rules
   - Error cases

2. Expression Building Layer: 100%
   - All expression types
   - All node building cases
   - All evaluator cases

3. Chain Transformation Layer: 100%
   - All transformation steps
   - All error cases
   - Edge cases

4. Runtime Layer: 100%
   - All verification cases
   - All error handling
   - Context building

## Continuous Integration

Tests are run:
- On every commit (unit tests)
- On pull requests (all tests)
- Nightly (performance tests)

Coverage reports are generated and tracked over time.
