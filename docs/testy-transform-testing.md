# Testy: Expression Transform Testing Strategy

## Overview

This document outlines the comprehensive testing strategy for Testy's expression transformation system. As the critical path (Milestone 1) of the Testy development effort, this testing infrastructure will ensure the reliability and correctness of the AST transformation that powers Testy's detailed error reporting.

## Goals

1. **Comprehensive Coverage**: Test all JavaScript expression types and edge cases
2. **Data-Driven Approach**: Easily add new test cases without writing new test code
3. **Automated Verification**: Ensure transformed code maintains semantic equivalence
4. **Error Case Validation**: Properly handle and test error scenarios
5. **Performance Validation**: Ensure transformations are efficient
6. **Maintainable Test Suite**: Easy to extend and debug
7. **Metadata Integrity**: Validate source maps, location info, and tree structure

## Testing Architecture

### Core Components

```
packages/
├── test-utils/               # Shared testing utilities
│   ├── src/
│   │   ├── transform-helper.ts    # Core test helper
│   │   ├── expression-generator.ts # Property test generators
│   │   ├── coverage-reporter.ts   # Coverage analysis
│   │   ├── visual-reporter.ts     # HTML/MD reporting
│   │   ├── debug-helper.ts        # Debug visualization
│   │   └── execution-helper.ts    # Code execution utilities
│   └── package.json
├── babel-plugin/             # Main babel plugin package
│   ├── src/
│   │   └── index.ts         # Babel plugin implementation
│   └── package.json
├── babel-plugin-test/        # Expression transformation tests
│   ├── src/
│   │   ├── cases/           # Data-driven test cases
│   │   ├── fixtures/        # Complex test scenarios
│   │   ├── integration/     # End-to-end tests
│   │   └── utils/           # Test utilities
│   └── package.json
└── runtime/                  # Runtime verification function
    ├── src/
    │   └── verify.ts        # _testy_verify implementation
    └── package.json
```

### Package Dependencies

```mermaid
graph TD
    A[babel-plugin-test] --> B[test-utils]
    A --> C[babel-plugin]
    A --> D[runtime]
    B --> C
    C --> D
```

## Implementation Plan

### Phase 1: Foundation (Week 1)

#### 1. Create `test-utils` Package

```typescript
// packages/test-utils/src/transform-helper.ts
export interface TestCase {
  name: string;
  expression: string;
  withExpressions?: Array<{
    name: string;
    expression: string;
  }>;
  inputs: TestInput[];
  options?: TransformOptions;
}

export interface TestInput {
  context: Record<string, any>;
  expected: {
    result: any;
    error?: ErrorExpectation;
    mainNodes: NodeExpectation[];  // Main expression nodes
    withNodes?: Array<{            // With expression nodes
      name: string;
      nodes: NodeExpectation[];
    }>;
    finalContext?: Record<string, any>; // Expected context after with evaluations
  };
}

export interface NodeExpectation {
  type: string;
  code: string;
  value: any;
  dependencies?: string[];
}

export class TransformTestHelper {
  private transformer: BabelTransformer;
  
  constructor(options?: HelperOptions) {
    this.transformer = new BabelTransformer(options);
  }
  
  async runTestCase(testCase: TestCase): Promise<TestResult> {
    // Build full verification chain
    const chain = this.buildVerificationChain(testCase);
    
    // Transform the entire chain
    const transformed = await this.transformer.transformChain(chain);
    
    const results: InputResult[] = [];
    
    for (const input of testCase.inputs) {
      const result = await this.executeTransformed(transformed, input.context);
      const validation = this.validateChainResult(result, input.expected);
      
      results.push({
        input,
        actual: result,
        validation,
        passed: validation.success
      });
    }
    
    return {
      testCase,
      transformed,
      results,
      coverage: this.calculateCoverage(transformed)
    };
  }
  
  private buildVerificationChain(testCase: TestCase) {
    return {
      mainExpression: testCase.expression,
      withExpressions: testCase.withExpressions || [],
      location: this.generateMockLocation()
    };
  }
  
  private async executeTransformed(
    transformed: TransformedCode,
    context: Record<string, any>
  ): Promise<ChainExecutionResult> {
    // Execute transformed code with context
    // Capture all evaluation steps for main and with expressions
    const sandbox = this.createSandbox(context);
    const result = await this.runInSandbox(transformed.code, sandbox);
    
    return {
      mainResult: result.main,
      withResults: result.withResults,
      finalContext: result.context,
      verifyResult: result.verifyResult
    };
  }
  
  private validateChainResult(
    actual: ChainExecutionResult,
    expected: ExpectedResult
  ): ValidationResult {
    const validations = [];
    
    // Validate main expression
    validations.push(
      this.validateExpressionResult(actual.mainResult, expected.mainNodes, 'main')
    );
    
    // Validate each with expression
    if (expected.withNodes) {
      for (let i = 0; i < expected.withNodes.length; i++) {
        const withExpected = expected.withNodes[i];
        const withActual = actual.withResults[i];
        
        validations.push(
          this.validateExpressionResult(withActual, withExpected.nodes, `with:${withExpected.name}`)
        );
      }
    }
    
    // Validate final context
    if (expected.finalContext) {
      validations.push(
        this.validateContext(actual.finalContext, expected.finalContext)
      );
    }
    
    // Validate overall result
    validations.push(
      this.validateFinalResult(actual.verifyResult, expected.result)
    );
    
    return {
      success: validations.every(v => v.success),
      validations
    };
  }
}
```

