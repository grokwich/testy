# validation: Testy Target Builder

## Overview

The testy target builder (Layer 4, `packages/babel-plugin/src/layer4/`) combines a TestyAST with expression nodes to produce the final TestyTarget structure. It is the last step that works on plain data; the script generator (Layer 5) then serializes the TestyTarget into the `__testy_validate(<TestyScript>)` call that is evaluated at runtime.

Files:

- `target-builder.ts`: `compileTestyAST()`, `buildTestyTarget()`
- `target-validator.ts`: `validateInputs()`, `validateFinalStructure()`, `findRootNode()`, `extractTemplateVariables()`
- `error-handling.ts`: `handleBuilderError()`, `createPlaceholderExpression()`, `TestyBuilderError`

## Builder Process

### Entry Point

The Babel plugin calls `compileTestyAST(testyAST, false)` (errors are thrown and fail the build). It generates the expression nodes for the validation expression and every with() expression using **one** `ExprNodeGenerator` (so node IDs are unique across the whole chain) and then delegates to `buildTestyTarget`:

```typescript
export function compileTestyAST(
  testyAST: TestyAST,
  suppressErrors: boolean = false
): TestyTarget {
  try {
    const generator = new ExprNodeGenerator();

    const { nodes: testyNodes } = generator.generateNodes(
      testyAST.validation.expression,
      { isContextArrow: testyAST.validation.isContextArrow }
    );

    const withNodes = testyAST.with.map(w =>
      generator.generateNodes(w.expression, { isContextArrow: w.isContextArrow }).nodes
    );

    return buildTestyTarget(testyAST, testyNodes, withNodes, suppressErrors);
  } catch (err) {
    // With suppressErrors, log the error and return a placeholder target
    if (suppressErrors) {
      return handleBuilderError(err, testyAST, true);
    }
    if (err instanceof TestyError) throw err;
    const error = err instanceof Error ? err : new Error(String(err));
    throw new TransformationError(`Failed to compile TestyAST: ${error.message}`, {
      cause: error, details: { testyAST, originalError: error }
    });
  }
}
```

`buildTestyTarget` assembles the structure:

```typescript
export function buildTestyTarget(
  TestyAST: TestyAST,
  testyExprNodes: Record<number, any>,
  withExprNodes: Record<number, any>[],
  suppressErrors: boolean = false
): TestyTarget {
  try {
    // Validate inputs
    validateInputs(TestyAST, testyExprNodes, withExprNodes);
    
    // Build testy target
    const testyTarget: TestyTarget = {
      validation: {
        code: TestyAST.validation.expression,
        loc: TestyAST.validation.loc,
        nodes: testyExprNodes,
        isContextArrow: TestyAST.validation.isContextArrow
      },
      with: []
    };
    
    // Add message if present
    if (TestyAST.msg) {
      testyTarget.msg = {
        template: TestyAST.msg.template,
        loc: TestyAST.msg.loc
      };
    }
    
    // Add with expressions
    TestyAST.with.forEach((withItem, index) => {
      testyTarget.with.push({
        name: withItem.name,
        code: withItem.expression,
        loc: withItem.loc,
        nodes: withExprNodes[index],
        isContextArrow: withItem.isContextArrow
      });
    });
    
    // Add throws if present
    if (TestyAST.throws) {
      testyTarget.throws = {
        errorType: TestyAST.throws.errorType,
        loc: TestyAST.throws.loc
      };
    }
    
    // Add enabled flag if present
    if (TestyAST.enabled !== undefined) {
      testyTarget.enabled = TestyAST.enabled;
    }
    
    // Final validation of the complete structure
    validateFinalStructure(testyTarget);
    
    return testyTarget;
  } catch (err) {
    // Rethrows, or (with suppressErrors) logs and returns a placeholder
    return handleBuilderError(err, TestyAST, suppressErrors);
  }
}
```

### Input Validation

```typescript
export function validateInputs(
  TestyAST: TestyAST,
  testyExprNodes: ExprNodes,
  withExprNodes: ExprNodes[]
): void {
  // Testy AST is required
  if (!TestyAST.validation || !TestyAST.validation.expression) {
    throw new DslSyntaxError(
      'Missing validation expression',
      { details: { TestyAST } }
    );
  }
  
  // Testy expression nodes are required
  if (!testyExprNodes || Object.keys(testyExprNodes).length === 0) {
    throw new TransformationError(
      'Missing testy expression nodes',
      { details: { TestyAST, testyExprNodes } }
    );
  }
  
  // With expression nodes must match with expressions
  if (TestyAST.with.length !== withExprNodes.length) {
    throw new TransformationError(
      'With expression nodes count mismatch',
      {
        details: {
          sourceWithCount: TestyAST.with.length,
          nodesWithCount: withExprNodes.length,
          TestyAST,
          withExprNodes
        }
      }
    );
  }
}
```

### Final Structure Validation

