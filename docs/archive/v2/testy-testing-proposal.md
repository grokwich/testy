# Testy: Enhanced Testing Framework Proposal

## Overview

This document proposes a comprehensive testing framework for Testy that focuses on maintainability, coverage, and developer experience. The key innovation is a declarative test case format combined with powerful test generators and runners that eliminate boilerplate while ensuring thorough testing of the transformation system.

## Core Design Goals

1. **DRY Test Cases**: Eliminate repetitive code through declarative test definitions
2. **Comprehensive Coverage**: Systematic testing of all expression types and edge cases
3. **Developer Experience**: Clear failure messages and easy test case creation
4. **Maintainability**: Organized structure with clear separation of concerns
5. **Flexibility**: Easy to run specific test categories or scenarios
6. **Extensibility**: Simple to add new test types and generators

## Framework Components

### 1. Test Case Definition Structure

```typescript
interface TestCase {
  name: string;
  code: string;
  scenarios: TestScenario[];
  skip?: boolean;
  only?: boolean;
}

interface TestScenario {
  name: string;
  context: Record<string, any>;
  expect: {
    toPass?: boolean;
    toFail?: boolean;
    toThrow?: string | RegExp;
  };
  assertions?: Array<{
    type: 'contains' | 'matches' | 'not-contains';
    value: string | RegExp;
    target?: 'message' | 'evaluationSteps';
  }>;
}
```

### 2. Test Runner Factory

The test runner automatically builds test suites from declarative definitions:

```typescript
export function createTestSuiteFromCases(
  suiteName: string, 
  testCases: TestCase[]
) {
  const testSuite = describe(suiteName, () => {
    testCases.forEach(testCase => {
      const testFn = testCase.skip ? describe.skip : 
                    testCase.only ? describe.only : 
                    describe;
      
      testFn(testCase.name, () => {
        testCase.scenarios.forEach(scenario => {
          const scenarioFn = scenario.skip ? it.skip :
                           scenario.only ? it.only :
                           it;
                           
          scenarioFn(scenario.name, async () => {
            await runScenario(testCase.code, scenario);
          });
        });
      });
    });
  });
  
  return testSuite;
}
```

### 3. Test Case Categories

Tests are organized by expression type for better maintenance:

```typescript
export const allTestCases = {
  binaryExpressions,
  memberExpressions,
  withExpressions,
  typeSpecificMethods,
  errorScenarios
};

// Helper to run specific categories
export function getTestCasesByCategory(...categories: (keyof typeof allTestCases)[]) {
  return categories.flatMap(category => allTestCases[category]);
}
```

### 4. Test Case Generators

Utilities to generate comprehensive test cases:

```typescript
export function generateBinaryExpressionTests(
  operator: string, 
  leftValues: any[],
  rightValues: any[],
  messageTemplate: string = 'Expected #{left} #{op} #{right}'
): TestCase[] {
  // Generate test cases for all value combinations
  return leftValues.flatMap(left => 
    rightValues.map(right => ({
      name: `${left} ${operator} ${right}`,
      code: `
        verify(left ${operator} right)
          .msg('${messageTemplate}')
          .with('left', left)
          .with('right', right)
          .with('op', '${operator}');
      `,
      scenarios: [/* ... */]
    }))
  );
}
```

## Example Test Cases

### 1. Binary Expressions

```typescript
export const binaryExpressions = [
  ...generateBinaryExpressionTests('>', 
    [1, 5, 10], 
    [1, 5, 10],
    'Expected #{left} to be greater than #{right}'
  ),
  
  {
    name: 'combined comparison with logical operators',
    code: `
      verify(a > min && a < max)
        .msg('Expected #{a} to be between #{min} and #{max}')
        .with('a', a)
        .with('min', min)
        .with('max', max);
    `,
    scenarios: [
      {
        name: 'within range',
        context: { a: 5, min: 1, max: 10 },
        expect: { toPass: true }
      },
      {
        name: 'below range',
        context: { a: 0, min: 1, max: 10 },
        expect: { toFail: true },
        assertions: [
          { type: 'contains', value: 'Expected 0 to be between 1 and 10' },
          { type: 'contains', value: 'a > min → false', target: 'evaluationSteps' }
        ]
      }
    ]
  }
];
```