#### 2. Create Expression Generators

```typescript
// packages/test-utils/src/expression-generator.ts
import fc from 'fast-check';

export const expressionGenerators = {
  identifier: () => fc.constantFrom('x', 'user', 'data', 'value'),
  
  literal: () => fc.oneof(
    fc.integer(),
    fc.string(),
    fc.boolean(),
    fc.constant(null),
    fc.constant(undefined)
  ),
  
  memberExpression: () => fc.tuple(
    expressionGenerators.identifier(),
    fc.constantFrom('name', 'value', 'data', 'prop')
  ).map(([obj, prop]) => `${obj}.${prop}`),
  
  binaryExpression: () => fc.tuple(
    expressionGenerators.simple(),
    fc.constantFrom('+', '-', '*', '/', '>', '<', '>=', '<=', '===', '!=='),
    expressionGenerators.simple()
  ).map(([left, op, right]) => `${left} ${op} ${right}`),
  
  // ... more generators
  
  complex: () => fc.oneof(
    expressionGenerators.memberExpression(),
    expressionGenerators.binaryExpression(),
    expressionGenerators.callExpression(),
    expressionGenerators.conditionalExpression()
  )
};

// Context generators for test inputs
export const contextGenerators = {
  simpleObject: () => fc.object({
    maxDepth: 2,
    key: fc.string({ minLength: 1, maxLength: 10 }),
    values: [fc.integer(), fc.string(), fc.boolean()]
  }),
  
  withContext: () => fc.record({
    user: fc.object(),
    data: fc.array(fc.anything()),
    config: fc.object()
  })
};
```

### Phase 2: Core Test Implementation (Week 2)

#### 3. Data-Driven Test Cases

```typescript
// packages/babel-plugin-test/src/cases/basic-verify.ts
export const basicVerifyTests: TestCase[] = [
  {
    name: "simple numeric comparison",
    expression: "x > 5",
    inputs: [
      {
        context: { x: 10 },
        expected: {
          result: true,
          mainNodes: [
            { type: "Identifier", code: "x", value: 10 },
            { type: "NumericLiteral", code: "5", value: 5 },
            { type: "BinaryExpression", code: "x > 5", value: true }
          ]
        }
      },
      {
        context: { x: 3 },
        expected: {
          result: false,
          mainNodes: [
            { type: "Identifier", code: "x", value: 3 },
            { type: "NumericLiteral", code: "5", value: 5 },
            { type: "BinaryExpression", code: "x > 5", value: false }
          ]
        }
      }
    ]
  }
];

// packages/babel-plugin-test/src/cases/with-expressions.ts
export const withExpressionTests: TestCase[] = [
  {
    name: "decomposed comparison with named parts",
    expression: "a > b",
    withExpressions: [
      { name: "a", expression: "user.age" },
      { name: "b", expression: "config.minAge" }
    ],
    inputs: [
      {
        context: {
          user: { age: 25 },
          config: { minAge: 18 }
        },
        expected: {
          result: true,
          mainNodes: [
            { type: "Identifier", code: "a", value: 25 },
            { type: "Identifier", code: "b", value: 18 },
            { type: "BinaryExpression", code: "a > b", value: true }
          ],
          withNodes: [
            {
              name: "a",
              nodes: [
                { type: "Identifier", code: "user", value: { age: 25 } },
                { type: "MemberExpression", code: "user.age", value: 25 }
              ]
            },
            {
              name: "b",
              nodes: [
                { type: "Identifier", code: "config", value: { minAge: 18 } },
                { type: "MemberExpression", code: "config.minAge", value: 18 }
              ]
            }
          ],
          finalContext: {
            a: 25,
            b: 18
          }
        }
      }
    ]
  },
  {
    name: "complex with expressions with method calls",
    expression: "userAge >= minAge",
    withExpressions: [
      { name: "userAge", expression: "getUser().profile.settings.age" },
      { name: "minAge", expression: "calculateMinAge(config)" }
    ],
    inputs: [
      {
        context: {
          getUser: () => ({
            profile: {
              settings: { age: 21 }
            }
          }),
          calculateMinAge: (cfg) => cfg.base + cfg.adjustment,
          config: { base: 18, adjustment: 3 }
        },
        expected: {
          result: true,
          mainNodes: [
            { type: "Identifier", code: "userAge", value: 21 },
            { type: "Identifier", code: "minAge", value: 21 },
            { type: "BinaryExpression", code: "userAge >= minAge", value: true }
          ],
          withNodes: [
            {
              name: "userAge",
              nodes: [
                { type: "Identifier", code: "getUser", value: "[Function: getUser]" },
                { type: "CallExpression", code: "getUser()", value: { profile: { settings: { age: 21 } } } },
                { type: "MemberExpression", code: "getUser().profile", value: { settings: { age: 21 } } },
                { type: "MemberExpression", code: "getUser().profile.settings", value: { age: 21 } },
                { type: "MemberExpression", code: "getUser().profile.settings.age", value: 21 }
              ]
            },
            {
              name: "minAge",
              nodes: [
                { type: "Identifier", code: "calculateMinAge", value: "[Function: calculateMinAge]" },
                { type: "Identifier", code: "config", value: { base: 18, adjustment: 3 } },
                { type: "CallExpression", code: "calculateMinAge(config)", value: 21 }
              ]
            }
          ],
          finalContext: {
            userAge: 21,
            minAge: 21
          }
        }
      }
    ]
  }
];
```

