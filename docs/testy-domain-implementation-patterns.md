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
- **Function names** start with a verb that describes the action (e.g., `buildExpressionNodes`, `evaluateNode`)
- **Boolean variables and functions** start with `is`, `has`, or `should` (e.g., `isEnabled`, `hasErrors`)

#### Domain-Specific Terminology

Testy uses consistent terminology to describe domain concepts:

- **Validation** refers to the process of checking if an invariant holds true
- **Invariant** refers to a logical rule that must hold true
- **Expression** refers to a JavaScript expression that is evaluated
- **Context** refers to the environment in which expressions are evaluated
- **Target** refers to the runtime form of a validation rule

### Module Organization

Testy is organized into a set of modules with clear responsibilities:

#### Core Module

The core module (`@cmdr-dev/testy-core`) provides the fundamental types and functions for the Testy system:

- **types.ts**: Core type definitions
- **errors.ts**: Error classes and utilities
- **validation.ts**: Runtime validation system
- **utils.ts**: Utility functions

#### Babel Plugin Module

The Babel plugin module (`@cmdr-dev/testy-babel-plugin`) provides the transformation pipeline:

- **dsl-parser.ts**: Parses the TestyDSL from JavaScript source
- **expr-generator.ts**: Generates expression nodes from JavaScript expressions
- **target-builder.ts**: Builds TestyTarget from TestyAST and expression nodes
- **index.ts**: Main entry point for the Babel plugin

#### Shared Module

The shared module (`@cmdr-dev/testy-shared`) provides utilities used across the project:

- **logger.ts**: Logging utilities
- **index.ts**: Main entry point for the shared module

#### Test Utilities Module

The test utilities module (`@cmdr-dev/testy-test-utils`) provides utilities for testing:

- **babel-utils.ts**: Utilities for testing Babel transformations
- **logger-utils.ts**: Utilities for testing logging
- **index.ts**: Main entry point for the test utilities module

#### Main Module

The main module (`@cmdr-dev/testy`) provides the public API for the Testy system:

- **index.ts**: Main entry point for the Testy system

### Interface Consistency

Testy maintains consistent interfaces across the codebase:

#### Function Signatures

Functions with similar purposes have similar signatures:

```typescript
// Transform functions follow a consistent pattern
function parseJavascript(js_source: string): BabelAST;
function parseTestyDSL(ast: BabelAST): TestyAST;
function buildExpressionNodes(js_source: string): ExprNodes;
function buildTestyTarget(
  testyAST: TestyAST,
  testyExprNodes: ExprNodes,
  withExprNodes: ExprNodes[]
): TestyTarget;
```

#### Error Constructors

Error constructors follow a consistent pattern:

```typescript
// All error constructors follow the same pattern
constructor(
  message: string,
  code: string,
  options?: { cause?: unknown; details?: Record<string, any> }
) {
  super(message, options);
  this.name = this.constructor.name;
  this.code = code;
  this.details = options?.details;
}
```

#### Configuration Objects

Configuration objects follow a consistent pattern:

```typescript
// Configuration objects use a consistent structure
interface TestyConfig {
  name: string;
  enabled: boolean;
  formatter?: Formatter;
  reporter?: Reporter;
}
```

## Extension Points

Testy provides several extension points for customizing its behavior:

### Custom Error Formatters

The `Formatter` interface allows for custom error message formatting:

```typescript
interface Formatter {
  format(error: Error): string;
}

// Example custom formatter
class HTMLFormatter implements Formatter {
  format(error: Error): string {
    if (error instanceof ValidationError) {
      return `<div class="error">
        <h3>${error.message}</h3>
        <pre>${JSON.stringify(error.details, null, 2)}</pre>
      </div>`;
    }
    return `<div class="error">${error.message}</div>`;
  }
}

// Usage
const testy = createTesty({
  name: "myTesty",
  enabled: true,
  formatter: new HTMLFormatter()
});
```

### Custom Reporters

The `Reporter` interface allows for custom error reporting:

```typescript
interface Reporter {
  report(error: Error): void;
}

// Example custom reporter
class SlackReporter implements Reporter {
  private webhook: string;

  constructor(webhook: string) {
    this.webhook = webhook;
  }

  report(error: Error): void {
    // Send error to Slack
    fetch(this.webhook, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        text: `Error: ${error.message}`,
        attachments: [
          {
            title: "Details",
            text: JSON.stringify(
              error instanceof TestyError ? error.details : {},
              null,
              2
            )
          }
        ]
      })
    }).catch(console.error);
  }
}

// Usage
const testy = createTesty({
  name: "myTesty",
  enabled: true,
  reporter: new SlackReporter("https://hooks.slack.com/services/...")
});
```