### 2. Member Expressions

```typescript
export const memberExpressions = [
  {
    name: 'deep member access',
    code: `
      verify(user.profile.preferences.theme === 'dark')
        .msg('Expected user theme to be dark, got #{theme}')
        .with('theme', user.profile.preferences.theme);
    `,
    scenarios: [
      {
        name: 'correct theme',
        context: { 
          user: { 
            profile: { 
              preferences: { theme: 'dark' } 
            } 
          }
        },
        expect: { toPass: true }
      },
      {
        name: 'null property access',
        context: { 
          user: { profile: null }
        },
        expect: { 
          toThrow: /Cannot read properties of null/ 
        },
        assertions: [
          { 
            type: 'contains', 
            value: 'user.profile → null',
            target: 'evaluationSteps' 
          }
        ]
      }
    ]
  }
];
```

### 3. With Expression Tests

```typescript
export const withExpressions = [
  {
    name: 'with expressions evaluated in order',
    code: `
      verify(a + b === 3)
        .with('a', increment())
        .with('b', increment());
    `,
    scenarios: [
      {
        name: 'incremental evaluation',
        context: {
          counter: 0,
          increment() { return ++this.counter; }
        },
        expect: { toPass: true },
        assertions: [
          { 
            type: 'contains', 
            value: 'with("a", increment()) → 1',
            target: 'evaluationSteps' 
          },
          { 
            type: 'contains', 
            value: 'with("b", increment()) → 2',
            target: 'evaluationSteps' 
          }
        ]
      }
    ]
  }
];
```

## Key Advantages

1. **Minimal Boilerplate**
   - Declarative test case definitions
   - No repetitive try/catch blocks
   - Standardized assertions
   - Test generators for common patterns

2. **Clear Organization**
   - Tests grouped by expression type
   - Infrastructure separated from test data
   - Easy to find and update related tests
   - Modular test case files

3. **Developer Experience**
   - Self-documenting test structure
   - Clear failure messages
   - Easy to run specific tests
   - Simple to add new test cases

4. **Comprehensive Coverage**
   - Systematic testing of expression types
   - Detailed assertion checking
   - Error scenario validation
   - Edge case testing

5. **Maintainability**
   - Centralized test infrastructure
   - Reusable test generators
   - Consistent test structure
   - Easy to extend

## Implementation Plan

1. **Phase 1: Core Infrastructure**
   - Create test utility package
   - Implement test runner
   - Build basic generators
   - Set up test organization

2. **Phase 2: Test Cases**
   - Binary expressions
   - Member expressions
   - With expressions
   - Type-specific methods
   - Error scenarios

3. **Phase 3: Advanced Features**
   - Property-based testing
   - Performance benchmarks
   - Coverage reporting
   - Visual test results

4. **Phase 4: Documentation**
   - Testing patterns
   - Generator usage
   - Best practices
   - Contribution guidelines

## Success Criteria

1. **Coverage Metrics**
   - 100% AST node type coverage
   - 100% operator coverage
   - Full with() pattern coverage
   - All chain grammar rules tested
   - 95%+ transform logic coverage

2. **Performance**
   - Test suite runs < 30s
   - Individual tests < 100ms
   - Memory usage < 500MB
   - Fast test feedback loop

3. **Maintainability**
   - New test cases in < 5 minutes
   - Clear test organization
   - Minimal duplication
   - Easy to understand failures

## Conclusion

This testing framework provides a solid foundation for ensuring Testy's reliability while maintaining developer productivity. The declarative approach combined with powerful generators enables comprehensive testing without the usual maintenance burden of large test suites.