#### 4. Test Runner Setup

```typescript
// packages/babel-plugin-test/src/transform.test.ts
import { describe, test, expect } from 'vitest';
import { TransformTestHelper } from '@testy/test-utils';
import { loadTestCases } from './utils/test-loader';

describe('Expression Transformation', () => {
  const helper = new TransformTestHelper();
  const testCases = loadTestCases('./cases/**/*.ts');
  
  describe.each(testCases)('$category', ({ category, cases }) => {
    test.each(cases)('$name', async (testCase) => {
      const result = await helper.runTestCase(testCase);
      
      // Basic validation
      expect(result.results.every(r => r.passed)).toBe(true);
      
      for (const inputResult of result.results) {
        // Validate main expression
        expect(inputResult.actual.mainResult.result).toEqual(
          inputResult.input.expected.result
        );
        
        // Validate with expressions if present
        if (testCase.withExpressions) {
          expect(inputResult.actual.withResults).toHaveLength(
            testCase.withExpressions.length
          );
          
          // Check each with result
          testCase.withExpressions.forEach((withExpr, index) => {
            const withResult = inputResult.actual.withResults[index];
            expect(withResult.name).toBe(withExpr.name);
            
            // Verify context was built correctly
            expect(inputResult.actual.finalContext[withExpr.name]).toEqual(
              withResult.result
            );
          });
        }
        
        // Validate node structures
        validateNodeStructures(inputResult);
      }
    });
  });
});

function validateNodeStructures(inputResult) {
  const { actual, input } = inputResult;
  
  // Validate main expression nodes
  if (input.expected.mainNodes) {
    const actualMainNodes = extractNodesFromResult(actual.mainResult);
    validateNodes(actualMainNodes, input.expected.mainNodes, 'main');
  }
  
  // Validate with expression nodes
  if (input.expected.withNodes) {
    input.expected.withNodes.forEach((expectedWith, index) => {
      const actualWithResult = actual.withResults[index];
      const actualWithNodes = extractNodesFromResult(actualWithResult);
      validateNodes(actualWithNodes, expectedWith.nodes, `with:${expectedWith.name}`);
    });
  }
}

function validateNodes(actual, expected, context) {
  expect(actual.length).toBe(expected.length);
  
  actual.forEach((node, index) => {
    const expectedNode = expected[index];
    expect(node.type).toBe(expectedNode.type);
    expect(node.code).toBe(expectedNode.code);
    expect(node.value).toEqual(expectedNode.value);
  });
}
```

### Phase 3: Advanced Testing (Week 3)

#### 5. Error Case Testing

