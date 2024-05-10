# Testy: Testing Strategy

## Overview

This document outlines the testing strategy for Testy, focusing on a progressive, pipeline-based approach that mirrors the verification process. The strategy enables comprehensive testing while maintaining DRY principles and clear test organization.

## Core Testing Principles

1. **Pipeline-Based Testing**: Tests follow the natural verification pipeline:
   - Chain Building
   - Expression Transformation
   - Runtime Evaluation

2. **Progressive Validation**: Each test can validate one or more phases of the pipeline, with each phase building on the previous.

3. **Single Source of Truth**: Each test case starts with the actual verify chain code that developers would write.

## Test Case Structure

The test case structure enables testing any combination of verification phases:

```typescript
interface VerifyTestCase {
  name: string;
  chainCode: string;  // Original verify chain code
  
  // Test chain building phase (optional)
  expectChain?: {
    withStepsCount?: number;
    hasMessage?: boolean;
    messageContains?: string;
    validate?: (chain: VerifyInput['chain']) => void;
  };
  
  // Test transformation phase (optional)
  expectTransform?: {
    validate?: (input: VerifyInput) => void;
  };
  
  // Test evaluation phase with different fixtures (optional)
  expectEvaluation?: Array<{
    name: string;
    fixture?: Record<string, any>;  // Test data setup
    passes?: boolean;
    throws?: boolean | string | RegExp;
    validate?: (result: true | VerificationError) => void;
  }>;
}
```

## Example Test Cases

### Basic Verification Test

```typescript
const testCase: VerifyTestCase = {
  name: 'basic comparison',
  chainCode: 'verify(x > 5).msg("Value too small: #{x}")',
  
  // Test chain structure
  expectChain: {
    withStepsCount: 0,
    hasMessage: true,
    messageContains: 'Value too small'
  },
  
  // Test transformation
  expectTransform: {
    validate: (input) => {
      expect(input.chain.expression.code).toBe('x > 5');
      expect(input.ast.nodes["n3"].dependencies).toEqual(["n1", "n2"]);
    }
  },
  
  // Test evaluation
  expectEvaluation: [
    {
      name: 'passes when x > 5',
      fixture: { x: 10 },
      passes: true
    },
    {
      name: 'fails when x <= 5',
      fixture: { x: 3 },
      throws: true,
      validate: (error) => {
        expect(error.message).toContain('Value too small: 3');
      }
    }
  ]
};
```

### Complex Chain Test