### Integration with Logging Systems

Testy can be integrated with custom logging systems through the shared logger:

```typescript
import { setLoggerFactory } from "@cmdr-dev/testy-shared";

// Example custom logger factory
function createCustomLogger(name: string): Logger {
  return {
    debug: (message: string, ...args: any[]) => {
      customLoggingSystem.log("debug", name, message, ...args);
    },
    info: (message: string, ...args: any[]) => {
      customLoggingSystem.log("info", name, message, ...args);
    },
    warn: (message: string, ...args: any[]) => {
      customLoggingSystem.log("warn", name, message, ...args);
    },
    error: (message: string, ...args: any[]) => {
      customLoggingSystem.log("error", name, message, ...args);
    }
  };
}

// Set the custom logger factory
setLoggerFactory(createCustomLogger);
```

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

Testy's testing strategy is organized into layers that correspond to the transformation pipeline:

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

Tests for parsing the TestyDSL from JavaScript source:

```typescript
describe("L2: Testy DSL Parser", () => {
  it("should parse a basic testy expression", () => {
    const source = `testy(x > 5)`;
    const ast = parseJavascript(source);
    const testyAST = parseTestyDSL(ast);

    expect(testyAST).toBeDefined();
    expect(testyAST.validation.expression).toBe("x > 5");
    expect(testyAST.with).toHaveLength(0);
  });
});
```

#### Layer 3: Expression Generation

Tests for generating expression nodes from JavaScript expressions:

```typescript
describe("L3: Expression Node Generator", () => {
  it("should generate nodes for a simple expression", () => {
    const source = "x > 5";
    const nodes = buildExpressionNodes(source);

    expect(nodes).toBeDefined();
    expect(Object.keys(nodes).length).toBeGreaterThan(0);

    // Find the root node
    const rootId = Object.entries(nodes).find(
      ([_, node]) => node.parent === null
    )?.[0];
    expect(rootId).toBeDefined();

    // Evaluate the expression
    const context = { x: 10 };
    const result = evaluateExpression(nodes, context);
    expect(result).toBe(true);
  });
});
```

#### Layer 4: Target Building

Tests for building TestyTarget from TestyAST and expression nodes:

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

    const nodes = buildExpressionNodes("x > 5");
    const target = buildTestyTarget(testyAST, nodes, []);

    expect(target).toBeDefined();
    expect(target.validation.code).toBe("x > 5");
    expect(target.validation.nodes).toBe(nodes);
  });
});
```

#### Layer 5: Runtime Validation

Tests for the runtime validation system:

```typescript
describe("L5: Runtime Validation", () => {
  it("should validate a simple expression", () => {
    const testyAST: TestyAST = {
      validation: {
        expression: "x > 5",
        loc: [1, 10]
      },
      with: []
    };

    const nodes = buildExpressionNodes("x > 5");
    const target = buildTestyTarget(testyAST, nodes, []);

    // Should pass
    expect(__testy_validate(target, { x: 10 })).toBe(true);

    // Should fail
    expect(() => __testy_validate(target, { x: 3 })).toThrow(ValidationError);
  });
});
```

### Test Fixtures

Testy uses test fixtures to provide consistent test data:

#### DSL Fixtures

Fixtures for testing the TestyDSL:

```typescript
// test-fixtures/src/dsl/basic/simple.ts
export const simple = `
  testy(x > 5);
`;

// test-fixtures/src/dsl/basic/with-msg.ts
export const withMsg = `
  testy(x > 5)
    .msg("Value must be greater than 5");
`;

// test-fixtures/src/dsl/context/with-vars.ts
export const withVars = `
  testy(value > min)
    .msg("Value #{value} must be greater than #{min}")
    .with("value", x)
    .with("min", 5);
`;
```

#### AST Fixtures

Fixtures for testing the TestyAST:

```typescript
// test-fixtures/src/ast/basic/simple.ts
export const simple: TestyAST = {
  validation: {
    expression: "x > 5",
    loc: [1, 10]
  },
  with: []
};