```typescript
// packages/babel-plugin-test/src/cases/error-cases.ts
export const errorCaseTests: TestCase[] = [
  {
    name: "error in with expression",
    expression: "userAge > minAge",
    withExpressions: [
      { name: "userAge", expression: "user.profile.age" },
      { name: "minAge", expression: "18" }
    ],
    inputs: [
      {
        context: { user: { profile: null } },
        expected: {
          result: undefined,
          error: {
            type: "TypeError",
            message: /Cannot read properties of null/,
            location: "with:userAge"
          },
          withNodes: [
            {
              name: "userAge",
              nodes: [
                { type: "Identifier", code: "user", value: { profile: null } },
                { type: "MemberExpression", code: "user.profile", value: null }
                // Execution stops here due to error
              ]
            }
          ]
        }
      }
    ]
  },
  {
    name: "error in main expression with valid with expressions",
    expression: "items[index].value > threshold",
    withExpressions: [
      { name: "index", expression: "calculateIndex()" },
      { name: "threshold", expression: "10" }
    ],
    inputs: [
      {
        context: {
          items: [],
          calculateIndex: () => 0
        },
        expected: {
          result: undefined,
          error: {
            type: "TypeError",
            message: /Cannot read properties of undefined/,
            location: "main"
          },
          mainNodes: [
            { type: "Identifier", code: "items", value: [] },
            { type: "Identifier", code: "index", value: 0 },
            { type: "MemberExpression", code: "items[index]", value: undefined }
            // Error occurs here
          ],
          withNodes: [
            {
              name: "index",
              nodes: [
                { type: "Identifier", code: "calculateIndex", value: "[Function: calculateIndex]" },
                { type: "CallExpression", code: "calculateIndex()", value: 0 }
              ]
            },
            {
              name: "threshold",
              nodes: [
                { type: "NumericLiteral", code: "10", value: 10 }
              ]
            }
          ],
          finalContext: {
            index: 0,
            threshold: 10
          }
        }
      }
    ]
  }
];
```

#### 6. Property-Based Testing

```typescript
// packages/babel-plugin-test/src/property-based.test.ts
import { test } from 'vitest';
import fc from 'fast-check';
import { expressionGenerators, contextGenerators } from '@testy/test-utils';
import { ExecutionHelper } from '@testy/test-utils';

test.prop([
  expressionGenerators.simple(),
  fc.array(
    fc.record({
      name: fc.string({ minLength: 1, maxLength: 10 }),
      expression: expressionGenerators.simple()
    }),
    { minLength: 0, maxLength: 3 }
  ),
  contextGenerators.simpleObject()
])('preserves semantics with with expressions', async (mainExpr, withExprs, context) => {
  const helper = new TransformTestHelper();
  
  // Build test case
  const testCase = {
    expression: mainExpr,
    withExpressions: withExprs,
    inputs: [{ context, expected: {} }]
  };
  
  // Transform the chain
  const transformed = await helper.transformChain(testCase);
  
  // Execute both original and transformed
  const originalResult = await ExecutionHelper.executeChainOriginal(testCase, context);
  const transformedResult = await ExecutionHelper.executeTransformed(transformed, context);
  
  // Verify semantic equivalence
  if (originalResult.error) {
    expect(transformedResult.error).toBeTruthy();
    expect(transformedResult.error.constructor.name).toBe(originalResult.error.constructor.name);
  } else {
    expect(transformedResult.verifyResult).toEqual(originalResult.result);
    
    // Verify context was built correctly
    for (const withExpr of withExprs) {
      expect(transformedResult.finalContext[withExpr.name]).toBeDefined();
    }
  }
});

test.prop([
  fc.nat({ max: 5 }).chain(depth => 
    expressionGenerators.nestedMemberExpression(depth)
  ),
  fc.context()
])('handles deeply nested with expressions', async (nestedExpr, context) => {
  const helper = new TransformTestHelper();
  
  const testCase = {
    expression: "value > 0",
    withExpressions: [
      { name: "value", expression: nestedExpr }
    ],
    inputs: [{ context, expected: {} }]
  };
  
  const result = await helper.runTestCase(testCase);
  
  // Verify proper nesting handling
  expect(result.transformed.metadata.withExpressions[0].expression.rootNode)
    .toHaveProperty('type');
});
```

### Phase 5: Complete Test Coverage (Week 5)

#### 9. Integration Testing for Verify Chains

```typescript
// packages/babel-plugin-test/src/integration/verify-chains.test.ts
describe('Verify Chain Integration', () => {
  test('transforms complete verify chain correctly', async () => {
    const source = `
      verify(userAge >= minAge)
        .with("userAge", user.profile.age)
        .with("minAge", config.requirements.minAge)
        .msg("User age verification failed");
    `;
    
    const result = await transformSource(source);
    
    // Verify structure
    expect(result.ast).toContainVerifyCall();
    expect(result.metadata).toHaveProperty('mainExpression');
    expect(result.metadata.withExpressions).toHaveLength(2);
    
    // Execute transformed code
    const context = {
      user: { profile: { age: 16 } },
      config: { requirements: { minAge: 18 } }
    };
    
    const execution = await executeTransformed(result.code, context);
    
    expect(execution.verifyResult).toBe(false);
    expect(execution.context).toEqual({
      userAge: 16,
      minAge: 18
    });
  });
  
  test('handles evaluation order correctly', async () => {
    const source = `
      verify(result)
        .with("result", computeResult())
        .with("computeResult", () => count++);
      
      let count = 0;
    `;
    
    const transformed = await transformSource(source);
    const execution = await executeTransformed(transformed.code);
    
    // Verify count was incremented exactly once
    expect(execution.context.result).toBe(0);
    expect(execution.evaluationOrder).toEqual([
      'with:computeResult',
      'with:result',
      'main:result'
    ]);
  });
});
```