```typescript
export function validateFinalStructure(testyTarget: TestyTarget): void {
  // Template variables must be valid identifiers and match with expression names
  if (testyTarget.msg) {
    const templateVars = extractTemplateVariables(testyTarget.msg.template);
    
    for (const variable of templateVars) {
      const found = testyTarget.with.some(w => w.name === variable);
      
      if (!found) {
        throw new ContextError(
          `Message template variable not found: ${variable}`,
          {
            details: { 
              variable,
              template: testyTarget.msg.template,
              withVariables: testyTarget.with.map(w => w.name)
            }
          }
        );
      }
    }
  }
  
  // All nodes must have the required properties
  validateAllNodesHaveEvaluators(testyTarget);
  
  // Root nodes must exist; with() may only reference earlier with()s
  validateExpressionStructure(testyTarget);
}
```

### Template Variable Extraction

```typescript
export function extractTemplateVariables(template: string): string[] {
  const matches = template.match(/#{([^}]+)}/g) || [];
  const variables = matches.map(match => match.substring(2, match.length - 1));

  // Each variable must be a valid JavaScript identifier
  const identifierRegex = /^[a-zA-Z_$][a-zA-Z0-9_$]*$/;
  for (const variable of variables) {
    if (!identifierRegex.test(variable)) {
      throw new DslSyntaxError(
        `Template variable '${variable}' must be a valid identifier. Use .with("${variable.replace(/\./g, '_')}", ${variable}) to alias complex expressions.`,
        { details: { variable, template, suggestion } }
      );
    }
  }
  return variables;
}
```

### Node Structure Validation

Despite its name, `validateAllNodesHaveEvaluators` does not look for evaluators (TestyTarget nodes have none; evaluators are generated in Layer 5). It checks that every node has a `code` and a defined `parent`:

```typescript
function validateAllNodesHaveEvaluators(testyTarget: TestyTarget): void {
  // Check testy expression nodes
  Object.entries(testyTarget.validation.nodes).forEach(([id, node]) => {
    if (!node.code || node.parent === undefined) {
      throw new NodeEvaluationError(
        `Invalid node structure for node ${id}`,
        { details: { nodeId: id, node } }
      );
    }
  });
  
  // Check with expression nodes
  testyTarget.with.forEach(withExpr => {
    Object.entries(withExpr.nodes).forEach(([id, node]) => {
      if (!node.code || node.parent === undefined) {
        throw new NodeEvaluationError(
          `Invalid node structure for with node ${id}`,
          { details: { withName: withExpr.name, nodeId: id, node } }
        );
      }
    });
  });
}
```

### Root Nodes and with() Reference Ordering

```typescript
function validateExpressionStructure(testyTarget: TestyTarget): void {
  // Validation expression must have a root node (parent === null)
  if (!findRootNode(testyTarget.validation.nodes)) {
    throw new BadValidationExpressionError('Testy expression missing', { details: { testyTarget } });
  }

  // Each with() expression must have a root node
  testyTarget.with.forEach(withExpr => {
    if (!findRootNode(withExpr.nodes)) {
      throw new BadValidationExpressionError(`With expression ${withExpr.name} missing`, { details: { testyTarget } });
    }
  });

  validateWithReferences(testyTarget);
}

/**
 * A with() expression may only reference with() variables defined before it.
 * This topological ordering prevents cycles between with() expressions.
 */
function validateWithReferences(testyTarget: TestyTarget): void {
  // Only context arrows can read other with() values, via `ctx.<name>`.
  // For each such reference to a with() at position j >= i (itself or a later one):
  if (otherWithPos !== undefined && otherWithPos >= i) {
    throw new ContextError(
      `with('${withExpr.name}') references '${otherWithName}' which is defined later in the chain`,
      { details: { withExpr, referencedName: otherWithName, position: i, referencedPosition: otherWithPos } }
    );
  }
}
```

Only `ctx.<name>` references inside a context-arrow `with()` are considered, because a plain `with()` expression is evaluated in the lexical scope and cannot see other `with()` values. For example `.with("total", ctx => ctx.price * 2).with("price", 10)` is rejected, while `.with("age", user.age).with("a", 1)` is fine.

*Planned / not yet implemented*: parent-chain cycle detection on expression nodes. Nodes produced by the generator are acyclic by construction (parents always have lower IDs), so no node-level cycle check is performed.

## Error Handling

The testy target builder follows Testy's three-tier error handling approach. Error constructors take `(message, { cause?, details? })`; each class has a fixed code from `ErrorCodes`.

### 1. ValidationError

Not thrown during building.

### 2. UserError

For developer mistakes in the testy DSL structure:

| Class | Message |
|-------|---------|
| `DslSyntaxError` | `Missing validation expression` |
| `DslSyntaxError` | `Template variable '<var>' must be a valid identifier. Use .with("<var_alias>", <var>) to alias complex expressions.` |
| `ContextError` | `Message template variable not found: <var>` |
| `ContextError` | `with('<name>') references '<other>' which is defined later in the chain` |

### 3. InternalError

For bugs in the builder implementation:

| Class | Message |
|-------|---------|
| `TransformationError` | `Missing testy expression nodes` |
| `TransformationError` | `With expression nodes count mismatch` |
| `TransformationError` | `Failed to compile TestyAST: <message>` (`compileTestyAST`, wrapping non-Testy errors) |
| `NodeEvaluationError` | `Invalid node structure for node <id>` / `Invalid node structure for with node <id>` |
| `BadValidationExpressionError` | `Testy expression missing` / `With expression <name> missing` |
| `TestyBuilderError` (extends `TransformationError`) | `Failed to generate TestyTarget: <message>` (`handleBuilderError`, wrapping non-Testy errors) |

### Error Handling Strategy

```typescript
export function handleBuilderError(
  error: unknown,
  TestyAST: TestyAST,
  suppressErrors: boolean
): TestyTarget {
  if (!suppressErrors) {
    // Rethrow TestyErrors; wrap anything else
    if (error instanceof TestyError) throw error;
    const wrappedError = error instanceof Error ? error : new Error(String(error));
    throw new TestyBuilderError(`Failed to generate TestyTarget: ${wrappedError.message}`, wrappedError, {
      TestyAST,
      originalError: wrappedError
    });
  }

  // User errors are logged but don't throw
  if (error instanceof ContextError || error instanceof DslSyntaxError || error instanceof ExpressionSyntaxError) {
    logger.error('Testy Usage Error:', { message, code: 'USER_ERROR', details });
  } else {
    // Everything else is logged as an internal error
    // (non-TestyErrors are wrapped in UnexpectedError)
    logger.error('Testy Internal Error:', { message, code, details, stack });
  }

  // Return a placeholder expression that will pass validation
  return createPlaceholderExpression();
}

export function createPlaceholderExpression(): TestyTarget {
  // Create a minimal expression that will pass validation
  return {
    validation: {
      code: 'true',
      loc: [0, 0],
      nodes: {
        1: { code: 'true', parent: null, nodeType: 'BooleanLiteral', meta: {} }
      }
    },
    with: []
  };
}
```

The Babel plugin does not use this mode: it calls `compileTestyAST(testyAST, false)`, so every builder error is thrown, and the plugin turns it into a Babel error with a code frame at the offending call (`[testy] <message>`), which fails the build. The placeholder is only produced for direct callers that pass `suppressErrors = true`; for them, when node generation itself fails inside `compileTestyAST`, the original error is logged (via `handleBuilderError`) before the placeholder is returned.

## Implementation Example

```typescript
// Original source
testy(user.age >= minAge)
  .msg("User age #{age} must be at least #{min}")
  .with("age", user.age)
  .with("min", minAge);

// Input (TestyAST from Layer 2)
const TestyAST = {
  validation: {
    expression: "user.age >= minAge",
    loc: [1, 6],
    isContextArrow: false
  },
  msg: {
    template: "User age #{age} must be at least #{min}",
    loc: [2, 7]
  },
  with: [
    {
      name: "age",
      expression: "user.age",
      loc: [3, 15],
      isContextArrow: false
    },
    {
      name: "min",
      expression: "minAge",
      loc: [4, 15],
      isContextArrow: false
    }
  ]
};

// Build testy target (generates nodes with one shared generator)
const testyTarget = compileTestyAST(TestyAST);

// Result (node bodies abbreviated; absLoc/babelExpr omitted)
{
  validation: {
    code: "user.age >= minAge",
    loc: [1, 6],
    isContextArrow: false,
    nodes: {
      1: { code: "user.age >= minAge", parent: null, nodeType: "BinaryExpression", meta: { operator: ">=" } },
      2: { code: "user.age", parent: 1, loc: [0, 8], nodeType: "MemberExpression", meta: { computed: false, property: "age" } },
      3: { code: "user", parent: 2, loc: [0, 4], nodeType: "Identifier", meta: {} },
      4: { code: "minAge", parent: 1, loc: [12, 6], nodeType: "Identifier", meta: {} }
    }
  },
  msg: {
    template: "User age #{age} must be at least #{min}",
    loc: [2, 7]
  },
  with: [
    {
      name: "age",
      code: "user.age",
      loc: [3, 15],
      isContextArrow: false,
      nodes: {
        5: { code: "user.age", parent: null, nodeType: "MemberExpression", meta: { computed: false, property: "age" } },
        6: { code: "user", parent: 5, loc: [0, 4], nodeType: "Identifier", meta: {} }
      }
    },
    {
      name: "min",
      code: "minAge",
      loc: [4, 15],
      isContextArrow: false,
      nodes: {
        7: { code: "minAge", parent: null, nodeType: "Identifier", meta: {} }
      }
    }
  ]
}
```

## See Also

- [Transformation Architecture](./testy-transformation-architecture.md)
- [TestyDSL Parser](./testy-dsl-parser.md) 
- [Expression Node Generator](./testy-expression-node-generator.md)
- [Testy Target Schema](./testy-target-schema.md)
