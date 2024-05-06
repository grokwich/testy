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
8. **Chain Grammar Compliance**: Enforce verification chain grammar rules
9. **Runtime Type Detection**: Validate runtime type-based method availability
10. **Evaluation Order**: Verify with() expressions evaluate top-to-bottom before verify()
11. **Variable Resolution**: Validate that with-context variables override scope variables

## Chain Grammar Rules

Testy enforces strict grammar rules for verification chains:

```
verify_chain = verify() -> msg()? -> with()* -> (type_method | satisfies())*
```

This means:
1. `verify()` must be the first call in any chain
2. `msg()` is optional but must immediately follow `verify()` if present
3. `with()` calls come after `msg()` (or directly after `verify()` if no `msg()`)
4. Type-specific methods or `satisfies()` come at the end
5. No interleaving of method types allowed

### Evaluation Order and Variable Resolution

The transformation system must ensure:
1. with() expressions are evaluated in order from top to bottom
2. verify() expression is evaluated last, after all with() expressions
3. Variables defined in with() statements override variables in closure scope
4. Later with() expressions can reference values from earlier ones

Example test case:
```typescript
// Test case verifying evaluation order and variable resolution
{
  name: "with context overrides scope variables",
  expression: "attempts <= maxRetries",
  withExpressions: [
    { name: "attempts", expression: "user.loginAttempts" },  // attempts = 2
    { name: "maxRetries", expression: "settings.maxRetries" }  // maxRetries = 3
  ],
  inputs: [
    {
      context: {
        attempts: 4,  // Scope variable (should be overridden)
        user: { loginAttempts: 2 },
        settings: { maxRetries: 3 }
      },
      expected: {
        result: true,  // 2 <= 3
        mainNodes: [
          { type: "Identifier", code: "attempts", value: 2 },  // From with context
          { type: "Identifier", code: "maxRetries", value: 3 }
        ]
      }
    }
  ]
}
```

## Testing Architecture

### Core Components

```
packages/
├── test-utils/               # Shared testing utilities
│   ├── src/
│   │   ├── transform-helper.ts    # Core test helper
│   │   ├── expression-generator.ts # Property test generators
│   │   ├── chain-validator.ts     # Chain grammar validation
│   │   ├── type-detection-helper.ts # Runtime type testing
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
│   │   ├── grammar/         # Chain grammar tests
│   │   ├── type-detection/  # Runtime type tests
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

### Phase 1: Foundation

#### 1. Create `test-utils` Package with Chain Validation

```typescript
// packages/test-utils/src/chain-validator.ts
export interface ChainValidationResult {
  valid: boolean;
  errors: string[];
  methodOrder: string[];
  runtimeTypeValidation?: {
    expectedType: string;
    actualType: string;
    availableMethods: string[];
  };
}

export function validateChainGrammar(chain: ParsedChain): ChainValidationResult {
  const errors: string[] = [];
  const methodOrder: string[] = [];

  // Must start with verify()
  if (!chain.verifyCall) {
    errors.push("Chain must start with verify()");
    return { valid: false, errors, methodOrder };
  }

  // Check method order compliance
  let state: 'verify' | 'msg' | 'with' | 'type' = 'verify';

  for (const call of chain.calls) {
    const methodName = call.callee.property.name;
    methodOrder.push(methodName);

    switch (state) {
      case 'verify':
        if (methodName === 'msg') {
          state = 'msg';
        } else if (methodName === 'with') {
          state = 'with';
        } else if (isTypeSpecificMethod(methodName) || methodName === 'satisfies') {
          state = 'type';
        } else {
          errors.push(`Invalid method '${methodName}' after verify()`);
        }
        break;

      case 'msg':
        if (methodName === 'with') {
          state = 'with';
        } else if (isTypeSpecificMethod(methodName) || methodName === 'satisfies') {
          state = 'type';
        } else {
          errors.push(`Invalid method '${methodName}' after msg()`);
        }
        break;

      case 'with':
        if (methodName === 'with') {
          // Stay in with state
        } else if (isTypeSpecificMethod(methodName) || methodName === 'satisfies') {
          state = 'type';
        } else {
          errors.push(`Invalid method '${methodName}' after with()`);
        }
        break;

      case 'type':
        if (!isTypeSpecificMethod(methodName) && methodName !== 'satisfies') {
          errors.push(`Invalid method '${methodName}' after type-specific methods`);
        }
        break;
    }
  }

  return {
    valid: errors.length === 0,
    errors,
    methodOrder
  };
}