#### 10. Execution Order Testing

```typescript
// packages/babel-plugin-test/src/cases/execution-order.ts
export const executionOrderTests: TestCase[] = [
  {
    name: "with expressions evaluate before main expression",
    expression: "a + b",
    withExpressions: [
      { name: "a", expression: "increment()" },
      { name: "b", expression: "increment()" }
    ],
    inputs: [
      {
        context: {
          counter: 0,
          increment: function() { return ++this.counter; }
        },
        expected: {
          result: 3, // 1 + 2
          withNodes: [
            {
              name: "a",
              nodes: [
                { type: "CallExpression", code: "increment()", value: 1 }
              ]
            },
            {
              name: "b",
              nodes: [
                { type: "CallExpression", code: "increment()", value: 2 }
              ]
            }
          ],
          mainNodes: [
            { type: "Identifier", code: "a", value: 1 },
            { type: "Identifier", code: "b", value: 2 },
            { type: "BinaryExpression", code: "a + b", value: 3 }
          ],
          finalContext: { a: 1, b: 2 }
        }
      }
    ]
  },
  {
    name: "with expressions can reference each other",
    expression: "c > 10",
    withExpressions: [
      { name: "a", expression: "5" },
      { name: "b", expression: "a * 2" },
      { name: "c", expression: "b + 1" }
    ],
    inputs: [
      {
        context: {},
        expected: {
          result: true, // 11 > 10
          withNodes: [
            {
              name: "a",
              nodes: [{ type: "NumericLiteral", code: "5", value: 5 }]
            },
            {
              name: "b",
              nodes: [
                { type: "Identifier", code: "a", value: 5 },
                { type: "NumericLiteral", code: "2", value: 2 },
                { type: "BinaryExpression", code: "a * 2", value: 10 }
              ]
            },
            {
              name: "c",
              nodes: [
                { type: "Identifier", code: "b", value: 10 },
                { type: "NumericLiteral", code: "1", value: 1 },
                { type: "BinaryExpression", code: "b + 1", value: 11 }
              ]
            }
          ],
          finalContext: { a: 5, b: 10, c: 11 }
        }
      }
    ]
  }
];
```

#### 11. Context Building Tests

```typescript
// packages/babel-plugin-test/src/cases/context-building.ts
export const contextBuildingTests: TestCase[] = [
  {
    name: "context isolation between with and main scope",
    expression: "typeof userAge === 'number'",
    withExpressions: [
      { name: "userAge", expression: "getAge()" }
    ],
    inputs: [
      {
        context: {
          getAge: () => 25,
          userAge: "not a number" // Should not affect with result
        },
        expected: {
          result: true,
          finalContext: {
            userAge: 25 // From with expression, not original context
          }
        }
      }
    ]
  },
  {
    name: "name conflicts handled correctly",
    expression: "value > originalValue",
    withExpressions: [
      { name: "value", expression: "transform(value)" },
      { name: "originalValue", expression: "value" }
    ],
    inputs: [
      {
        context: {
          value: 10,
          transform: (v) => v * 2
        },
        expected: {
          result: true, // 20 > 10
          finalContext: {
            value: 20,
            originalValue: 10
          }
        }
      }
    ]
  }
];
```

#### 10. Metadata Validation

```typescript
// packages/babel-plugin-test/src/integration/metadata.test.ts
describe('Transformation Metadata', () => {
  test('preserves source location information', async () => {
    const source = `
      function test() {
        verify(user.age > 18);
      }
    `;
    
    const result = await transform(source);
    const metadata = extractMetadata(result);
    
    expect(metadata.location).toEqual({
      start: { line: 3, column: 8 },
      end: { line: 3, column: 29 }
    });
  });
  
  test('maintains correct evaluation order', async () => {
    const result = await transformExpression('a.b() + c.d');
    const order = result.metadata.evaluationOrder;
    
    // Verify post-order traversal
    expect(order).toEqual([
      'identifier_a',
      'member_a_b',
      'call_a_b',
      'identifier_c',
      'member_c_d',
      'binary_plus'
    ]);
  });
  
  test('preserves source maps', async () => {
    const result = await transform(source, { sourceMaps: true });
    const sourceMap = result.map;
    
    expect(sourceMap).toBeDefined();
    expect(sourceMap.mappings).toBeTruthy();
    
    // Verify mappings are correct
    const consumer = await new SourceMapConsumer(sourceMap);
    const originalPosition = consumer.originalPositionFor({
      line: 5,
      column: 10
    });
    
    expect(originalPosition.line).toBe(3);
  });
});
```

