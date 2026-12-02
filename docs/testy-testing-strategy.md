# validation: Testing Strategy

This document outlines the testing approach for the validation system, organized by transformation phase.

## Test Organization

Tests are organized to match the transformation pipeline, with dependencies tested in order. Unit tests are co-located with their implementation files in the layered architecture (all test files match `src/**/*.test.ts`):

```
packages/core/src/tests/L1-types.test.ts             # Layer 1: core types

packages/babel-plugin/
├── src/
│   ├── layer2/                # Layer 2: DSL Parsing
│   │   ├── ast-finder.ts
│   │   ├── babel-to-testy-ast.ts
│   │   ├── call-matching.test.ts # Phase 1: exact module/function name matching
│   │   ├── dsl-parser.test.ts # Phase 1: TestyAST parsing tests
│   │   └── index.ts
│   ├── layer3/                # Layer 3: Expression Generation
│   │   ├── expr-generator.ts
│   │   ├── expr-generator.test.ts # Phase 2: Expression node generation tests
│   │   └── index.ts
│   ├── layer4/                # Layer 4: Target Builder
│   │   ├── error-handling.ts
│   │   ├── index.ts
│   │   ├── target-builder.ts
│   │   ├── target-builder.test.ts # Phase 3: TestyTarget assembly tests
│   │   └── target-validator.ts
│   ├── layer5/                # Layer 5: Script Generator
│   │   ├── plugin.ts
│   │   ├── build-errors.test.ts # Usage errors fail the build (code frame)
│   │   ├── testy-script-generator.ts
│   │   ├── testy-script-generator.test.ts # Phase 4: TestyScript generation tests
│   │   └── index.ts
│   └── utils/
│       └── transform-js-code.test.ts      # DSL module -> transformed module

packages/runtime/src/layer6/validation.test.ts       # Layer 6: runtime validation (hand-written TestyScripts)

packages/shared/src/config.test.ts, logger.test.ts, color-utils.test.ts   # Configuration, logging, colors
packages/test-utils/src/logger-spy.test.ts
packages/cli/src/transform.test.ts
packages/testy/src/index.test.ts
```

Cross-package integration tests live in the test-integration package:

```
packages/test-integration/
├── src/
│   ├── integration.test.ts         # Plugin transformation of fixture files
│   ├── end-to-end.test.ts          # Transform, execute, validate
│   ├── vm-execution.test.ts        # Execution of transformed code in vm.Script
│   ├── ast-finder.test.ts          # Testy call/binding detection
│   ├── context-arrow.test.ts       # ctx => ... expressions
│   ├── runtime-config.test.ts      # Modes, instance config, reporters, build-time erasure
│   ├── short-circuit.test.ts       # Short-circuit evaluation and "(not evaluated)" output
│   ├── regressions.test.ts         # Transform + runtime regression cases
│   ├── formatter/
│   │   ├── default-formatter-v2.test.ts  # DefaultFormatter output
│   │   └── graph-formatter-v2.test.ts    # GraphFormatter output, colors
│   ├── eval-transformed-code.ts    # Test helpers
│   ├── validation-testing.ts       # Test helpers
│   └── fixtures/
```

### Running Tests

Every package's `test` script is `vitest run` (single run; `test-fixtures` has no tests and no `test` script). Where defined, `test:watch` runs `vitest` in watch mode (core, shared, testy, test-utils, cli) and `test:coverage` runs `vitest run --coverage` (all test packages except cli; v8 provider).

```bash
pnpm test               # all packages via turbo (builds dependencies first)
pnpm test:coverage      # all packages with coverage
pnpm --filter @cmdr-dev/testy-babel-plugin test
pnpm --filter @cmdr-dev/testy-core test:watch
```

Color tests do not depend on a TTY: they set `overrideTestyConfig({ format: { colors: true } })` (always emit ANSI colors) or `colors: false`, since the default `'auto'` detection would disable colors when output is not a TTY (turbo, CI, pipes).

> The examples below illustrate the intended shape of each test phase; see the test files listed above for the actual tests.

## 1. TestyDSL Parser Tests