function isTypeSpecificMethod(methodName: string): boolean {
  const typeSpecificMethods = [
    // String methods
    'matches', 'startsWith', 'endsWith', 'includes', 'length',
    // Array methods
    'contains', 'every', 'some',
    // Object methods
    'hasProperty', 'hasProperties',
    // Promise methods
    'resolves', 'rejects', 'eventually'
  ];

  return typeSpecificMethods.includes(methodName);
}

// packages/test-utils/src/transform-helper.ts
export interface TestCase {
  name: string;
  expression: string;
  withExpressions?: Array<{
    name: string;
    expression: string;
  }>;
  chainMethodCalls?: Array<{
    method: string;
    args: any[];
  }>;
  inputs: TestInput[];
  options?: TransformOptions;
  expectedGrammarValid?: boolean; // For testing invalid chains
}

export interface TestInput {
  context: Record<string, any>;
  expected: {
    result: any;
    error?: ErrorExpectation;
    mainNodes: NodeExpectation[];
    withNodes?: Array<{
      name: string;
      nodes: NodeExpectation[];
    }>;
    finalContext?: Record<string, any>;
    runtimeType?: string; // Expected runtime type
    availableMethods?: string[]; // Expected available methods
  };
}

export class TransformTestHelper {
  private transformer: BabelTransformer;
  private chainValidator: ChainValidator;

  constructor(options?: HelperOptions) {
    this.transformer = new BabelTransformer(options);
    this.chainValidator = new ChainValidator();
  }

  async runTestCase(testCase: TestCase): Promise<TestResult> {
    // Build full verification chain
    const chain = this.buildVerificationChain(testCase);

    // Validate chain grammar
    const grammarValidation = this.chainValidator.validateGrammar(chain);

    if (!grammarValidation.valid && testCase.expectedGrammarValid !== false) {
      throw new Error(`Invalid chain grammar: ${grammarValidation.errors.join(', ')}`);
    }

    // Transform the entire chain
    const transformed = await this.transformer.transformChain(chain);

    const results: InputResult[] = [];

    for (const input of testCase.inputs) {
      const result = await this.executeTransformed(transformed, input.context);
      const validation = this.validateChainResult(result, input.expected);

      // Validate runtime type and available methods
      if (input.expected.runtimeType) {
        const typeValidation = this.validateRuntimeType(
          result,
          input.expected.runtimeType,
          input.expected.availableMethods
        );
        validation.typeValidation = typeValidation;
      }

      results.push({
        input,
        actual: result,
        validation,
        passed: validation.success && (!validation.typeValidation || validation.typeValidation.valid)
      });
    }

    return {
      testCase,
      transformed,
      results,
      coverage: this.calculateCoverage(transformed),
      grammarValidation
    };
  }

  private validateRuntimeType(
    result: ChainExecutionResult,
    expectedType: string,
    expectedMethods?: string[]
  ): RuntimeTypeValidation {
    const actualType = this.detectRuntimeType(result.mainResult.result);
    const availableMethods = this.getAvailableMethodsForType(actualType);

    return {
      valid: actualType === expectedType &&
             (!expectedMethods || this.arrayEquals(availableMethods, expectedMethods)),
      expectedType,
      actualType,
      expectedMethods,
      availableMethods
    };
  }

  private detectRuntimeType(value: any): string {
    if (typeof value === 'string') return 'string';
    if (Array.isArray(value)) return 'array';
    if (value instanceof Promise) return 'promise';
    if (value !== null && typeof value === 'object') return 'object';
    return typeof value;
  }

