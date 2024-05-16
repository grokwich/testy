# Testy: Testing Strategy

This document outlines the testing approach for the verification system, organized by transformation phase.

## Test Organization

Tests are organized to match the transformation pipeline, with dependencies tested in order:

```
packages/babel-plugin-test/
├── src/
│   ├── dsl-parser/        # Phase 1: VerifyAST parsing tests
│   ├── expr-generator/      # Phase 2: Expression node generation tests
│   ├── verify-builder/      # Phase 3: VerifyTarget assembly tests
│   └── runtime/             # Phase 4: Runtime verification tests
```

## 1. VerifyDSL Parser Tests

Tests for extracting VerifyAST structures from a source Verify DSL:

```typescript
describe('VerifyDSL Parser', () => {
  it('extracts verify dsl', () => {
    const babelAST = parseJavascript(`verify(x > 5)`);
    const verifyAST = parseVerifyDSL(babelAST);
    
    expect(verifyAST).toEqual({
      verify: {
        expression: 'x > 5',
        loc: [1, 7]
      },
      with: []
    });
  });
  
  it('extracts message template', () => {
    const babelAST = parseJavascript(`verify(x > 5).msg('Value must be > 5')`);
    const VerifyAST = parseVerifyDSL(babelAST);
    
    expect(verifyAST).toEqual({
      verify: {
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
      verify(x > min)
        .with('min', config.minValue)
    `);
    const verifyAST = parseVerifyDSL(babelAST);
    
    expect(verifyAST).toEqual({
      verify: {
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
    const invalidBabelAst = parseJavascript(`notVerify(x)`);
    expect(() => parseVerifyDSL(invalidBabelAst))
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

## 3. VerifyTarget Builder Tests

Tests for assembling the final VerifyTarget structure:

```typescript
describe('VerifyTarget Builder', () => {
  it('assembles complete structure', () => {
    const VerifyAST = {
      verify: {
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
    
    const verifyNodes = buildExpressionNodes(VerifyAST.verify.expression);
    const withNodes = VerifyAST.with.map(w => 
      buildExpressionNodes(w.expression)
    );
    
    const verifyTarget = buildVerifyTarget(
      VerifyAST,
      verifyNodes,
      withNodes
    );
    
    // Targeted assertions
    expect(verifyTarget.verify.code).toBe('x > min');
    expect(verifyTarget.verify.loc).toEqual([1, 7]);
    expect(Object.keys(verifyTarget.verify.nodes)).toHaveLength(3);
    
    expect(verifyTarget.msg.template)
      .toBe('Value #{x} must be greater than #{min}');
    
    expect(verifyTarget.with[0].name).toBe('min');
    expect(verifyTarget.with[0].code).toBe('config.minValue');
    expect(Object.keys(verifyTarget.with[0].nodes)).toHaveLength(2);
    
    // Verify root nodes exist
    expect(Object.values(verifyTarget.verify.nodes)
      .some(n => n.parent === null)).toBe(true);
    expect(Object.values(verifyTarget.with[0].nodes)
      .some(n => n.parent === null)).toBe(true);
  });
  
  it('validates template variables', () => {
    const VerifyAST = {
      verify: { expression: 'x > 5', loc: [1, 1] },
      msg: { template: 'Value #{missing}', loc: [2, 1] },
      with: []
    };
    const verifyNodes = buildExpressionNodes('x > 5');
    
    expect(() => buildVerifyTarget(VerifyAST, verifyNodes, []))
      .toThrow(/Message template variable not found/);
  });
});
```

## 4. Runtime Verification Tests

Tests for runtime verification behavior:

```typescript
describe('Runtime Verification', () => {
  it('evaluates expressions correctly', () => {
    const verifyTarget = createTestVerifyTarget('x > 5');
    
    // Success case
    expect(_testy_verify(verifyTarget, { x: 10 })).toBe(true);
    
    // Failure case
    expect(() => _testy_verify(verifyTarget, { x: 3 }))
      .toThrow();
  });
  
  it('captures detailed error information', () => {
    const verifyTarget = createTestVerifyTarget(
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
      _testy_verify(verifyTarget, context);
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
    const verifyTarget = createTestVerifyTarget(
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
      _testy_verify(verifyTarget, context);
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
// VerifyAST creation
export function createTestVerifyAST(
  expression: string,
  message?: string,
  withExpressions?: Array<{ name: string; expression: string; }>
): VerifyAST {
  return {
    verify: {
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
export function createTestVerifyTarget(
  expression: string,
  message?: string,
  withExpressions?: Array<{ name: string; expression: string; }>
): VerifyTarget {
  const VerifyAST = createTestVerifyAST(
    expression,
    message,
    withExpressions
  );
  
  const verifyNodes = buildExpressionNodes(VerifyAST.verify.expression);
  const withNodes = VerifyAST.with.map(w =>
    buildExpressionNodes(w.expression)
  );
  
  return buildVerifyTarget(VerifyAST, verifyNodes, withNodes);
}
```

## Test Coverage Requirements

Coverage requirements by transformation phase:

1. VerifyDSL Parser: 100%
   - Babel-AST traversal logic
   - construction of VerifyAST
   - Edge cases and error handling

2. Expression Node Generator: 100%
   - All expression types
   - Parent relationship building
   - Evaluator generation
   - Optimization strategies

3. VerifyTarget Builder: 100%
   - Input validation
   - Structure assembly
   - Template validation
   - Error handling

4. Runtime Layer: 100%
   - Expression evaluation
   - Context building
   - Error handling and formatting
   - Template substitution

## Future Enhancements

1. Property-Based Testing
   - Generate test cases for expressions
   - Verify invariants hold for all valid inputs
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