Tests for extracting TestyAST structures from a source Testy DSL:

```typescript
import { babelToTestyAST } from '../layer2/index.js';
import { findFirstCallExpression } from '@cmdr-dev/testy-test-utils';

describe('TestyDSL Parser', () => {
  it('extracts testy dsl', () => {
    const callPath = findFirstCallExpression(`testy(x > 5)`);
    const testyAST = babelToTestyAST(callPath!);
    
    expect(testyAST).toMatchObject({
      validation: {
        expression: 'x > 5'
      },
      with: []
    });
  });
  
  it('extracts message template', () => {
    const callPath = findFirstCallExpression(`testy(x > 5).msg('Value must be > 5')`);
    const testyAST = babelToTestyAST(callPath!);
    
    expect(testyAST?.msg?.template).toBe('Value must be > 5');
  });
  
  it('extracts with expressions', () => {
    const callPath = findFirstCallExpression(`
      testy(x > min)
        .with('min', config.minValue)
    `);
    const testyAST = babelToTestyAST(callPath!);
    
    expect(testyAST?.with).toMatchObject([
      { name: 'min', expression: 'config.minValue' }
    ]);
  });
  
  it('rejects calls without exactly one argument', () => {
    const callPath = findFirstCallExpression(`testy()`);
    // DslSyntaxError: "Invalid Testy call: expected exactly one argument ..."
    expect(() => babelToTestyAST(callPath!)).toThrow(/expected exactly one argument/);
  });
});
```

Deciding *whether* a call is a Testy call (imports, factories, configured patterns) is the job of `isTestyCall` / `findTestyCalls` in `ast-finder.ts`, tested in `test-integration/src/ast-finder.test.ts` against real Babel traversal (`parseSync` + `traverse`, since binding analysis needs real scopes); exact (never substring) module/function name matching is tested in `babel-plugin/src/layer2/call-matching.test.ts`. Usage errors such as a wrong argument count fail the build with a code frame (`layer5/build-errors.test.ts`).

## 2. Expression Node Generator Tests

Tests for generating expression nodes (evaluator functions are generated later, in Layer 5). Node IDs are assigned pre-order, starting at 1 for the root:

```typescript
describe('Expression Node Generator', () => {
  it('generates nodes for binary expressions', () => {
    const { nodes, rootId } = buildExpressionNodes('x > 5');
    
    // Check node structure
    expect(Object.keys(nodes)).toHaveLength(3);
    expect(rootId).toBe(1);
    expect(nodes[1].code).toBe('x > 5');
    expect(nodes[2].code).toBe('x');
    expect(nodes[3].code).toBe('5');
    
    // Check parent relationships
    expect(nodes[1].parent).toBe(null);
    expect(nodes[2].parent).toBe(1);
    expect(nodes[3].parent).toBe(1);
  });
  
  it('generates nodes for member expressions', () => {
    const { nodes } = buildExpressionNodes('user.profile.age');
    
    // Check node structure
    expect(Object.keys(nodes)).toHaveLength(3);
    expect(nodes[1].code).toBe('user.profile.age');
    expect(nodes[2].code).toBe('user.profile');
    expect(nodes[3].code).toBe('user');
    
    // Check parent relationships
    expect(nodes[1].parent).toBe(null);
    expect(nodes[2].parent).toBe(1);
    expect(nodes[3].parent).toBe(2);
  });
});
```

**Planned / not yet implemented**: async expression support (`await` in testy expressions) and constant folding (e.g. pre-computing `1 + 2`) are design goals without implementation or tests.

## 3. TestyTarget Builder Tests

Tests for assembling the final TestyTarget structure:

```typescript
describe('TestyTarget Builder', () => {
  it('assembles complete structure', () => {
    const testyAST = {
      validation: {
        expression: 'x > min',
        loc: [1, 7]
      },
      msg: {
        template: 'Value #{x} must be greater than #{min}',
        loc: [2, 3]
      },
      with: [
        { name: 'x', expression: 'x', loc: [3, 3] },
        { name: 'min', expression: 'config.minValue', loc: [4, 3] }
      ]
    };
    
    // compileTestyAST runs Layer 3 with a single ExprNodeGenerator (globally unique node IDs)
    // and then buildTestyTarget(testyAST, testyNodes, withNodes)
    const testyTarget = compileTestyAST(testyAST);
    
    // Targeted assertions
    expect(testyTarget.validation.code).toBe('x > min');
    expect(testyTarget.validation.loc).toEqual([1, 7]);
    expect(Object.keys(testyTarget.validation.nodes)).toHaveLength(3);
    
    expect(testyTarget.msg?.template)
      .toBe('Value #{x} must be greater than #{min}');
    
    expect(testyTarget.with[1].name).toBe('min');
    expect(testyTarget.with[1].code).toBe('config.minValue');
    expect(Object.keys(testyTarget.with[1].nodes)).toHaveLength(2);
    
    // Testy root nodes exist
    expect(Object.values(testyTarget.validation.nodes)
      .some(n => n.parent === null)).toBe(true);
    expect(Object.values(testyTarget.with[1].nodes)
      .some(n => n.parent === null)).toBe(true);
  });
  
  it('validates template variables', () => {
    const testyAST = {
      validation: { expression: 'x > 5', loc: [1, 1] },
      msg: { template: 'Value #{missing}', loc: [2, 1] },
      with: []
    };
    
    // ContextError (suppressErrors defaults to false)
    expect(() => compileTestyAST(testyAST))
      .toThrow(/Message template variable not found/);
  });
});
```

## 4. TestyScript Generator Tests

`babel-plugin/src/layer5/testy-script-generator.test.ts` converts hand-built `TestyTarget`s with `generateValidateCall()` / `targetToScriptAST()` and checks the generated Babel AST: the `testy`/`with`/`msg` properties, the `[parent, loc, eval]` node tuples, and that debug-only metadata (e.g. `nodeType`, `meta`, `absLoc`) is not emitted.

## 5. Runtime Validation Tests

Tests for runtime validation behavior. Unit tests in `runtime/src/layer6/validation.test.ts` call `__testy_validate()` with hand-written `TestyScript` objects; integration tests transform and execute real DSL code with the helpers from `test-integration/src/validation-testing.ts`:

```typescript
import { expectTransformEvalToSucceed, expectTransformEvalToThrowValidationError } from './validation-testing.js';

describe('Runtime Validation', () => {
  it('evaluates expressions correctly', () => {
    // Success case
    expectTransformEvalToSucceed(`const x = 10; testy(x > 5);`);
    
    // Failure case
    const error = expectTransformEvalToThrowValidationError(`const x = 3; testy(x > 5);`);
    expect(error).toBeInstanceOf(ValidationError);
  });
  
  it('handles business rule violations', () => {
    const error = expectTransformEvalToThrowValidationError(`
      const user = { age: 16 };
      const rules = { minimumAge: 18 };
      testy(user.age >= rules.minimumAge)
        .msg('User age #{age} must be at least #{minAge}')
        .with('age', user.age)
        .with('minAge', rules.minimumAge);
    `);
    
    // Check error message (template interpolated with with() values)
    expect(error.message).toBe('User age 16 must be at least 18');
    
    // Check context values
    expect(error.context).toEqual({
      age: 16,
      minAge: 18
    });
    
    // Per-node evaluation results (nodeId -> value) and the failed TestyScript
    expect(Object.keys(error.results).length).toBeGreaterThan(0);
    expect(error.failedTarget.testy.code).toBe('user.age >= rules.minimumAge');
  });

  it('wraps evaluation exceptions', () => {
    // Exceptions thrown while evaluating a node (e.g. property access on null)
    // are wrapped in NodeEvaluationError (an InternalError) and propagate,
    // including those in with() expressions (ContextEvaluationError only wraps
    // non-Testy errors, which node evaluation never lets through).
  });
});
```

Formatter tests (`test-integration/src/formatter/*.test.ts`) take the `ValidationError` from `expectTransformEvalToThrowValidationError()` and assert on `DefaultFormatter.format(error)` / `GraphFormatter.format(error)` output, using `stripAnsi` / `hasAnsiColors` from `@cmdr-dev/testy-test-utils` and `overrideTestyConfig({ format: { colors } })` / `resetConfig()` from `@cmdr-dev/testy-shared` to control coloring.