  private getAvailableMethodsForType(type: string): string[] {
    switch (type) {
      case 'string':
        return ['matches', 'startsWith', 'endsWith', 'includes', 'length'];
      case 'array':
        return ['includes', 'length', 'contains', 'every', 'some'];
      case 'object':
        return ['hasProperty', 'hasProperties'];
      case 'promise':
        return ['resolves', 'rejects', 'eventually'];
      default:
        return [];
    }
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

  // Grammar-compliant chain generators
  validChain: () => {
    return fc.tuple(
      expressionGenerators.simple(), // verify expression
      fc.option(fc.string(), { nil: undefined }), // optional msg
      fc.array(
        fc.record({
          name: fc.string({ minLength: 1, maxLength: 10 }),
          expression: expressionGenerators.simple()
        }),
        { minLength: 0, maxLength: 3 }
      ), // with expressions
      fc.option(fc.constantFrom('satisfies', 'matches', 'includes'), { nil: undefined })
    ).map(([expr, msg, withs, typeMethods]) => {
      let chain = `verify(${expr})`;
      if (msg) chain += `.msg('${msg}')`;
      withs.forEach(w => {
        chain += `.with('${w.name}', ${w.expression})`;
      });
      if (typeMethods) {
        chain += `.${typeMethods}()`;
      }
      return chain;
    });
  },

  invalidChain: () => {
    // Generate chains that violate grammar rules
    return fc.oneof(
      // msg after with
      fc.tuple(
        expressionGenerators.simple(),
        fc.string(),
        fc.string()
      ).map(([expr, withName, msg]) =>
        `verify(${expr}).with('${withName}', 1).msg('${msg}')`
      ),

      // with after type methods
      fc.tuple(
        fc.string(),
        fc.string()
      ).map(([text, withName]) =>
        `verify('${text}').matches(/pattern/).with('${withName}', input)`
      ),

      // multiple msg
      fc.tuple(
        expressionGenerators.simple(),
        fc.string(),
        fc.string()
      ).map(([expr, msg1, msg2]) =>
        `verify(${expr}).msg('${msg1}').msg('${msg2}')`
      )
    );
  }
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

### Phase 2: Core Test Implementation

#### 3. Data-Driven Test Cases with Grammar Validation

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
          ],
          runtimeType: "boolean"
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
          ],
          runtimeType: "boolean"
        }
      }
    ]
  }
];

// packages/babel-plugin-test/src/cases/chain-grammar.ts
export const chainGrammarTests: TestCase[] = [
  {
    name: "valid chain with all components",
    expression: "userAge >= minAge",
    withExpressions: [
      { name: "userAge", expression: "user.profile.age" },
      { name: "minAge", expression: "config.minAge" }
    ],
    chainMethodCalls: [
      { method: "msg", args: ["Age verification failed"] },
      { method: "satisfies", args: ["isValid => isValid"] }
    ],
    expectedGrammarValid: true,
    inputs: [
      {
        context: {
          user: { profile: { age: 25 } },
          config: { minAge: 18 }
        },
        expected: {
          result: true,
          runtimeType: "boolean"
        }
      }
    ]
  },
  {
    name: "invalid chain - msg after with",
    expression: "value > 0",
    withExpressions: [
      { name: "value", expression: "computeValue()" }
    ],
    chainMethodCalls: [
      { method: "msg", args: ["Invalid"] }
    ],
    expectedGrammarValid: false,
    inputs: [] // Won't be executed due to grammar failure
  }
];

