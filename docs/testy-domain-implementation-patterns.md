# Testy Implementation Patterns

## Introduction

This document describes the implementation patterns, coding conventions, and best practices used in the Testy system. It provides guidelines for maintaining and extending the codebase, ensuring consistency and quality across the project.

## Coding Patterns

### Naming Conventions

Testy follows a consistent naming convention to ensure clarity and maintainability:

#### General Naming Guidelines

- Use **PascalCase** for class names, interfaces, and type aliases
- Use **camelCase** for variables, functions, and method names
- Use **UPPER_SNAKE_CASE** for constants and enum values
- Use **descriptive names** that clearly indicate the purpose of the entity
- Prefer **full words** over abbreviations unless the abbreviation is widely understood

#### Specific Naming Patterns

- **Error classes** end with `Error` (e.g., `ValidationError`, `NodeEvaluationError`)
- **Interface names** describe the entity they represent (e.g., `TestyTarget`, `ExprNode`)
- **Function names** start with a verb that describes the action (e.g., `buildExpressionNodes`, `compileTestyAST`)
- **Boolean variables and functions** start with `is`, `has`, or `should` (e.g., `isEnabled`, `hasErrors`)

#### Domain-Specific Terminology

Testy uses consistent terminology to describe domain concepts:

- **Validation** refers to the process of checking if an invariant holds true
- **Invariant** refers to a logical rule that must hold true
- **Expression** refers to a JavaScript expression that is evaluated
- **Context** refers to the environment in which expressions are evaluated
- **Target** (`TestyTarget`) refers to the complete build-time form of a validation rule
- **Script** (`TestyScript`) refers to the compact runtime form of a validation rule, passed to `__testy_validate`

### Module Organization

Testy is organized into a set of modules with clear responsibilities:

Source files of the pipeline packages live in layer folders (`packages/<pkg>/src/layerN/`) that match the layer numbers of the architecture.

#### Core Module

The core module (`@cmdr-dev/testy-core`, Layer 1, `src/layer1/`) provides the fundamental types and functions for the Testy system:

- **types.ts**: Core type definitions (`TestyAST`, `ExprNode`, `TestyTarget`, `TestyScript`, `TestyDSL`, `TestyConfig`, `Formatter`, `Reporter`)
- **errors.ts**: Error classes, `ErrorCodes` and type guards
- **constants.ts**: TestyScript tuple indices (`PARENT`, `LOC`, `EVAL`)
- **testy-dsl.ts**: `createTesty()`, the `TestyFunction` type and the untransformed-call fallback `testy()`
- **utils.ts**: Utility functions

#### Babel Plugin Module

The Babel plugin module (`@cmdr-dev/testy-babel-plugin`, Layers 2-5) provides the transformation pipeline:

- **layer2/ast-finder.ts**: Finds testy() call sites (`isTestyCall`, `findTestyCalls`); module patterns and function names match exactly (`matchesModulePattern`)
- **layer2/babel-to-testy-ast.ts**: Parses the TestyDSL call chain into a TestyAST (`babelToTestyAST`)
- **layer3/expr-generator.ts**: Generates expression nodes from JavaScript expressions (`ExprNodeGenerator`)
- **layer4/target-builder.ts**: Builds TestyTarget from TestyAST and expression nodes (`compileTestyAST`, `buildTestyTarget`), with **target-validator.ts** and **error-handling.ts**
- **layer5/testy-script-generator.ts**: Generates the TestyScript literal and `__testy_validate` call (`targetToScriptAST`, `generateValidateCall`)
- **layer5/plugin.ts**: The Babel plugin itself (adds `instance: <callee>`, erases `erased` instances at build time, turns usage errors into build errors with a code frame)
- **index.ts**: Main entry point for the Babel plugin (default export: the plugin)

#### Runtime Module

The runtime module (`@cmdr-dev/testy-runtime`, Layer 6, `src/layer6/`) provides runtime validation and error formatting:

- **validation.ts**: `__testy_validate` runtime validation
- **default-formatter.ts** / **graph-formatter.ts**: `DefaultFormatter` and `GraphFormatter`
- **reporters.ts**: `FailFastReporter`, `LogOnlyReporter` and `getDefaultReporter()`
- **format-utils.ts** / **stack-trace-utils.ts**: Shared formatting helpers
- **index.ts**: Main entry point (re-exports `__testy_validate`, the formatters and the reporters)

