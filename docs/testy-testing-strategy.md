# validation: Testing Strategy

This document outlines the testing approach for the validation system, organized by transformation phase.

## Test Organization

Tests are organized to match the transformation pipeline, with dependencies tested in order. Tests are co-located with their implementation files in the layered architecture:

```
packages/babel-plugin/
├── src/
│   ├── layer2/                # Layer 2: DSL Parsing
│   │   ├── ast-finder.ts
│   │   ├── babel-to-testy-ast.ts
│   │   ├── dsl-cursor.ts
│   │   ├── dsl-parser.test.ts # Phase 1: TestyAST parsing tests
│   │   └── index.ts
│   ├── layer3/                # Layer 3: Expression Generation
│   │   ├── evaluator-factory.ts
│   │   ├── expr-generator.ts
│   │   ├── expr-generator.test.ts # Phase 2: Expression node generation tests
│   │   └── index.ts
│   └── layer4/                # Layer 4: Target Builder
│       ├── error-handling.ts
│       ├── index.ts
│       ├── target-builder.ts
│       ├── target-builder.test.ts # Phase 3: TestyTarget assembly tests
│       └── target-validator.ts
```

Integration and runtime tests remain in the babel-plugin-test package:

```
packages/babel-plugin-test/
├── src/
│   ├── integration.test.ts    # Integration tests
│   ├── L5-runtime.test.ts     # Phase 4: Runtime validation tests
│   └── runtime.test.ts        # Additional runtime tests
```

## 1. TestyDSL Parser Tests

Tests for extracting TestyAST structures from a source Testy DSL:

```typescript
describe('TestyDSL Parser', () => {
  it('extracts testy dsl', () => {
    const babelAST = parseJavascript(`testy(x > 5)`);
    const testyAST = parseTestyDSL(babelAST);
    
    expect(testyAST).toEqual({
      validation: {
        expression: 'x > 5',
        loc: [1, 7]
      },
      with: []
    });
  });
  
  it('extracts message template', () => {
    const babelAST = parseJavascript(`testy(x > 5).msg('Value must be > 5')`);
    const TestyAST = parseTestyDSL(babelAST);
    
    expect(testyAST).toEqual({
      validation: {
        expression: 'x > 5',
        loc: [1, 7]
      },
      msg: {
        template: 'Value must be > 5',
        loc: [2, 3]
      },
      with: []
    });
  });
  
  it('extracts with expressions', () => {
    const babelAST = parseJavascript(`
      testy(x > min)
        .with('min', config.minValue)
    `);
    const testyAST = parseTestyDSL(babelAST);
    
    expect(testyAST).toEqual({
      validation: {
        expression: 'x > min',
        loc: [2, 7]
      },
      with: [
        {
          name: 'min',
          expression: 'config.minValue',
          loc: [3, 3]
        }
      ]
    });
  });
  
  it('handles error cases', () => {
    const invalidBabelAst = parseJavascript(`notTesty(x)`);
    expect(() => parseTestyDSL(invalidBabelAst))
      .toThrow(/Not a verify\(\) call/);
  });
});
```

## 2. Expression Node Generator Tests

Tests for generating expression nodes with evaluators:

```typescript
describe('Expression Node Generator', () => {
  it('generates nodes for binary expressions', () => {
    const nodes = buildExpressionNodes('x > 5');
    
    // Check node structure
    expect(Object.keys(nodes)).toHaveLength(3);
    expect(nodes[0].code).toBe('x');
    expect(nodes[1].code).toBe('5');
    expect(nodes[2].code).toBe('x > 5');
    
    // Check parent relationships
    expect(nodes[0].parent).toBe(2);
    expect(nodes[1].parent).toBe(2);
    expect(nodes[2].parent).toBe(null);
    
    // Test evaluation
    const context = { x: 10 };
    const results = { 0: 10, 1: 5 };
    expect(nodes[2].eval(context, results)).toBe(true);
  });
  
  it('generates nodes for member expressions', () => {
    const nodes = buildExpressionNodes('user.profile.age');
    
    // Check node structure
    expect(Object.keys(nodes)).toHaveLength(3);
    expect(nodes[0].code).toBe('user');
    expect(nodes[1].code).toBe('user.profile');
    expect(nodes[2].code).toBe('user.profile.age');
    
    // Check parent relationships
    expect(nodes[0].parent).toBe(1);
    expect(nodes[1].parent).toBe(2);
    expect(nodes[2].parent).toBe(null);
    
    // Test evaluation
    const context = { user: { profile: { age: 25 } } };
    const results = {
      0: context.user,
      1: context.user.profile
    };
    expect(nodes[2].eval(context, results)).toBe(25);
  });
  
  it('handles async expressions', async () => {
    // Set up a local test server
    const server = await createTestServer({
      '/testdata': { value: 42 }
    });
    
    try {
      const nodes = buildExpressionNodes(
        'await fetch("/testdata").then(r => r.json())'
      );
      
      // Test async evaluation
      const result = await nodes[0].eval({}, {});
      expect(result).toHaveProperty('value', 42);
    } finally {
      await server.close();
    }
  });
  
  it('optimizes constant expressions', () => {
    const nodes = buildExpressionNodes('1 + 2 > x');
    
    // Check pre-computed constant
    expect(nodes[0].code).toBe('1 + 2');
    expect(nodes[0].eval({}, {})).toBe(3);
  });
});
```