// test-fixtures/src/ast/basic/with-msg.ts
export const withMsg: TestyAST = {
  validation: {
    expression: "x > 5",
    loc: [1, 10]
  },
  msg: {
    template: "Value must be greater than 5",
    loc: [2, 5]
  },
  with: []
};
```

### Verification Techniques

Testy uses several techniques to verify the correctness of its implementation:

#### Unit Testing

Unit tests for individual functions and classes:

```typescript
describe("formatMessage", () => {
  it("should format a message with placeholders", () => {
    const template = "Value #{value} must be greater than #{min}";
    const context = { value: 3, min: 5 };
    const result = formatMessage(template, context);
    expect(result).toBe("Value 3 must be greater than 5");
  });
});
```

#### Integration Testing

Integration tests for the complete transformation pipeline:

```typescript
describe("Integration", () => {
  it("should transform and validate a simple expression", () => {
    const source = `testy(x > 5)`;
    const ast = parseJavascript(source);
    const testyAST = parseTestyDSL(ast);
    const nodes = buildExpressionNodes(testyAST.validation.expression);
    const target = buildTestyTarget(testyAST, nodes, []);

    // Should pass
    expect(__testy_validate(target, { x: 10 })).toBe(true);

    // Should fail
    expect(() => __testy_validate(target, { x: 3 })).toThrow(ValidationError);
  });
});
```

#### Snapshot Testing

Snapshot tests for complex objects:

```typescript
describe("Snapshots", () => {
  it("should generate consistent AST", () => {
    const source = `testy(x > 5)`;
    const ast = parseJavascript(source);
    const testyAST = parseTestyDSL(ast);
    expect(testyAST).toMatchSnapshot();
  });
});
```

#### Property-Based Testing

Property-based tests for invariants:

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
            eval: () => null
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

This classification helps provide appropriate guidance to users and developers.

#### Error Context

Errors include detailed context information to aid in debugging:

```typescript
throw new ValidationError(
  formatErrorMessage(testyTarget, withContext),
  testyTarget,
  {
    details: {
      context: withContext
    }
  }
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
    `Failed to evaluate node: ${error.message}`,
    {
      cause: error,
      details: { nodeId, code, error }
    }
  );
}
```

### Performance Optimization

Testy follows these best practices for performance optimization:

#### Result Caching

Results of expression evaluation are cached to avoid redundant computation:

```typescript
function evaluateNode(
  nodeId: number,
  nodes: Record<number, ExprNode>,
  context: Record<string, any>,
  results: Record<number, any>
): any {
  // Return cached result if available
  if (nodeId in results) {
    return results[nodeId];
  }

  // ... evaluate the node ...

  // Cache the result
  results[nodeId] = result;
  return result;
}
```

#### Lazy Evaluation

Expressions are only evaluated when needed:

```typescript
function evaluateExpression(
  nodes: Record<number, ExprNode>,
  context: Record<string, any>
): any {
  // Find the root node
  const rootId = findRootNode(nodes);

  // Only evaluate from the root
  return evaluateNode(rootId, nodes, context, {});
}
```

#### Short-Circuit Evaluation

Logical operations use short-circuit evaluation to avoid unnecessary computation:

```typescript
function createLogicalEvaluator(
  code: string,
  nodeId: number,
  nodes: Record<number, ExprNode>
): (ctx: any, res: Record<number, any>) => any {
  return (ctx, res) => {
    // Find child nodes
    const childIds = Object.entries(nodes)
      .filter(([_, entry]) => entry.parent === nodeId)
      .map(([id]) => Number(id));

    if (childIds.length === 2) {
      const [leftId, rightId] = childIds;
      const operator = code.includes("&&") ? "&&" : "||";

      // Short-circuit evaluation
      if (operator === "&&") {
        const leftResult = evaluateNode(leftId, nodes, ctx, res);
        if (!leftResult) {
          return false; // Short-circuit
        }
        return evaluateNode(rightId, nodes, ctx, res);
      } else {
        const leftResult = evaluateNode(leftId, nodes, ctx, res);
        if (leftResult) {
          return true; // Short-circuit
        }
        return evaluateNode(rightId, nodes, ctx, res);
      }
    }

    // Fallback to full evaluation
    return evaluateExpression(code, ctx, res);
  };
}
```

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
function buildWithContext(
  testyTarget: TestyTarget,
  outerContext: Record<string, any>
): Record<string, any> {
  // Create a new context object instead of modifying the input
  const context = { ...outerContext };

  // ... build the context ...

  return context;
}
```

#### Pure Functions

Testy uses pure functions where possible:

```typescript
function formatMessage(
  template: string,
  context: Record<string, any>
): string {
  return template.replace(
    /#{([^}]+)}/g,
    (_, name) => String(context[name] ?? `<missing: ${name}>`)
  );
}
```

## Conclusion

The implementation patterns of Testy provide a solid foundation for maintaining and extending the codebase. By following consistent naming conventions, module organization, and interface design, Testy ensures that the code is clear, maintainable, and extensible. The extension points allow for customization of error formatting, reporting, and logging, while the testing approach ensures that the code is correct and reliable.