#### Shared Module

The shared module (`@cmdr-dev/testy-shared`) provides utilities used across the project:

- **logger.ts**: Logging utilities
- **config.ts** / **default-config.ts**: Unified configuration system and its defaults
- **color-utils.ts**: The `colors` helper used by formatters (honors `format.colors`)
- **index.ts**: Main entry point for the shared module

#### CLI Module

The CLI module (`@cmdr-dev/testy-cli`) runs the Babel plugin over files:

- **cli.ts**: Command definitions (`transform`, `config init`, `info`; `watch` is a placeholder, *planned / not yet implemented*)
- **transform.ts**: File transformation (`transformFile`, `transformFiles`)
- **config-generator.ts**: Configuration file generation

#### Test Utilities Module

The test utilities module (`@cmdr-dev/testy-test-utils`) provides utilities for testing:

- **babel-utils.ts**: Utilities for testing Babel transformations (`parseJavascript`, `findCallExpression`, ...)
- **logger-spy.ts**: Utilities for testing logging (`createLogSpies`, `withLogSpies`)
- **ansi-utils.ts**: Utilities for testing colored output (`stripAnsi`, `hasAnsiColors`, `extractAnsiCodes`)
- **index.ts**: Main entry point for the test utilities module

#### Main Module

The main module (`@cmdr-dev/testy`) provides the public API for the Testy system:

- **index.ts**: Main entry point for the Testy system (re-exports core, shared and runtime APIs)
- **defaults.ts**: The conventional `assert` and `testy` instances

### Interface Consistency

Testy maintains consistent interfaces across the codebase:

#### Function Signatures

Functions with similar purposes have similar signatures:

```typescript
// Transform functions follow a consistent pattern
function parseJavascript(js_source: string): BabelAST;               // test-utils
function babelToTestyAST(path: NodePath<CallExpression>): TestyAST;   // throws DslSyntaxError
function buildExpressionNodes(
  source: string,
  options?: { isContextArrow?: boolean }
): { nodes: ExprNodes; rootId: number };
function compileTestyAST(testyAST: TestyAST, suppressErrors?: boolean): TestyTarget;
function buildTestyTarget(
  testyAST: TestyAST,
  testyExprNodes: ExprNodes,
  withExprNodes: ExprNodes[],
  suppressErrors?: boolean
): TestyTarget;
function targetToScriptAST(testyTarget: TestyTarget): ObjectExpression;
function generateValidateCall(testyTarget: TestyTarget, testyTestyId: Identifier | null): CallExpression;
```

#### Error Constructors

Error constructors follow a consistent pattern:

```typescript
// The TestyError base constructor
constructor(
  message: string,
  code: ErrorCode,
  options: { cause?: unknown; details?: Record<string, any> } = {}
) {
  super(message, options);
  this.name = this.constructor.name;
  this.code = code;
  this.details = options?.details;
}

// Concrete subclasses fix their code and name
class NodeEvaluationError extends InternalError {
  constructor(message: string, options: TestyErrorOptions = {}) {
    super(message, ErrorCodes.NODE_EVALUATION_INTERNAL_ERROR, options);
    this.name = 'NodeEvaluationError';
  }
}
```

`ValidationError` is the exception: its constructor is `(message, failedTarget, context, results = {}, options = {})`.

#### Configuration Objects

Configuration objects follow a consistent pattern:

```typescript
// Configuration objects use a consistent structure
interface TestyConfig {
  name: string;
  enabled: boolean;
  formatter?: Formatter;   // used when a failure is reported (see Extension Points)
  reporter?: Reporter;     // called on failure instead of throwing (see Extension Points)
}
```

Global runtime and build settings (mode, `format.colors`, `format.formatter`, Babel binding patterns, CLI defaults) live in the unified configuration of `@cmdr-dev/testy-shared` (`UnifiedTestyConfig`, read with `getRuntimeConfig()`, `getBabelConfig()`, `getCliConfig()`; the runtime section is overridden with `overrideTestyConfig()` / `initTesty()`, while overriding the `babel` and `cli` sections is *planned / not yet implemented*). `createTesty()` keeps the given `formatter` / `reporter` on the instance's `config` and reads `enabled` live: an explicit `enabled` value (or getter) wins, otherwise `getInstanceConfig(name).enabled` decides, so environment changes made after the instance was created still apply.