```typescript
const testCase: VerifyTestCase = {
  name: 'complex chain with multiple with expressions',
  chainCode: `
    verify(user.age >= minAge)
      .msg('User age #{age} must be at least #{required}')
      .with('age', user.profile.settings.age)
      .with('required', config.requirements.minAge)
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
      // Verify AST structure
      expect(input.ast.nodes["n5"].code).toBe('user.age >= minAge');
      expect(input.ast.nodes["n5"].dependencies).toEqual(["n3", "n4"]);
      
      // Verify with expressions
      expect(input.chain.withValues).toHaveLength(2);
      expect(input.chain.withValues[0].name).toBe('age');
      expect(input.chain.withValues[1].name).toBe('required');
    }
  },
  
  // Test evaluation
  expectEvaluation: [
    {
      name: 'passes with valid age',
      fixture: {
        user: { profile: { settings: { age: 21 } } },
        config: { requirements: { minAge: 18 } }
      },
      passes: true
    },
    {
      name: 'fails with underage user',
      fixture: {
        user: { profile: { settings: { age: 16 } } },
        config: { requirements: { minAge: 18 } }
      },
      throws: true,
      validate: (error) => {
        expect(error.message).toContain('User age 16 must be at least 18');
      }
    }
  ]
};
```

## Test Runner Implementation

The test runner processes each phase progressively:

```typescript
function runVerifyTest(testCase: VerifyTestCase) {
  describe(testCase.name, () => {
    // Phase 1: Chain Building
    let verifyInput: VerifyInput;
    
    beforeAll(() => {
      verifyInput = transformChainCode(testCase.chainCode);
    });
    
    if (testCase.expectChain) {
      it('should have correct chain structure', () => {
        const { expectChain } = testCase;
        
        if (expectChain.withStepsCount !== undefined) {
          expect(verifyInput.chain.withValues.length).toBe(expectChain.withStepsCount);
        }
        
        if (expectChain.hasMessage !== undefined) {
          expect(!!verifyInput.chain.message).toBe(expectChain.hasMessage);
        }
        
        if (expectChain.messageContains) {
          expect(verifyInput.chain.message?.template).toContain(expectChain.messageContains);
        }
        
        if (expectChain.validate) {
          expectChain.validate(verifyInput.chain);
        }
      });
    }
    
    // Phase 2: Transformation
    if (testCase.expectTransform) {
      it('should have correct transformation structure', () => {
        const { expectTransform } = testCase;
        
        if (expectTransform.validate) {
          expectTransform.validate(verifyInput);
        }
      });
    }
    
    // Phase 3: Evaluation
    if (testCase.expectEvaluation) {
      testCase.expectEvaluation.forEach(evalCase => {
        it(`should evaluate correctly: ${evalCase.name}`, () => {
          const input = createVerificationInput(verifyInput, evalCase.fixture);
          
          if (evalCase.passes) {
            expect(() => _testy_verify(input)).not.toThrow();
          } else if (evalCase.throws === true) {
            expect(() => _testy_verify(input)).toThrow();
          } else if (typeof evalCase.throws === 'string') {
            expect(() => _testy_verify(input)).toThrow(evalCase.throws);
          } else if (evalCase.throws instanceof RegExp) {
            expect(() => _testy_verify(input)).toThrow(evalCase.throws);
          }
          
          if (evalCase.validate) {
            try {
              const result = _testy_verify(input);
              evalCase.validate(result);
            } catch (error) {
              evalCase.validate(error);
            }
          }
        });
      });
    }
  });
}
```

## Test Organization

Tests are organized by feature area:

```
packages/
├── core/
│   └── tests/
│       ├── basic-verifications.test.ts
│       ├── complex-chains.test.ts
│       ├── error-handling.test.ts
│       └── async-operations.test.ts
├── babel-plugin/
│   └── tests/
│       ├── chain-collection.test.ts
│       └── source-maps.test.ts
└── test-utils/
    ├── test-case.ts
    ├── test-runner.ts
    └── helpers.ts
```

## Test Categories

### 1. Basic Verifications

Test simple verification patterns:
- Binary expressions (>, <, ===, etc.)
- Logical expressions (&&, ||)
- Member expressions (obj.prop)
- Function calls

### 2. Complex Chains

Test complex verification patterns:
- Multiple with expressions
- Message templates
- Error type checking
- Value resolution from fixture and scope

### 3. Error Handling

Test error scenarios:
- Invalid expressions
- Runtime errors
- Type mismatches
- Missing values in fixture

### 4. Async Operations

Test async verification patterns:
- Explicit await in expressions
- Promise handling
- Async value resolution

## Benefits of This Approach

1. **DRY Testing**: Each test case defines the verify chain once and tests multiple aspects.

2. **Progressive Validation**: Issues are caught early in the pipeline, making debugging easier.

3. **Comprehensive Coverage**: Tests can cover the entire verification process or focus on specific phases.

4. **Clear Structure**: Test organization mirrors the system architecture.

5. **Maintainable**: Easy to add new test cases and extend existing ones.

6. **Self-Documenting**: Test cases serve as documentation for how the system works.

## Future Extensions

The test framework can be extended to support:

1. **Property-Based Testing**: Generate test cases for comprehensive coverage
2. **Performance Testing**: Measure transformation and evaluation times
3. **Visual Testing**: Generate diagrams of AST structures
4. **Coverage Analysis**: Track which parts of the verification pipeline are tested

## Conclusion

This testing strategy provides a solid foundation for ensuring Testy's reliability while maintaining developer productivity. The progressive, pipeline-based approach enables comprehensive testing while keeping the test code DRY and maintainable.