## 3. TestyTarget Builder Tests

Tests for assembling the final TestyTarget structure:

```typescript
describe('TestyTarget Builder', () => {
  it('assembles complete structure', () => {
    const TestyAST = {
      validation: {
        expression: 'x > min',
        loc: [1, 7]
      },
      msg: {
        template: 'Value #{x} must be greater than #{min}',
        loc: [2, 3]
      },
      with: [
        {
          name: 'min',
          expression: 'config.minValue',
          loc: [3, 3]
        }
      ]
    };
    
    const testyNodes = buildExpressionNodes(TestyAST.validation.expression);
    const withNodes = TestyAST.with.map(w => 
      buildExpressionNodes(w.expression)
    );
    
    const testyTarget = buildTestyTarget(
      TestyAST,
      testyNodes,
      withNodes
    );
    
    // Targeted assertions
    expect(testyTarget.validation.code).toBe('x > min');
    expect(testyTarget.validation.loc).toEqual([1, 7]);
    expect(Object.keys(testyTarget.validation.nodes)).toHaveLength(3);
    
    expect(testyTarget.msg.template)
      .toBe('Value #{x} must be greater than #{min}');
    
    expect(testyTarget.with[0].name).toBe('min');
    expect(testyTarget.with[0].code).toBe('config.minValue');
    expect(Object.keys(testyTarget.with[0].nodes)).toHaveLength(2);
    
    // Testy root nodes exist
    expect(Object.values(testyTarget.validation.nodes)
      .some(n => n.parent === null)).toBe(true);
    expect(Object.values(testyTarget.with[0].nodes)
      .some(n => n.parent === null)).toBe(true);
  });
  
  it('validates template variables', () => {
    const TestyAST = {
      validation: { expression: 'x > 5', loc: [1, 1] },
      msg: { template: 'Value #{missing}', loc: [2, 1] },
      with: []
    };
    const testyNodes = buildExpressionNodes('x > 5');
    
    expect(() => buildTestyTarget(TestyAST, testyNodes, []))
      .toThrow(/Message template variable not found/);
  });
});
```

## 4. Runtime Validation Tests

Tests for runtime validation behavior:

```typescript
describe('Runtime Validation', () => {
  it('evaluates expressions correctly', () => {
    const testyTarget = createTestTestyTarget('x > 5');
    
    // Success case
    expect(__testy_validate(testyTarget, { x: 10 })).toBe(true);
    
    // Failure case
    expect(() => __testy_validate(testyTarget, { x: 3 }))
      .toThrow();
  });
  
  it('captures detailed error information', () => {
    const testyTarget = createTestTestyTarget(
      'user.profile.age > minAge',
      'User age #{age} must be at least #{minAge}',
      [
        { name: 'age', expression: 'user.profile.age' },
        { name: 'minAge', expression: 'config.minAge' }
      ]
    );
    
    const context = {
      user: null,
      config: { minAge: 18 }
    };
    
    try {
      __testy_validate(testyTarget, context);
      fail('Should have thrown');
    } catch (error) {
      // Check error details
      expect(error.failedNode).toBeDefined();
      expect(error.nodeCode).toBe('user.profile');
      expect(error.message).toContain('Cannot access property');
      
      // Check evaluation steps
      expect(error.evaluationSteps).toEqual([
        {
          nodeId: '0',
          code: 'user',
          value: null
        },
        {
          nodeId: '1',
          code: 'user.profile',
          error: 'Cannot access property'
        }
      ]);
    }
  });
  
  it('handles business rule violations', () => {
    const testyTarget = createTestTestyTarget(
      'age >= minAge',
      'User age #{age} must be at least #{minAge}',
      [
        { name: 'age', expression: 'user.age' },
        { name: 'minAge', expression: 'rules.minimumAge' }
      ]
    );
    
    const context = {
      user: { age: 16 },
      rules: { minimumAge: 18 }
    };
    
    try {
      __testy_validate(testyTarget, context);
      fail('Should have thrown');
    } catch (error) {
      // Check error message
      expect(error.message).toBe('User age 16 must be at least 18');
      
      // Check context values
      expect(error.context).toEqual({
        age: 16,
        minAge: 18
      });
      
      // Check evaluation result
      expect(error.result).toBe(false);
    }
  });
});
```

