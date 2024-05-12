# Testy: Testing Strategy

This document outlines the testing approach for the verification system, organized by transformation phase.

## Test Organization

Tests are organized to match the transformation pipeline, with dependencies tested in order:

```
packages/babel-plugin-test/
├── src/
│   ├── chain-parser/        # Phase 1: SourceChain parsing tests
│   ├── expr-generator/      # Phase 2: Expression node generation tests
│   ├── verify-builder/      # Phase 3: VerifyExpression assembly tests
│   └── runtime/             # Phase 4: Runtime verification tests
```

## 1. Chain Parser Tests

Tests for extracting SourceChain structures from AST nodes:

```typescript
describe('Chain Parser', () => {
  it('extracts verify expression', () => {
    const ast = parseCode(`verify(x > 5)`);
    const sourceChain = parseVerifyChain(ast);
    
    expect(sourceChain).toEqual({
      verify: {
        expression: 'x > 5',
        loc: [1, 7]
      },
      with: []
    });
  });
  
  it('extracts message template', () => {
    const ast = parseCode(`verify(x > 5).msg('Value must be > 5')`);
    const sourceChain = parseVerifyChain(ast);
    
    expect(sourceChain).toEqual({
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
    const ast = parseCode(`
      verify(x > min)
        .with('min', config.minValue)
    `);
    const sourceChain = parseVerifyChain(ast);
    
    expect(sourceChain).toEqual({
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
    const invalidAst = parseCode(`notVerify(x)`);
    expect(() => parseVerifyChain(invalidAst))
      .toThrow(/Not a verify\(\) call/);
  });
});
```

## 2. Expression Node Generator Tests

Tests for generating expression nodes with evaluators:

```typescript
describe('Expression Node Generator', () => {
  it('generates nodes for binary expressions', () => {
    const nodes = generateExpressionNodes('x > 5');
    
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
    const nodes = generateExpressionNodes('user.profile.age');
    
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
      const nodes = generateExpressionNodes(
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
    const nodes = generateExpressionNodes('1 + 2 > x');
    
    // Check pre-computed constant
    expect(nodes[0].code).toBe('1 + 2');
    expect(nodes[0].eval({}, {})).toBe(3);
  });
});
```

## 3. VerifyExpression Builder Tests

Tests for assembling the final VerifyExpression structure:

```typescript
describe('VerifyExpression Builder', () => {
  it('assembles complete structure', () => {
    const sourceChain = {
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
    
    const verifyNodes = generateExpressionNodes(sourceChain.verify.expression);
    const withNodes = sourceChain.with.map(w => 
      generateExpressionNodes(w.expression)
    );
    
    const verifyExpr = generateVerifyExpression(
      sourceChain,
      verifyNodes,
      withNodes
    );
    
    // Targeted assertions
    expect(verifyExpr.verify.code).toBe('x > min');
    expect(verifyExpr.verify.loc).toEqual([1, 7]);
    expect(Object.keys(verifyExpr.verify.nodes)).toHaveLength(3);
    
    expect(verifyExpr.msg.template)
      .toBe('Value #{x} must be greater than #{min}');
    
    expect(verifyExpr.with[0].name).toBe('min');
    expect(verifyExpr.with[0].code).toBe('config.minValue');
    expect(Object.keys(verifyExpr.with[0].nodes)).toHaveLength(2);
    
    // Verify root nodes exist
    expect(Object.values(verifyExpr.verify.nodes)
      .some(n => n.parent === null)).toBe(true);
    expect(Object.values(verifyExpr.with[0].nodes)
      .some(n => n.parent === null)).toBe(true);
  });
  
  it('validates template variables', () => {
    const sourceChain = {
      verify: { expression: 'x > 5', loc: [1, 1] },
      msg: { template: 'Value #{missing}', loc: [2, 1] },
      with: []
    };
    const verifyNodes = generateExpressionNodes('x > 5');
    
    expect(() => generateVerifyExpression(sourceChain, verifyNodes, []))
      .toThrow(/Message template variable not found/);
  });
});
```

## 4. Runtime Verification Tests

Tests for runtime verification behavior:

```typescript
describe('Runtime Verification', () => {
  it('evaluates expressions correctly', () => {
    const verifyExpr = createTestVerifyExpression('x > 5');
    
    // Success case
    expect(_testy_verify(verifyExpr, { x: 10 })).toBe(true);
    
    // Failure case
    expect(() => _testy_verify(verifyExpr, { x: 3 }))
      .toThrow();
  });
  
  it('captures detailed error information', () => {
    const verifyExpr = createTestVerifyExpression(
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
      _testy_verify(verifyExpr, context);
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
    const verifyExpr = createTestVerifyExpression(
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
      _testy_verify(verifyExpr, context);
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
    const nodes = generateExpressionNodes('user.profile.age > config.minAge');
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
// Source chain creation
export function createTestSourceChain(
  expression: string,
  message?: string,
  withExpressions?: Array<{ name: string; expression: string; }>
): SourceChain {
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
export function createTestVerifyExpression(
  expression: string,
  message?: string,
  withExpressions?: Array<{ name: string; expression: string; }>
): VerifyExpression {
  const sourceChain = createTestSourceChain(
    expression,
    message,
    withExpressions
  );
  
  const verifyNodes = generateExpressionNodes(sourceChain.verify.expression);
  const withNodes = sourceChain.with.map(w =>
    generateExpressionNodes(w.expression)
  );
  
  return generateVerifyExpression(sourceChain, verifyNodes, withNodes);
}
```

## Test Coverage Requirements

Coverage requirements by transformation phase:

1. Chain Parser: 100%
   - AST traversal logic
   - Chain element extraction
   - Edge cases and error handling

2. Expression Node Generator: 100%
   - All expression types
   - Parent relationship building
   - Evaluator generation
   - Optimization strategies

3. VerifyExpression Builder: 100%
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