## Extension Points

Testy provides several extension points for customizing its behavior:

### Custom Error Formatters

The `Formatter` interface allows for custom error message formatting. Built-in implementations are `DefaultFormatter` and `GraphFormatter` from `@cmdr-dev/testy-runtime`.

```typescript
interface Formatter {
  format(error: ValidationError): string;
}

// Example custom formatter
class HTMLFormatter implements Formatter {
  format(error: ValidationError): string {
    return `<div class="error">
      <h3>${error.message}</h3>
      <code>${error.failedTarget.testy.code}</code>
      <pre>${JSON.stringify(error.context, null, 2)}</pre>
    </div>`;
  }
}

// Usage: format a caught ValidationError
try {
  runCodeWithTestyChecks();
} catch (err) {
  if (err instanceof ValidationError) {
    console.error(new HTMLFormatter().format(err));
  }
}
```

A formatter can also be passed to `createTesty({ formatter })`. It is used automatically when a failure is *reported* (the instance has a `reporter`, or its mode is `report-fast`): `__testy_validate` formats the error with the instance `formatter`, else with `GraphFormatter` if the runtime setting `format.formatter` is `'graph'`, else with `DefaultFormatter`. In the default `fail-fast` mode the `ValidationError` is thrown unformatted, as in the example above.

### Custom Reporters

The `Reporter` interface allows for custom error reporting. Built-in implementations are `FailFastReporter` (log, then throw) and `LogOnlyReporter` (log and continue) from `@cmdr-dev/testy-runtime` (defined in `packages/runtime/src/layer6/reporters.ts`); `getDefaultReporter()` picks `LogOnlyReporter` when `NODE_ENV` is `production`/`prod`.

```typescript
interface Reporter {
  report(formattedMessage: string, error: ValidationError): void;
}

// Example custom reporter
class SlackReporter implements Reporter {
  private webhook: string;

  constructor(webhook: string) {
    this.webhook = webhook;
  }

  report(formattedMessage: string, error: ValidationError): void {
    // Send error to Slack
    fetch(this.webhook, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        text: `Error: ${error.message}`,
        attachments: [
          {
            title: "Details",
            text: formattedMessage
          }
        ]
      })
    }).catch(console.error);
  }
}

// Usage: called automatically on failure
const assert = createTesty({
  name: "assert",
  reporter: new SlackReporter("https://hooks.slack.com/services/...")
});
```

When an instance has a `reporter`, a failed check calls `reporter.report(formatter.format(error), error)` and `__testy_validate` returns `false`; execution continues unless the reporter throws. Without an instance reporter, mode `report-fast` uses `LogOnlyReporter`, and the default `fail-fast` mode throws the `ValidationError` without calling any reporter.

### Integration with Logging Systems

Testy logs through the shared logger. `getLogger(name, level?, formatter?, writer?)` creates a `Logger`; a custom `LogFormatter` and `LogWriter` can be passed per logger:

```typescript
import { getLogger, LogLevel, LogWriter } from "@cmdr-dev/testy-shared";

// Example custom writer
const customWriter: LogWriter = {
  write(formatted: string, level: LogLevel, meta?: Record<string, any>) {
    customLoggingSystem.log(level, formatted, meta);
  }
};

const logger = getLogger("my-module", LogLevel.INFO, undefined, customWriter);
```

Loggers created without an explicit level use `getDefaultLogLevel()`: the `TESTY_LOG_LEVEL` environment variable (`debug | info | warn | error`) if set, otherwise `warn`, so library internals stay quiet in consumer applications.

*Planned / not yet implemented*: a global logger factory (e.g. `setLoggerFactory`) to redirect the loggers Testy creates internally; today each package module creates its own logger with the default console writer.

### Custom Validation Rules

Testy can be extended with custom validation rules through the TestyDSL:

```typescript
// Example custom validation rule
function isEmail(value: string): boolean {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value);
}

// Usage
testy(isEmail(user.email))
  .msg("Invalid email address: #{email}")
  .with("email", user.email);
```

## Testing Approach

Testy follows a layered testing strategy to ensure quality and correctness:

### Layered Testing Strategy