## Visual Debugging Support

For debugging complex expression trees:

```typescript
describe('Visual Debugging', () => {
  it('visualizes expression tree', () => {
    const nodes = buildExpressionNodes('user.profile.age > config.minAge');
    const visualization = visualizeExpressionTree(nodes);
    
    // Tree structure should look like:
    //  0:user
    //  └─ 1:user.profile
    //     └─ 2:user.profile.age
    //        └─ 4:user.profile.age > config.minAge
    //  3:config.minAge
    //  └─ 4:user.profile.age > config.minAge
    
    expect(visualization).toContain('user');
    expect(visualization).toContain('user.profile');
    expect(visualization).toContain('user.profile.age');
    expect(visualization).toContain('config.minAge');
  });
});
```

## Test Utilities

Common test utilities:

```typescript
// TestyAST creation
export function createTestTestyAST(
  expression: string,
  message?: string,
  withExpressions?: Array<{ name: string; expression: string; }>
): TestyAST {
  return {
    validation: {
      expression,
      loc: [1, 1]
    },
    msg: message ? { template: message, loc: [2, 1] } : undefined,
    with: (withExpressions || []).map((w, i) => ({
      name: w.name,
      expression: w.expression,
      loc: [i + 3, 1]
    }))
  };
}

// Node validation
export function expectNode(
  node: ExprNode,
  expectedCode: string,
  expectedParent: number | null
) {
  expect(node.code).toBe(expectedCode);
  expect(node.parent).toBe(expectedParent);
  expect(typeof node.eval).toBe('function');
}

// Complete expression creation
export function createTestTestyTarget(
  expression: string,
  message?: string,
  withExpressions?: Array<{ name: string; expression: string; }>
): TestyTarget {
  const TestyAST = createTestTestyAST(
    expression,
    message,
    withExpressions
  );
  
  const testyNodes = buildExpressionNodes(TestyAST.validation.expression);
  const withNodes = TestyAST.with.map(w =>
    buildExpressionNodes(w.expression)
  );
  
  return buildTestyTarget(TestyAST, testyNodes, withNodes);
}
```

## Test Coverage Requirements

Coverage requirements by transformation phase:

1. TestyDSL Parser: 100%
   - Babel-AST traversal logic
   - construction of TestyAST
   - Edge cases and error handling

2. Expression Node Generator: 100%
   - All expression types
   - Parent relationship building
   - Evaluator generation
   - Optimization strategies

3. TestyTarget Builder: 100%
   - Input validation
   - Structure assembly
   - Template validation
   - Error handling

4. Runtime Layer: 100%
   - Expression evaluation
   - Context building
   - Error handling and formatting
   - Template substitution

## Logging in Tests

### Updated Approach (May 2025)

The logging system has been redesigned with a cleaner separation of concerns:

1. **Formatter/Writer Separation**: 
   - `LogFormatter`: Responsible for structuring log messages
   - `LogWriter`: Responsible for outputting logs to their destination

2. **Test Verification**:
   - Tests now use Vitest's built-in `vi.spyOn` functionality to verify logging behavior
   - The `withLogSpies` utility function provides a clean API for capturing and verifying logs:

```typescript
it('should log errors appropriately', () => {
  withLogSpies(spies => {
    // Run code that should produce logs
    someFunction();
    
    // Verify logs were produced
    expect(spies.error).toHaveBeenCalledWith(
      expect.stringContaining('Expected error message')
    );
  });
});
```

This approach simplifies test setup while maintaining the ability to verify logging behavior across all components.

## Future Enhancements

1. Property-Based Testing
   - Generate test cases for expressions
   - Testy invariants hold for all valid inputs
   - Test error handling for invalid inputs

2. Performance Testing
   - Measure transformation overhead
   - Measure runtime overhead
   - Track performance over time

## Continuous Integration

Tests are run:
- On every commit (unit tests)
- On pull requests (all tests)
- Nightly (performance tests)

Coverage reports are generated and tracked over time.