// packages/babel-plugin-test/src/cases/runtime-type-detection.ts
export const runtimeTypeDetectionTests: TestCase[] = [
  {
    name: "string runtime type detection",
    expression: "text",
    inputs: [
      {
        context: { text: "hello world" },
        expected: {
          result: "hello world",
          runtimeType: "string",
          availableMethods: ["matches", "startsWith", "endsWith", "includes", "length"]
        }
      }
    ]
  },
  {
    name: "array runtime type detection",
    expression: "items",
    inputs: [
      {
        context: { items: [1, 2, 3] },
        expected: {
          result: [1, 2, 3],
          runtimeType: "array",
          availableMethods: ["includes", "length", "contains", "every", "some"]
        }
      }
    ]
  },
  {
    name: "type-specific method on wrong type fails",
    expression: "value",
    chainMethodCalls: [
      { method: "matches", args: ["/pattern/"] }
    ],
    inputs: [
      {
        context: { value: 123 }, // Number, not string
        expected: {
          result: 123,
          runtimeType: "number",
          error: {
            type: "TypeError",
            message: /matches is not a function/
          }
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
          },
          runtimeType: "boolean"
        }
      }
    ]
  }
];
```

#### 4. Test Runner Setup with Grammar Validation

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

      // Grammar validation
      if (testCase.expectedGrammarValid !== undefined) {
        expect(result.grammarValidation.valid).toBe(testCase.expectedGrammarValid);
      }

      for (const inputResult of result.results) {
        // Validate main expression
        expect(inputResult.actual.mainResult.result).toEqual(
          inputResult.input.expected.result
        );

        // Validate runtime type detection
        if (inputResult.input.expected.runtimeType) {
          expect(inputResult.validation.typeValidation).toBeDefined();
          expect(inputResult.validation.typeValidation.actualType).toBe(
            inputResult.input.expected.runtimeType
          );
        }

        // Validate available methods
        if (inputResult.input.expected.availableMethods) {
          expect(inputResult.validation.typeValidation.availableMethods).toEqual(
            inputResult.input.expected.availableMethods
          );
        }

        // Validate with expressions if present
        if (testCase.withExpressions) {
          expect(inputResult.actual.withResults).toHaveLength(
            testCase.withExpressions.length
          );

          testCase.withExpressions.forEach((withExpr, index) => {
            const withResult = inputResult.actual.withResults[index];
            expect(withResult.name).toBe(withExpr.name);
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

// Grammar-specific tests
describe('Chain Grammar Validation', () => {
  const helper = new TransformTestHelper();

  test('enforces correct method order', () => {
    const invalidChains = [
      {
        code: "verify(x).with('x', 1).msg('failed')",
        error: /msg\(\) must come before with\(\)/
      },
      {
        code: "verify('text').matches(/pattern/).with('text', input)",
        error: /with\(\) must come before type-specific methods/
      },
      {
        code: "verify(x).msg('first').msg('second')",
        error: /Only one msg\(\) allowed/
      },
      {
        code: "verify(x).matches(/pattern/).with('x', 'text').includes('substring')",
        error: /with\(\) must come before type-specific methods/
      }
    ];

    for (const { code, error } of invalidChains) {
      expect(() => helper.transform(code)).toThrow(error);
    }
  });

  test('accepts valid chain orders', () => {
    const validChains = [
      "verify(x)",
      "verify(x).msg('failed')",
      "verify(x).with('x', 1)",
      "verify(x).msg('failed').with('x', 1)",
      "verify(x).with('x', 1).with('y', 2)",
      "verify(x).msg('failed').with('x', 1).satisfies(x => x > 0)",
      "verify('text').msg('failed').with('text', input).matches(/pattern/)"
    ];

    for (const chain of validChains) {
      expect(() => helper.transform(chain)).not.toThrow();
    }
  });
});

// Runtime type detection tests
describe('Runtime Type Detection', () => {
  const helper = new TransformTestHelper();

  test('detects string type and provides string methods', async () => {
    const testCase = {
      expression: "value",
      inputs: [
        {
          context: { value: "hello" },
          expected: {
            result: "hello",
            runtimeType: "string",
            availableMethods: ['matches', 'startsWith', 'endsWith', 'includes', 'length']
          }
        }
      ]
    };

    const result = await helper.runTestCase(testCase);
    expect(result.results[0].validation.typeValidation.actualType).toBe('string');
    expect(result.results[0].validation.typeValidation.availableMethods).toEqual(
      ['matches', 'startsWith', 'endsWith', 'includes', 'length']
    );
  });

  test('detects array type and provides array methods', async () => {
    const testCase = {
      expression: "value",
      inputs: [
        {
          context: { value: [1, 2, 3] },
          expected: {
            result: [1, 2, 3],
            runtimeType: "array",
            availableMethods: ['includes', 'length', 'contains', 'every', 'some']
          }
        }
      ]
    };

    const result = await helper.runTestCase(testCase);
    expect(result.results[0].validation.typeValidation.actualType).toBe('array');
    expect(result.results[0].validation.typeValidation.availableMethods).toEqual(
      ['includes', 'length', 'contains', 'every', 'some']
    );
  });

  test('prevents string methods on non-string values', async () => {
    const testCase = {
      expression: "value",
      chainMethodCalls: [
        { method: "matches", args: ["/pattern/"] }
      ],
      inputs: [
        {
          context: { value: 123 },
          expected: {
            result: 123,
            error: {
              type: "TypeError",
              message: /matches is not a function/
            }
          }
        }
      ]
    };

    const result = await helper.runTestCase(testCase);
    expect(result.results[0].validation.error).toBeDefined();
  });
});

// API signature tests
describe('API Signatures', () => {
  test('verify accepts any type', () => {
    const testCases = [
      { expression: "123", expected: { type: 'number' } },
      { expression: "'hello'", expected: { type: 'string' } },
      { expression: "[1,2,3]", expected: { type: 'array' } },
      { expression: "{}", expected: { type: 'object' } },
      { expression: "Promise.resolve()", expected: { type: 'promise' } }
    ];

    for (const testCase of testCases) {
      const result = transform(`verify(${testCase.expression})`);
      expect(result).toContain('any'); // Should use 'any' type
    }
  });

  test('with accepts any type', () => {
    const result = transform(`verify(x).with('a', complexExpression)`);
    expect(result).toContain('any'); // with() should accept 'any'
  });
});
```