Testy's testing strategy is organized into layers that correspond to the transformation pipeline. Unit tests live next to the code (`packages/babel-plugin/src/layerN/*.test.ts`, `packages/runtime/src/layer6/validation.test.ts`, `packages/core/src/tests/L1-types.test.ts`, plus tests in shared, test-utils, cli and testy); cross-package tests live in `@cmdr-dev/testy-test-integration`. All tests use Vitest.

#### Layer 1: Core Types and Utilities

Tests for the core types and utility functions:

```typescript
describe("L1: Core Types and Structures", () => {
  describe("TestyAST", () => {
    it("should create a valid TestyAST with required properties", () => {
      const testyAST: TestyAST = {
        validation: {
          expression: "x > 5",
          loc: [1, 10]
        },
        with: []
      };

      expect(testyAST).toBeDefined();
      expect(testyAST.validation.expression).toBe("x > 5");
      expect(testyAST.validation.loc).toEqual([1, 10]);
      expect(testyAST.with).toBeInstanceOf(Array);
    });
  });
});
```

#### Layer 2: DSL Parsing

Tests for parsing the TestyDSL from JavaScript source (`layer2/dsl-parser.test.ts`):

```typescript
describe("L2: Testy DSL Parser", () => {
  it("should parse a basic testy expression", () => {
    const source = `testy(x > 5)`;
    const path = findFirstCallExpression(source);   // @cmdr-dev/testy-test-utils
    const testyAST = babelToTestyAST(path!)!;

    expect(testyAST).toBeDefined();
    expect(testyAST.validation.expression).toBe("x > 5");
    expect(testyAST.with).toHaveLength(0);
  });
});
```

#### Layer 3: Expression Generation

Tests for generating expression nodes from JavaScript expressions (`layer3/expr-generator.test.ts`):

```typescript
describe("L3: Expression Node Generator", () => {
  it("should generate nodes for a simple expression", () => {
    const { nodes, rootId } = buildExpressionNodes("x > 5");

    expect(Object.keys(nodes).length).toBe(3);
    expect(rootId).toBe(1);
    expect(nodes[1].parent).toBeNull();
    expect(nodes[1].nodeType).toBe("BinaryExpression");
    expect(nodes[1].meta.operator).toBe(">");
    // Expression nodes carry no evaluators; those are generated in Layer 5
  });
});
```

#### Layer 4: Target Building

Tests for building TestyTarget from TestyAST and expression nodes (`layer4/target-builder.test.ts`):

```typescript
describe("L4: Testy Target Builder", () => {
  it("should build a target from AST and nodes", () => {
    const testyAST: TestyAST = {
      validation: {
        expression: "x > 5",
        loc: [1, 10]
      },
      with: []
    };

    const { nodes } = buildExpressionNodes("x > 5");
    const target = buildTestyTarget(testyAST, nodes, []);

    expect(target).toBeDefined();
    expect(target.validation.code).toBe("x > 5");
    expect(target.validation.nodes).toBe(nodes);
  });
});
```

#### Layer 5: Script Generation

Tests for converting a TestyTarget into the TestyScript Babel-AST and the `__testy_validate` call (`layer5/testy-script-generator.test.ts`):

```typescript
describe("L5: TestyScript Generator", () => {
  it("should generate a __testy_validate call", () => {
    const target = compileTestyAST(testyAST);
    const call = generateValidateCall(target, null);

    expect(call.type).toBe("CallExpression");
    expect(generate(call).code).toContain("__testy_validate(");
  });
});
```

#### Layer 6: Runtime Validation

Tests for the runtime validation system (`runtime/src/layer6/validation.test.ts`), using hand-written TestyScript fixtures:

```typescript
describe("Runtime Validation", () => {
  it("should validate a simple expression", () => {
    const script: TestyScript = {
      testy: {
        code: "x > 5",
        loc: [1, 1],
        nodes: {
          1: [null, null, (ctx, res) => res[2] > res[3]],
          2: [1, [0, 1], (ctx, res) => ctx.x],  // hand-written script: reads x from the context argument
          3: [1, [4, 1], (ctx, res) => 5]
        }
      },
      with: []
    };

    // Should pass
    expect(__testy_validate(script, { x: 10 })).toBe(true);

    // Should fail
    expect(() => __testy_validate(script, { x: 3 })).toThrow(ValidationError);
  });
});
```