## Visual Debugging Support

For debugging complex expression trees. `expr-generator.test.ts` contains a local `visualizeNodes(nodes, rootId)` helper; a shared `visualizeExpressionTree` utility is **planned / not yet implemented**:

```typescript
describe('Visual Debugging', () => {
  it('visualizes expression tree', () => {
    const { nodes } = buildExpressionNodes('user.profile.age > config.minAge');
    const visualization = visualizeExpressionTree(nodes);
    
    // Tree structure should look like (pre-order IDs, root first):
    //  1:user.profile.age > config.minAge
    //  ├─ 2:user.profile.age
    //  │  └─ 3:user.profile
    //  │     └─ 4:user
    //  └─ 5:config.minAge
    //     └─ 6:config
    
    expect(visualization).toContain('user');
    expect(visualization).toContain('user.profile');
    expect(visualization).toContain('user.profile.age');
    expect(visualization).toContain('config.minAge');
  });
});
```

## Test Utilities

Test utilities that exist today:

- `@cmdr-dev/testy-test-utils`: `parseJavascript`, `findFirstCallExpression`, `findCallExpression`, `singleArgCallPredicate`, `testyCallPredicate`, `createLogSpies`, `withLogSpies`, `stripAnsi`, `hasAnsiColors`, `extractAnsiCodes`
- `babel-plugin/src/utils/test-helpers.ts`: `createExprNode()`
- `babel-plugin` `utils.transformJsCode(code, pluginOptions)`: transform a DSL module string into a module with `__testy_validate` calls
- `test-integration/src/eval-transformed-code.ts`: `evalTransformedJSCode`, `expectTransformedCodeToSucceed`, `expectTransformedCodeToThrow`
- `test-integration/src/validation-testing.ts`: `expectTransformEvalToSucceed`, `expectTransformEvalToThrowValidationError`
- `@cmdr-dev/testy-test-fixtures`: DSL source fixtures (`dsl/basic`, `dsl/context`, `dsl/errors`)

Proposed helpers (**not yet implemented**):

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
  
  // compileTestyAST keeps node IDs unique across testy() and with() expressions
  return compileTestyAST(TestyAST);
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
   - Global ID sequencing

3. TestyScript Generator: 100%
   - Tuple format
   - Evaluator generation

4. TestyTarget Builder: 100%
   - Input validation
   - Structure assembly
   - Template validation
   - Error handling

5. Runtime Layer: 100%
   - Expression evaluation
   - Context building
   - Error handling and formatting
   - Template substitution

These are targets, not enforced thresholds: no coverage thresholds are configured in the `vitest.config.ts` files.

## Logging in Tests

### Updated Approach (May 2025)

The logging system has been redesigned with a cleaner separation of concerns:

1. **Formatter/Writer Separation** (`packages/shared/src/logger.ts`): 
   - `LogFormatter`: Responsible for structuring log messages (default: `defaultFormatter`)
   - `LogWriter`: Responsible for outputting logs to their destination (default: `consoleWriter`)

2. **Test Verification**:
   - Tests now use Vitest's built-in `vi.spyOn` functionality to verify logging behavior
   - The `withLogSpies` utility function (from `@cmdr-dev/testy-test-utils`) provides a clean API for capturing and verifying logs:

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

Loggers default to the `warn` level, so debug/info output is silent in normal test runs. Run with `TESTY_LOG_LEVEL=debug` (or `info`) to see it, e.g. `TESTY_LOG_LEVEL=debug pnpm --filter @cmdr-dev/testy-babel-plugin test`.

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

**Planned / not yet implemented**: there is no CI configuration in the repository yet. The intended setup is:
- On every commit (unit tests)
- On pull requests (all tests, plus `pnpm lint`)
- Nightly (performance tests)

Coverage reports (`pnpm test:coverage`; text and html reporters, plus json in cli, runtime and testy) can be generated locally; tracking them over time is planned.