#### 11. Runtime Testing

```typescript
// packages/babel-plugin-test/src/integration/runtime.test.ts
import { _testy_verify } from '@testy/runtime';

describe('Runtime Verification Function', () => {
  test('executes transformed code correctly', () => {
    const mockFn = vi.fn(() => ({
      values: { node_1: true },
      result: true
    }));
    
    const metadata = {
      source: "x === true",
      rootNode: { /* ... */ }
    };
    
    expect(() => {
      _testy_verify(mockFn, metadata);
    }).not.toThrow();
    
    expect(mockFn).toHaveBeenCalledOnce();
  });
  
  test('throws VerificationError on failure', () => {
    const mockFn = () => ({
      values: { node_1: 5, node_2: 10, node_3: false },
      result: false
    });
    
    expect(() => {
      _testy_verify(mockFn, mockMetadata);
    }).toThrow(VerificationError);
  });
  
  test('captures error location correctly', () => {
    const mockFn = () => {
      throw new TypeError("Cannot read property 'x' of null");
    };
    
    try {
      _testy_verify(mockFn, mockMetadata);
    } catch (error) {
      expect(error.errorNodeId).toBe('node_2');
      expect(error.message).toContain("Cannot read property 'x' of null");
    }
  });
});
```

#### 12. Performance Benchmarking

```typescript
// packages/babel-plugin-test/src/performance/benchmark.ts
import { bench, describe } from 'vitest';

describe('Transform Performance', () => {
  bench('simple expression', () => {
    transformExpression('x > 5');
  });
  
  bench('complex nested expression', () => {
    transformExpression('users.filter(u => u.active && u.age > 18).map(u => u.name).length > 0');
  });
  
  bench('large expression tree', () => {
    transformExpression(generateLargeExpression(50)); // 50 nodes
  });
});

// Performance requirements
const PERFORMANCE_THRESHOLDS = {
  simple: 1, // ms
  medium: 5, // ms
  complex: 20 // ms
};
```

#### 13. Debug Visualization

```typescript
// packages/test-utils/src/debug-helper.ts
export class DebugHelper {
  static visualizeTransformation(result: TransformResult) {
    console.log('=== Original Expression ===');
    console.log(result.original);
    
    console.log('\n=== Transformed Code ===');
    console.log(result.transformed);
    
    console.log('\n=== Expression Tree ===');
    this.printTree(result.metadata.rootNode);
    
    console.log('\n=== Evaluation Order ===');
    result.metadata.evaluationOrder.forEach((id, index) => {
      const node = this.findNode(result.metadata.rootNode, id);
      console.log(`${index + 1}. ${node.code} (${node.type})`);
    });
  }
  
  static generateMermaidDiagram(metadata: TransformMetadata): string {
    let mermaid = 'graph TD\n';
    
    function addNode(node: ExpressionNode) {
      mermaid += `  ${node.id}["${node.code}<br/>${node.type}"]\n`;
      
      for (const child of node.children) {
        mermaid += `  ${node.id} --> ${child.id}\n`;
        addNode(child);
      }
    }
    
    addNode(metadata.rootNode);
    return mermaid;
  }
  
  static compareExecutions(original: ExecutionTrace, transformed: ExecutionTrace) {
    console.log('=== Execution Comparison ===');
    
    const differences = [];
    for (let i = 0; i < Math.max(original.length, transformed.length); i++) {
      if (JSON.stringify(original[i]) !== JSON.stringify(transformed[i])) {
        differences.push({
          step: i,
          original: original[i],
          transformed: transformed[i]
        });
      }
    }
    
    if (differences.length === 0) {
      console.log('✓ Executions are identical');
    } else {
      console.log(`✗ Found ${differences.length} differences`);
      differences.forEach(diff => {
        console.log(`Step ${diff.step}:`);
        console.log(`  Original: ${JSON.stringify(diff.original)}`);
        console.log(`  Transformed: ${JSON.stringify(diff.transformed)}`);
      });
    }
  }
}
```

## Scripts and Configuration

### Package.json Scripts