### Phase 3: Advanced Testing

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
    name: "type-specific method on wrong runtime type",
    expression: "value",
    chainMethodCalls: [
      { method: "startsWith", args: ["prefix"] }
    ],
    inputs: [
      {
        context: { value: 42 },
        expected: {
          result: undefined,
          error: {
            type: "TypeError",
            message: /startsWith is not a function/,
            location: "method:startsWith"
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
  expressionGenerators.validChain(),
  contextGenerators.simpleObject()
])('preserves semantics for valid chains', async (chainCode, context) => {
  const helper = new TransformTestHelper();

  // Parse chain
  const parsedChain = parseChainCode(chainCode);

  // Transform the chain
  const transformed = await helper.transformChain(parsedChain);

  // Execute both original and transformed
  const originalResult = await ExecutionHelper.executeChainOriginal(parsedChain, context);
  const transformedResult = await ExecutionHelper.executeTransformed(transformed, context);

  // Verify semantic equivalence
  if (originalResult.error) {
    expect(transformedResult.error).toBeTruthy();
    expect(transformedResult.error.constructor.name).toBe(originalResult.error.constructor.name);
  } else {
    expect(transformedResult.verifyResult).toEqual(originalResult.result);
  }
});

test.prop([
  expressionGenerators.invalidChain()
])('rejects invalid chains', async (invalidChainCode) => {
  const helper = new TransformTestHelper();

  // Should throw on invalid grammar
  expect(() => {
    helper.transform(invalidChainCode);
  }).toThrow(/Invalid chain grammar/);
});

test.prop([
  fc.oneof(
    fc.string(),
    fc.integer(),
    fc.array(fc.anything()),
    fc.object()
  )
])('runtime type detection works for all value types', async (value) => {
  const helper = new TransformTestHelper();

  const testCase = {
    expression: "value",
    inputs: [{
      context: { value },
      expected: { result: value }
    }]
  };

  const result = await helper.runTestCase(testCase);
  const actualType = result.results[0].validation.typeValidation.actualType;

  // Verify type detection
  if (typeof value === 'string') {
    expect(actualType).toBe('string');
  } else if (Array.isArray(value)) {
    expect(actualType).toBe('array');
  } else if (value !== null && typeof value === 'object') {
    expect(actualType).toBe('object');
  } else {
    expect(actualType).toBe(typeof value);
  }
});
```

### Phase 5: Complete Test Coverage

#### 9. Integration Testing for Verify Chains

```typescript
// packages/babel-plugin-test/src/integration/verify-chains.test.ts
describe('Verify Chain Integration', () => {
  test('transforms complete verify chain correctly', async () => {
    const source = `
      verify(userAge >= minAge)
        .msg("User age verification failed")
        .with("userAge", user.profile.age)
        .with("minAge", config.requirements.minAge);
    `;

    const result = await transformSource(source);

    // Verify structure
    expect(result.ast).toContainVerifyCall();
    expect(result.metadata).toHaveProperty('mainExpression');
    expect(result.metadata.withExpressions).toHaveLength(2);

    // Grammar validation
    expect(result.grammarValidation.valid).toBe(true);
    expect(result.grammarValidation.methodOrder).toEqual([
      'verify', 'msg', 'with', 'with'
    ]);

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

  test('handles type-specific methods with runtime detection', async () => {
    const source = `
      verify(email)
        .with("email", user.contact.email)
        .matches(/^[^@]+@[^@]+$/);
    `;

    const contexts = [
      {
        user: { contact: { email: "test@example.com" } },
        shouldMatch: true
      },
      {
        user: { contact: { email: 123 } }, // Wrong type
        shouldThrow: true
      }
    ];

    for (const context of contexts) {
      const execution = await executeTransformed(source, context);

      if (context.shouldThrow) {
        expect(execution.error).toBeTruthy();
        expect(execution.error.message).toMatch(/matches is not a function/);
      } else {
        expect(execution.verifyResult).toBe(context.shouldMatch);
      }
    }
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
          finalContext: { a: 1, b: 2 },
          runtimeType: "number"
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
          },
          runtimeType: "boolean"
        }
      }
    ]
  }
];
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
├── chain-grammar/
│   ├── valid-chains.ts
│   ├── invalid-chains.ts
│   └── grammar-edge-cases.ts
├── runtime-type-detection/
│   ├── string-detection.ts
│   ├── array-detection.ts
│   ├── object-detection.ts
│   └── type-method-validation.ts
├── edge-cases/
│   ├── optional-chaining.ts
│   ├── nullish-coalescing.ts
│   ├── async-await.ts
│   └── generators.ts
└── error-scenarios/
    ├── runtime-errors.ts
    ├── type-errors.ts
    ├── grammar-errors.ts
    └── chain-errors.ts
```

## Development Milestones

### Milestone 1.1: Foundation
- [ ] Set up monorepo structure with pnpm and turborepo
- [ ] Create test-utils package with core testing framework
- [ ] Implement TransformTestHelper base functionality
- [ ] Add chain grammar validation utilities
- [ ] Add runtime type detection testing framework
- [ ] Set up vitest configuration across packages
- [ ] Create basic execution helpers for both original and transformed code

### Milestone 1.2: Core Tests
- [ ] Implement data-driven test framework
- [ ] Create test cases for basic expressions (literals, identifiers)
- [ ] Add test cases for simple with expressions
- [ ] Implement chain grammar validation tests
- [ ] Add runtime type detection tests
- [ ] Add semantic equivalence validation
- [ ] Implement context building tests
- [ ] Set up continuous integration pipeline

### Milestone 1.3: Comprehensive Coverage
- [ ] Add complex expression tests (member chains, calls, conditionals)
- [ ] Implement with expression chain tests
- [ ] Create execution order validation tests
- [ ] Add grammar compliance tests for all chain patterns
- [ ] Implement runtime type validation for all types
- [ ] Implement error case testing framework
- [ ] Add property-based testing for expression combinations
- [ ] Test context isolation and name conflict resolution

### Milestone 1.4: Integration & Runtime
- [ ] Test complete verify().with() chains
- [ ] Validate grammar compliance in full chains
- [ ] Test runtime type detection in complete chains
- [ ] Implement runtime function testing
- [ ] Add metadata validation tests (source maps, location info)
- [ ] Test error location attribution
- [ ] Create performance benchmarking suite
- [ ] Integrate code coverage reporting

### Milestone 1.5: Polish & Documentation
- [ ] Create visual test reports (HTML/Markdown)
- [ ] Add debug visualization for verify chains
- [ ] Document testing patterns and best practices
- [ ] Create chain grammar documentation
- [ ] Document runtime type detection behavior
- [ ] Optimize test execution performance
- [ ] Set up automated nightly test runs
- [ ] Create test case contribution guidelines

## Error Formatting

The error formatting system provides detailed, color-coded output to help developers understand verification failures:

### Color Scheme

```typescript
const colors = {
    error: chalk.red,      // Error messages
    warning: chalk.yellow, // Warning indicators
    success: chalk.green,  // Success indicators
    header: chalk.bold.blue, // verify/with headers
    code: chalk.cyan,      // Code snippets
    value: chalk.magenta,  // Evaluated values
    arrow: chalk.gray      // Flow arrows
};
```

### Message Templating

Error messages support variable interpolation using `#{variable}` syntax:

```typescript
verify(attempts <= settings.maxRetries)
  .msg("User has #{attempts} attempts (#{remaining} remaining) out of #{maxRetries} allowed")
  .with("attempts", user.profile.attempts)
  .with("remaining", settings.maxRetries - attempts)
  .with("maxRetries", settings.maxRetries);

// When attempts = 4, maxRetries = 3:
FAILED: "User has 4 attempts (-1 remaining) out of 3 allowed"

verify(attempts <= settings.maxRetries)
1. attempts → 4
2. settings → { maxRetries: 3 }
3. settings.maxRetries → 3
4. attempts <= settings.maxRetries → false  ⚠️

with("attempts", user.profile.attempts)
1. user → { profile: { attempts: 4 } }
2. user.profile → { attempts: 4 }
3. user.profile.attempts → 4

with("remaining", settings.maxRetries - attempts)
1. settings → { maxRetries: 3 }
2. settings.maxRetries → 3
3. attempts → 4
4. settings.maxRetries - attempts → -1

with("maxRetries", settings.maxRetries)
1. settings → { maxRetries: 3 }
2. settings.maxRetries → 3
```

### Visual Hierarchy

The error output is organized with clear visual hierarchy:
1. Error message with interpolated values (red)
2. Main verify expression (bold blue)
3. Evaluation steps with code (cyan) and values (magenta)
4. Warning indicators for false conditions (yellow)
5. With expressions in order of evaluation (bold blue)
6. Each with expression's evaluation steps

## Success Criteria

1. **Coverage Metrics**:
   - 100% of AST node types tested
   - 100% of operators tested
   - Full coverage of with() expression patterns
   - All chain grammar rules validated
   - All runtime type detection scenarios covered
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
   - Grammar violations properly detected
   - Runtime type mismatches properly handled

3. **Maintainability**:
   - Easy to add new test cases (< 5 minutes per case)
   - Clear test organization and naming
   - Comprehensive documentation
   - Automated test generation for common patterns
   - Visual reports for test results
   - Clear separation of chain vs simple expression tests
   - Grammar validation utilities reusable

4. **Performance**:
   - Simple expressions transform in < 1ms
   - Complex expressions transform in < 20ms
   - Verify chains with multiple with() calls < 30ms
   - Grammar validation < 1ms
   - Runtime type detection < 0.5ms
   - Test suite completes in < 30 seconds
   - Memory usage stays under 500MB

## Conclusion

This testing strategy provides a solid foundation for Testy's expression transformation system. By focusing on data-driven, automated testing with comprehensive coverage of grammar rules, runtime type detection, and semantic preservation, we ensure that the core transformation logic is reliable and maintainable. The phased implementation approach allows for incremental development while maintaining high quality standards throughout the process.
