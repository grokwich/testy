# Testy POC Development Plan

## Goal

Create a minimal proof of concept that demonstrates the three-phase verification pipeline using a single VerifyTestCase. The POC will validate:

1. Chain verification (structure)
2. Transform verification (AST)
3. Evaluation verification (runtime)

## Test Case

We'll use a simple but non-trivial verification that exercises key features:

```typescript
verify(user.age >= minAge)
  .msg('User age #{age} must be at least #{required}')
  .with('age', user.profile.age)
  .with('required', config.minAge);
```

This case is ideal because it:
- Has member expressions (user.age, user.profile.age)
- Uses comparison (>=)
- Includes message template
- Has with() expressions
- Exercises context resolution

## Implementation Steps

### 1. Core Types (packages/core/src/types.ts)

```typescript
interface VerifyInput {
  chain: {
    expression: {
      code: string;
      location: { line: number; column: number; };
    };
    message?: {
      template: string;
      location?: { line: number; column: number; };
    };
    withValues: Array<{
      name: string;
      code: string;
      location: { line: number; column: number; };
    }>;
  };
  
  evaluators: {
    main: (context: Record<string, any>) => any;
    withExpressions: Array<{
      name: string;
      evaluate: (context: Record<string, any>) => any;
    }>;
  };
  
  ast: {
    code: string;
    nodes: Record<string, ExpressionNode>;
    rootNode: string;
    evalOrder: string[];
  };
}

interface ExpressionNode {
  code: string;
  dependencies: string[];
}
```

### 2. Babel Plugin (packages/babel-plugin/src/index.ts)

Minimal plugin that transforms our test case:

```typescript
export default function(babel) {
  return {
    visitor: {
      CallExpression(path) {
        if (isVerifyCall(path)) {
          const verifyInput = buildVerifyInput(path);
          path.replaceWith(buildTestyVerifyCall(verifyInput));
        }
      }
    }
  };
}
```

### 3. Runtime (packages/core/src/verify.ts)

Minimal runtime that can execute the verification:

```typescript
export function _testy_verify(input: VerifyInput): boolean {
  const { chain, evaluators, ast } = input;
  
  // Build context from with expressions
  const context = {};
  
  for (const withValue of chain.withValues) {
    const withEval = evaluators.withExpressions.find(w => w.name === withValue.name);
    const result = withEval.evaluate(context);
    context[withValue.name] = result;
  }
  
  // Evaluate main expression
  return evaluators.main(context);
}
```

### 4. Test Runner (packages/core/src/test-runner.ts)

```typescript
export function runVerifyTest(testCase: VerifyTestCase) {
  describe(testCase.name, () => {
    let verifyInput: VerifyInput;
    
    beforeAll(() => {
      verifyInput = transformChainCode(testCase.chainCode);
    });
    
    // Test chain structure
    if (testCase.expectChain) {
      it('should have correct chain structure', () => {
        const { expectChain } = testCase;
        if (expectChain.validate) {
          expectChain.validate(verifyInput.chain);
        }
      });
    }
    
    // Test transformation
    if (testCase.expectTransform) {
      it('should have correct transformation structure', () => {
        const { expectTransform } = testCase;
        if (expectTransform.validate) {
          expectTransform.validate(verifyInput);
        }
      });
    }
    
    // Test evaluation
    if (testCase.expectEvaluation) {
      testCase.expectEvaluation.forEach(evalCase => {
        it(`should evaluate correctly: ${evalCase.name}`, () => {
          const input = createVerificationInput(verifyInput, evalCase.fixture);
          if (evalCase.passes) {
            expect(() => _testy_verify(input)).not.toThrow();
          } else {
            expect(() => _testy_verify(input)).toThrow();
          }
        });
      });
    }
  });
}
```

### 5. POC Test Case (packages/core/src/verify.test.ts)

```typescript
describe('POC Verification', () => {
  const testCase: VerifyTestCase = {
    name: 'age verification',
    chainCode: `
      verify(user.age >= minAge)
        .msg('User age #{age} must be at least #{required}')
        .with('age', user.profile.age)
        .with('required', config.minAge)
    `,
    
    // Test chain structure
    expectChain: {
      withStepsCount: 2,
      hasMessage: true,
      validate: (chain) => {
        expect(chain.withValues[0].name).toBe('age');
        expect(chain.withValues[1].name).toBe('required');
      }
    },
    
    // Test transformation
    expectTransform: {
      validate: (input) => {
        expect(input.ast.nodes["n5"].code).toBe('user.age >= minAge');
        expect(input.ast.nodes["n5"].dependencies).toEqual(["n3", "n4"]);
      }
    },
    
    // Test evaluation
    expectEvaluation: [
      {
        name: 'passes with valid age',
        fixture: {
          user: { profile: { age: 21 } },
          config: { minAge: 18 }
        },
        passes: true
      },
      {
        name: 'fails with underage user',
        fixture: {
          user: { profile: { age: 16 } },
          config: { minAge: 18 }
        },
        throws: true
      }
    ]
  };

  runVerifyTest(testCase);
});
```

## Implementation Order

1. **Core Types**: Define minimal interfaces needed
2. **Test Runner**: Implement basic test runner structure
3. **Babel Plugin**: Transform the test case
4. **Runtime**: Implement verification logic
5. **Test Case**: Write and run the POC test

## Success Criteria

The POC is successful when:

1. The test case runs without errors
2. Chain structure validation passes
3. AST structure validation passes
4. Both evaluation scenarios pass:
   - Valid age (21 ≥ 18) → passes
   - Invalid age (16 ≥ 18) → throws

## Next Steps After POC

Once the POC is working:

1. Add error message formatting
2. Support more expression types
3. Add more test cases
4. Implement async support

But these are out of scope for the initial POC.