```json
{
  "scripts": {
    "test": "turbo run test",
    "test:transform": "vitest run --project babel-plugin-test",
    "test:transform:watch": "vitest --project babel-plugin-test",
    "test:transform:coverage": "vitest run --project babel-plugin-test --coverage",
    "test:transform:ui": "vitest --project babel-plugin-test --ui",
    "benchmark": "vitest bench --project babel-plugin-test",
    "debug:transform": "node --inspect-brk ./node_modules/vitest/vitest.mjs --project babel-plugin-test"
  }
}
```

### Vitest Configuration

```typescript
// packages/babel-plugin-test/vitest.config.ts
import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    globals: true,
    environment: 'node',
    include: ['src/**/*.test.ts'],
    coverage: {
      provider: 'v8',
      reporter: ['text', 'json', 'html', 'lcov'],
      include: ['../babel-plugin/src/**/*.ts'],
      exclude: ['**/*.test.ts', '**/__tests__/**'],
      branches: 90,
      functions: 90,
      lines: 90,
      statements: 90
    },
    reporters: ['default', 'html'],
    outputFile: {
      html: './reports/test-results.html'
    }
  },
  benchmark: {
    include: ['src/performance/**/*.bench.ts']
  }
});
```

## Execution Helpers

```typescript
// packages/test-utils/src/execution-helper.ts
export class ExecutionHelper {
  static async executeOriginal(expression: string, context: Record<string, any>) {
    const fn = new Function(...Object.keys(context), `return ${expression}`);
    try {
      const result = fn(...Object.values(context));
      return { result, error: null };
    } catch (error) {
      return { result: null, error };
    }
  }
  
  static async executeChainOriginal(testCase: TestCase, context: Record<string, any>) {
    const finalContext = { ...context };
    
    // Execute with expressions in order
    if (testCase.withExpressions) {
      for (const withExpr of testCase.withExpressions) {
        try {
          const result = await this.executeOriginal(withExpr.expression, finalContext);
          if (result.error) {
            return { error: result.error, location: `with:${withExpr.name}` };
          }
          finalContext[withExpr.name] = result.result;
        } catch (error) {
          return { error, location: `with:${withExpr.name}` };
        }
      }
    }
    
    // Execute main expression with built context
    try {
      const mainResult = await this.executeOriginal(testCase.expression, finalContext);
      return {
        result: mainResult.result,
        error: mainResult.error,
        context: finalContext
      };
    } catch (error) {
      return { error, location: 'main' };
    }
  }
  
  static async executeTransformed(
    transformed: TransformedCode,
    context: Record<string, any>
  ) {
    // Create execution environment
    const sandbox = {
      ...context,
      _testy_verify: (fn: Function, metadata: any) => fn()
    };
    
    // Execute transformed code
    const fn = new Function(...Object.keys(sandbox), transformed.code);
    try {
      const result = fn(...Object.values(sandbox));
      return {
        mainResult: result.main,
        withResults: result.withResults,
        finalContext: result.context,
        verifyResult: result.verifyResult,
        error: null
      };
    } catch (error) {
      return { error, trace: [] };
    }
  }
  
  static buildExecutionTrace(executionResult: ChainExecutionResult) {
    const trace = [];
    
    // Add with expression traces
    if (executionResult.withResults) {
      executionResult.withResults.forEach((withResult, index) => {
        trace.push({
          type: 'with',
          name: withResult.name,
          steps: this.extractSteps(withResult),
          result: withResult.result
        });
      });
    }
    
    // Add main expression trace
    trace.push({
      type: 'main',
      steps: this.extractSteps(executionResult.mainResult),
      result: executionResult.mainResult.result
    });
    
    return trace;
  }
  
  private static extractSteps(expressionResult: any) {
    return Object.entries(expressionResult.values).map(([id, value]) => ({
      id,
      value,
      type: typeof value
    }));
  }
}
```

## Test Case Organization

### Directory Structure

```
packages/babel-plugin-test/src/cases/
├── primitives/
│   ├── literals.ts
│   ├── identifiers.ts
│   └── this-expression.ts
├── operators/
│   ├── binary.ts
│   ├── unary.ts
│   ├── logical.ts
│   └── assignment.ts
├── complex/
│   ├── member-chains.ts
│   ├── call-expressions.ts
│   ├── conditional.ts
│   └── destructuring.ts
├── with-expressions/
│   ├── basic-with.ts
│   ├── complex-with.ts
│   ├── nested-dependencies.ts
│   └── execution-order.ts
├── chains/
│   ├── verify-with-chains.ts
│   ├── context-building.ts
│   └── name-conflicts.ts
├── edge-cases/
│   ├── optional-chaining.ts
│   ├── nullish-coalescing.ts
│   ├── async-await.ts
│   └── generators.ts
└── error-scenarios/
    ├── runtime-errors.ts
    ├── type-errors.ts
    ├── with-errors.ts
    └── chain-errors.ts
```

### Test Case Format