### Test Fixtures

Testy uses test fixtures to provide consistent test data:

#### DSL Fixtures

Fixtures for testing the TestyDSL live in `@cmdr-dev/testy-test-fixtures` (`src/dsl/basic`, `src/dsl/context`, `src/dsl/errors`). Each module contains real DSL usage (functions calling a `createTesty()` instance) plus plain-data TestyAST-shaped samples:

```typescript
// test-fixtures/src/dsl/basic/simple.ts
export const basicTesty = createTesty({ name: 'testy', enabled: true });

export const numericValidation = () => {
  basicTesty(10 > 5);
};

export const simpleDSL = {
  basic: { expression: 'x > 5', loc: [1, 10] },
  // ...
};

// test-fixtures/src/dsl/context/with-vars.ts
export const messageWithContext = () => {
  varTesty(x > min)
    .msg("Value #{x} must be greater than #{min}")
    .with("x", x)
    .with("min", min);
};
```

#### End-to-End Helpers

`@cmdr-dev/testy-test-integration` transforms DSL source with the real Babel plugin, evaluates the result, and returns the thrown `ValidationError` (e.g. `expectTransformEvalToThrowValidationError(source)` in `validation-testing.ts`). The formatter tests (`src/formatter/*-v2.test.ts`) use it to produce real `ValidationError`s and print the formatted output.

### Verification Techniques

Testy uses several techniques to verify the correctness of its implementation:

#### Unit Testing

Unit tests for individual functions and classes:

```typescript
describe("formatMessage", () => {           // @cmdr-dev/testy-core utils
  it("should format a message with placeholders", () => {
    const template = "Value #{value} must be greater than #{min}";
    const context = { value: 3, min: 5 };
    const result = formatMessage(template, context);
    expect(result).toBe("Value 3 must be greater than 5");
  });
});
```

#### Integration Testing

Integration tests for the complete transformation pipeline (`@cmdr-dev/testy-test-integration`):

```typescript
describe("Integration", () => {
  it("should transform and validate a simple expression", () => {
    // Should pass
    expectTransformEvalToSucceed(`const x = 10; testy(x > 5);`);

    // Should fail
    const error = expectTransformEvalToThrowValidationError(
      `const x = 3; testy(x > 5).msg("x too small");`
    );
    expect(error.message).toBe("x too small");
  });
});
```

#### Snapshot Testing

*Planned / not yet used*: snapshot tests for complex objects:

```typescript
describe("Snapshots", () => {
  it("should generate consistent AST", () => {
    const path = findFirstCallExpression(`testy(x > 5)`);
    const testyAST = babelToTestyAST(path!);
    expect(testyAST).toMatchSnapshot();
  });
});
```

#### Property-Based Testing

*Planned / not yet used* (would require adding `fast-check`): property-based tests for invariants:

```typescript
describe("Properties", () => {
  it("should always find a root node", () => {
    fc.assert(
      fc.property(fc.array(fc.integer()), (nodeIds) => {
        // Create a tree of nodes
        const nodes: ExprNodes = {};
        for (let i = 0; i < nodeIds.length; i++) {
          const id = nodeIds[i];
          nodes[id] = {
            code: `node${id}`,
            parent: i === 0 ? null : nodeIds[i - 1],
            nodeType: "Identifier",
            meta: {}
          };
        }

        // There should always be a root node
        const rootId = findRootNode(nodes);
        return rootId !== null;
      })
    );
  });
});
```

## Best Practices

### Error Handling

Testy follows these best practices for error handling:

#### Error Classification

Errors are classified into two main categories:

- **User Errors**: Errors caused by incorrect usage of the Testy API
- **Internal Errors**: Errors caused by issues within the Testy system

This classification helps provide appropriate guidance to users and developers. `ValidationError` (a failed invariant) is in neither category; it extends `TestyError` directly.

#### Error Context

Errors include detailed context information to aid in debugging:

```typescript
throw new ValidationError(
  formatErrorMessage(testyScript, withContext),
  testyScript,     // failedTarget
  withContext,     // context
  allResults       // node ID -> intermediate value
);
```

#### Error Propagation

Errors are propagated up the call stack with appropriate wrapping:

```typescript
try {
  // Attempt an operation
} catch (err) {
  // Check if it's already a TestyError
  if (err instanceof TestyError) {
    throw err;
  }

  // Wrap other errors
  const error = err instanceof Error ? err : new Error(String(err));
  throw new NodeEvaluationError(
    `Failed to evaluate node ${id}`,
    {
      cause: error,
      details: { nodeId: id, originalError: error }
    }
  );
}
```

### Performance Optimization

Testy follows these best practices for performance optimization:

#### Result Caching

Results of expression evaluation are stored per node so each node is evaluated at most once. Evaluation is lazy and top-down: only the root node is evaluated directly, and evaluators read their children through `res[id]`, a `Proxy` that evaluates node `id` on first access and memoizes the value (simplified from `evaluateScriptNodesWithResults` in `packages/runtime/src/layer6/validation.ts`):

```typescript
const results: Record<number, any> = {};
const inProgress = new Set<number>();

const evaluateNode = (id: number): any => {
  if (id in results) return results[id];
  if (inProgress.has(id)) throw new BadValidationExpressionError(`Cyclic reference while evaluating node ${id}`);
  inProgress.add(id);
  try {
    return (results[id] = nodes[id][EVAL](context, lazyResults));
  } finally {
    inProgress.delete(id);
  }
};

// res[id] evaluates node id on demand
const lazyResults = new Proxy(results, {
  get: (target, key) =>
    typeof key === 'string' && /^\d+$/.test(key) ? evaluateNode(Number(key)) : Reflect.get(target, key)
});

evaluateNode(rootId);
return { result: results[rootId], results };
```

#### Build-Time Evaluator Generation

Evaluators are generated as plain JavaScript by the Babel plugin (Layer 5), so no parsing or `eval` happens at runtime:

```javascript
// testy(user.age >= minAge) becomes
1: [null, null, (ctx, res) => res[2] >= res[4]],
2: [1, [0, 8], (ctx, res) => res[3].age],
3: [2, [0, 4], (ctx, res) => user],
4: [1, [12, 6], (ctx, res) => minAge]
```

#### Lazy and Short-Circuit Evaluation

Because children are evaluated on access, the generated evaluators short-circuit exactly like JavaScript: `(ctx, res) => res[2] && res[3]` never reads `res[3]` when `res[2]` is falsy, and the same holds for `||`, `??` and the untaken branch of `a ? b : c` (`(ctx, res) => res[2] ? res[3] : res[4]`). Skipped operands and their sub-expressions are never evaluated and are absent from `results` (and from `error.results`), so a guard such as `user && user.name` with `user = null` fails with a normal `ValidationError`. The formatters show a skipped operand as `(not evaluated)`.

### Code Quality

Testy follows these best practices for code quality:

#### Type Safety

Testy uses TypeScript to ensure type safety:

```typescript
interface TestyTarget {
  validation: {
    code: string;
    loc: [number, number];
    nodes: ExprNodes;
    isContextArrow?: boolean;
  };
  msg?: {
    template: string;
    loc: [number, number];
  };
  with: Array<{
    name: string;
    code: string;
    loc: [number, number];
    nodes: ExprNodes;
    isContextArrow?: boolean;
  }>;
  throws?: {
    errorType: any;
    loc?: [number, number];
  };
  enabled?: boolean;
}
```

#### Immutability

Testy uses immutable data structures where appropriate:

```typescript
function buildWithContextAndResults(
  testyScript: TestyScript,
  outerContext: Record<string, any>
): { context: Record<string, any>; results: Record<number, any> } {
  // Create a new context object instead of modifying the input
  const context = { ...outerContext };

  // ... build the context ...

  return { context, results: allResults };
}
```

#### Pure Functions

Testy uses pure functions where possible:

```typescript
function formatMessage(
  template: string,
  context: Record<string, any>
): string {
  return template.replace(/#{([^}]+)}/g, (_, name) => {
    const value = context[name];
    return value !== undefined ? String(value) : `<${name}>`;
  });
}
```

## Conclusion

The implementation patterns of Testy provide a solid foundation for maintaining and extending the codebase. By following consistent naming conventions, module organization, and interface design, Testy ensures that the code is clear, maintainable, and extensible. The extension points allow for customization of error formatting, reporting, and logging, while the testing approach ensures that the code is correct and reliable.