```typescript
// Standard test case structure with with expressions
export const testCases: TestCase[] = [
  {
    name: "descriptive test name",
    expression: "main expression to verify",
    withExpressions: [
      { name: "varName", expression: "expression to evaluate" }
    ],
    inputs: [
      {
        context: { /* variables available */ },
        expected: {
          result: /* expected final value */,
          mainNodes: [
            /* expected main expression nodes */
          ],
          withNodes: [
            {
              name: "varName",
              nodes: [/* expected nodes for this with expression */]
            }
          ],
          finalContext: {
            /* expected context after with evaluations */
          }
        }
      }
    ]
  }
];
```

## Automation Strategy

### 1. Test Generation

```typescript
// Generate test cases from templates
function generateTestCases(template: TestTemplate): TestCase[] {
  const cases: TestCase[] = [];
  
  for (const operator of template.operators) {
    for (const [left, right] of template.operandPairs) {
      cases.push({
        name: `${operator} with ${left.type} and ${right.type}`,
        expression: `${left.expr} ${operator} ${right.expr}`,
        inputs: generateInputsForOperands(left, right, operator)
      });
    }
  }
  
  return cases;
}
```

### 2. Continuous Integration

```yaml
# .github/workflows/transform-tests.yml
name: Expression Transform Tests

on: [push, pull_request]

jobs:
  test:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v3
      - uses: pnpm/action-setup@v2
      - uses: actions/setup-node@v3
        with:
          node-version: '18'
          cache: 'pnpm'
      
      - run: pnpm install
      - run: pnpm test:transform
      - run: pnpm coverage:transform
      
      - uses: codecov/codecov-action@v3
        with:
          files: ./coverage/transform-coverage.json
```

## Development Milestones

### Milestone 1.1: Foundation (Week 1)
- [ ] Set up monorepo structure with pnpm and turborepo
- [ ] Create test-utils package with core testing framework
- [ ] Implement TransformTestHelper base functionality
- [ ] Add support for verification chains in test helper
- [ ] Set up vitest configuration across packages
- [ ] Create basic execution helpers for both original and transformed code

### Milestone 1.2: Core Tests (Week 2)
- [ ] Implement data-driven test framework
- [ ] Create test cases for basic expressions (literals, identifiers)
- [ ] Add test cases for simple with expressions
- [ ] Add semantic equivalence validation
- [ ] Implement context building tests
- [ ] Set up continuous integration pipeline

### Milestone 1.3: Comprehensive Coverage (Week 3)
- [ ] Add complex expression tests (member chains, calls, conditionals)
- [ ] Implement with expression chain tests
- [ ] Create execution order validation tests
- [ ] Implement error case testing framework
- [ ] Add property-based testing for expression combinations
- [ ] Test context isolation and name conflict resolution

### Milestone 1.4: Integration & Runtime (Week 4)
- [ ] Test complete verify().with() chains
- [ ] Implement runtime function testing
- [ ] Add metadata validation tests (source maps, location info)
- [ ] Test error location attribution
- [ ] Create performance benchmarking suite
- [ ] Integrate code coverage reporting

### Milestone 1.5: Polish & Documentation (Week 5)
- [ ] Create visual test reports (HTML/Markdown)
- [ ] Add debug visualization for verify chains
- [ ] Document testing patterns and best practices
- [ ] Optimize test execution performance
- [ ] Set up automated nightly test runs
- [ ] Create test case contribution guidelines

## Success Criteria

1. **Coverage Metrics**:
   - 100% of AST node types tested
   - 100% of operators tested
   - Full coverage of with() expression patterns
   - 95%+ line coverage of transform logic
   - 90%+ branch coverage of transform logic
   - All known edge cases covered

2. **Test Quality**:
   - All tests pass consistently
   - No flaky tests
   - Clear failure messages with debug visualization
   - Fast execution (< 30s for full suite)
   - Property-based tests find no semantic differences
   - Verify chains maintain correct execution order

3. **Maintainability**:
   - Easy to add new test cases (< 5 minutes per case)
   - Clear test organization and naming
   - Comprehensive documentation
   - Automated test generation for common patterns
   - Visual reports for test results
   - Clear separation of chain vs simple expression tests

4. **Performance**:
   - Simple expressions transform in < 1ms
   - Complex expressions transform in < 20ms
   - Verify chains with multiple with() calls < 30ms
   - Test suite completes in < 30 seconds
   - Memory usage stays under 500MB

## Conclusion

This testing strategy provides a solid foundation for Testy's expression transformation system. By focusing on data-driven, automated testing with comprehensive coverage, we ensure that the core transformation logic is reliable and maintainable. The phased implementation approach allows for incremental development while maintaining high quality standards throughout the process.