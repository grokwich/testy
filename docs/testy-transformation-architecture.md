# validation: Transformation Architecture

## Overview

The transformation system converts testy() method chains into `__testy_validate(<TestyScript>)` runtime calls through a series of focused transformations. Each transformation step produces a new data structure that feeds into the next step. The build-time steps live in `@cmdr-dev/testy-babel-plugin` (Layers 2-5, `packages/babel-plugin/src/layerN/`); the shared types (`TestyAST`, `ExprNode`, `TestyTarget`, `TestyScript`) and error classes live in `@cmdr-dev/testy-core` (Layer 1). The runtime counterpart (Layer 6) lives in `@cmdr-dev/testy-runtime`. See [Layered Architecture](./testy-layered-architecture.md) for the full layer overview.

## Transformation Pipeline

```mermaid
graph TD
    A[TestyDSL] --> B[TestyAST]
    B --> C[Expression Nodes]
    C --> D[TestyTarget]
    D --> E["TestyScript / __testy_validate() call"]
    
    subgraph "Phase 1: DSL Parsing (Layer 2)"
        B
    end
    
    subgraph "Phase 2: Expression Node Generation (Layer 3)"
        C
    end
    
    subgraph "Phase 3: Final Assembly (Layer 4)"
        D
    end

    subgraph "Phase 4: Script Generation (Layer 5)"
        E
    end
```

### Phase 1: DSL Parsing (Layer 2)
- Input: Babel `NodePath` of a testy() call identified by `isTestyCall()`
- Output: TestyAST structure (or `null` if the chain could not be parsed)
- Responsibility: Identify Testy call sites and extract AST information from the source DSL
- Code: `packages/babel-plugin/src/layer2/ast-finder.ts`, `packages/babel-plugin/src/layer2/babel-to-testy-ast.ts`
- See: [TestyDSL Parser](./testy-dsl-parser.md)

### Phase 2: Node Generation (Layer 3)
- Input: Expression strings from TestyAST
- Output: Expression nodes (`ExprNodes`) with parent references, node types and metadata. Nodes do **not** carry evaluator functions; evaluators are generated in Phase 4.
- Responsibility: Parse expressions into node structures
- Code: `packages/babel-plugin/src/layer3/expr-generator.ts`
- See: [Expression Node Generator](./testy-expression-node-generator.md)

### Phase 3: Final Assembly (Layer 4)
- Input: TestyAST and expression nodes
- Output: Complete TestyTarget
- Responsibility: Combine and validate final structure
- Code: `packages/babel-plugin/src/layer4/target-builder.ts`, `target-validator.ts`, `error-handling.ts`
- See: [Testy Target Builder](./testy-target-builder.md)

### Phase 4: Script Generation (Layer 5)
- Input: TestyTarget
- Output: Babel AST for `__testy_validate({ testy, with, msg?, throws?, enabled? })`, where every expression node is a `[parent, loc, eval]` tuple with a generated evaluator arrow function
- Responsibility: Serialize the TestyTarget into the compact TestyScript format and generate per-node evaluators
- Code: `packages/babel-plugin/src/layer5/testy-script-generator.ts`, `packages/babel-plugin/src/layer5/plugin.ts`
- See: [Testy Target Schema](./testy-target-schema.md) (TestyScript section) and [Runtime Expression Verification](./testy-target-validation.md)

## Core Functions

```typescript
// Phase 1 (layer2): identify and parse testy DSL (from Babel AST).
function isTestyCall(path: NodePath): boolean;
function babelToTestyAST(path: NodePath<t.CallExpression>): TestyAST | null;

// Phase 2 (layer3): generate expression nodes.
// ExprNodeGenerator keeps a running ID counter across generateNodes() calls,
// so all nodes of one testy() chain get globally unique IDs.
class ExprNodeGenerator {
  generateNodes(source: string, options?: { isContextArrow?: boolean }): {
    nodes: Record<number, ExprNode>;
    rootId: number;
  };
}
// Convenience wrapper (uses a fresh generator, IDs start at 1)
function buildExpressionNodes(source: string, options?: { isContextArrow?: boolean }): {
  nodes: Record<number, ExprNode>;
  rootId: number;
};

// Phase 3 (layer4): build final structure
function compileTestyAST(testyAST: TestyAST, suppressErrors?: boolean): TestyTarget; // runs Phase 2 + buildTestyTarget
function buildTestyTarget(
  TestyAST: TestyAST,
  testyExprNodes: ExprNodes,
  withExprNodes: ExprNodes[],
  suppressErrors?: boolean
): TestyTarget;

// Phase 4 (layer5): generate the runtime call
function generateValidateCall(testyTarget: TestyTarget, testyTestyId: t.Identifier | null): t.CallExpression;
function targetToScriptAST(testyTarget: TestyTarget): t.ObjectExpression;
```

## Orchestration

The transformation is orchestrated by the Babel plugin's `CallExpression` visitor (`packages/babel-plugin/src/layer5/plugin.ts`). Simplified:

```typescript
// Program.enter: initConfig() (resets the binding cache) and, unless
// includeImports === false, inserts an ESM import or CJS require of
// __testy_validate from '@cmdr-dev/testy-runtime' (moduleFormat: 'esm' | 'cjs' | 'auto').

CallExpression(path) {
  try {
    // Identify Testy calls (strict binding analysis; when includeImports === false
    // a permissive name check on `testy`/`assert` is used instead)
    if (!isTestyCall(path)) return;

    // Phase 1: Parse the Testy DSL (returns null and logs on failure)
    const testyAST = babelToTestyAST(path);
    if (!testyAST) return;   // call is left untransformed

    // Phases 2 + 3: generate nodes with one shared ExprNodeGenerator and assemble.
    // suppressErrors = true: errors are logged and a placeholder target is returned.
    const testyTarget = compileTestyAST(testyAST, true);

    // Phase 4: generate __testy_validate(<TestyScript>)
    const testyCall = generateValidateCall(testyTarget, testyEvaluatorIdentifier);

    // Replace the enclosing ExpressionStatement (the whole testy().msg().with() chain);
    // if there is none, only the testy() call itself is replaced.
    exprStatementPath.replaceWith(t.expressionStatement(testyCall));
  } catch (err) {
    // Log and continue so the build does not break
    logger.error(`Error transforming testy DSL: ${err.message}`);
  }
}
```

Inside `compileTestyAST`, error handling is delegated to `handleBuilderError()` (`layer4/error-handling.ts`):

```typescript
function handleBuilderError(error, TestyAST, suppressErrors): TestyTarget {
  if (!suppressErrors) {
    // TestyErrors are rethrown as-is; anything else is wrapped in TestyBuilderError
    if (error instanceof TestyError) throw error;
    throw new TestyBuilderError(`Failed to generate TestyTarget: ${error.message}`, error, { TestyAST, originalError: error });
  }

  if (error instanceof ContextError || error instanceof DslSyntaxError || error instanceof ExpressionSyntaxError) {
    // User errors: logged as 'Testy Usage Error'
    logger.error('Testy Usage Error:', { message, code: 'USER_ERROR', details });
  } else {
    // Everything else: logged as 'Testy Internal Error' (non-TestyErrors wrapped in UnexpectedError)
    logger.error('Testy Internal Error:', { message, code, details, stack });
  }

  // Return a placeholder expression that always passes validation
  return createPlaceholderExpression();
}
```

Note: because the plugin always passes `suppressErrors = true`, a testy() chain that fails Phase 2 or 3 is compiled to an always-true placeholder (`validation.code === 'true'`); the failure is only visible in the build log.

## Design Principles

### 1. Functional Transformations
- Each phase produces a new output structure
- Data flows in one direction
- Exception: `ExprNodeGenerator` is intentionally stateful so node IDs are unique across the validation expression and all with() expressions of one chain

### 2. Clear Boundaries
- Each phase has well-defined input/output types (defined in `@cmdr-dev/testy-core`)
- Validation occurs at phase boundaries (`validateInputs` / `validateFinalStructure` in Layer 4)
- Error handling is explicit and consistent

### 3. Separation of Concerns
- DSL parsing is separate from expression parsing
- Node generation is independent of chain structure
- Final assembly validates the complete structure
- Evaluator generation is deferred to script generation (Layer 5)

## Error Handling

Testy's transformation pipeline uses a consistent three-tier error handling approach. All error classes are defined in `packages/core/src/layer1/errors.ts`; constructors take `(message, { cause?, details? })` and each class has a fixed `code` from `ErrorCodes`.

### 1. ValidationError

Represents a legitimate validation failure during runtime. These errors bubble up to the application code.

- Not thrown during transformation

### 2. UserError

Represents developer mistakes in using the Testy API. Subclasses: `DslSyntaxError` (`DSL_SYNTAX_USER_ERROR`), `ExpressionSyntaxError` (`EXPRESSION_SYNTAX_USER_ERROR`), `ContextError` (`CONTEXT_USER_ERROR`).

```typescript
// Template variable not provided by a with() (Layer 4)
throw new ContextError(
  `Message template variable not found: ${variable}`,
  { details: { variable, template, withVariables } }
);

// Invalid expression syntax (Layer 3)
throw new ExpressionSyntaxError(
  `Expression parsing error: ${error.message}`,
  { cause: error, details: { source, originalError: error } }
);
```

### 3. InternalError

Represents bugs in Testy's implementation. Subclasses in core: `UnexpectedError`, `NodeEvaluationError`, `DslParserError`, `TransformationError`, `ContextEvaluationError`, `BadValidationExpressionError`. The babel plugin adds `NodeGenerationError` (Layer 3, code `TRANSFORMATION_INTERNAL_ERROR`) and `TestyBuilderError` (Layer 4, extends `TransformationError`).

```typescript
// Expression generation failure (Layer 3)
throw new NodeGenerationError(
  `Failed to generate expression nodes: ${error.message}`,
  { cause: error, details: { source, originalError: error } }
);

// Missing nodes (Layer 4)
throw new TransformationError(
  'Missing testy expression nodes',
  { details: { TestyAST, testyExprNodes } }
);
```

`DslParserError` exists in core but is not currently thrown by the Layer 2 parser (see Phase 1 below).

### Error Handling Strategy

1. **ValidationError**: Allow to propagate up to application code (runtime only).
2. **UserError**: Log with clear guidance but continue the build.
3. **InternalError**: Log with detailed context but don't break transformation.

In all non-validation cases during transformation, the result is either an untransformed call (Phase 1 failure) or a placeholder target that always passes (Phase 2/3 failure).

## Phase-Specific Error Handling

### Phase 1: DSL Parsing
- Invalid DSL method arguments (`msg()` without a string literal, `with()` without a string name and value, `throws()` without an argument) and block-bodied context arrows throw plain `Error`s inside `babelToTestyAST`, which catches them, logs `Error transforming to TestyAST: ...` and returns `null`. The call is then left untransformed.
- Calls that don't match a recognized binding (see [TestyDSL Parser](./testy-dsl-parser.md)) are silently skipped; an info message is logged if the callee is named `testy`/`assert`.
- *Planned / not yet implemented*: duplicate with() name detection and typed `DslSyntaxError`/`DslParserError` reporting in Layer 2.

### Phase 2: Node Generation
- **UserError**: `ExpressionSyntaxError` when Babel cannot parse the expression string
- **InternalError**: `NodeGenerationError` wrapping any other failure
- Unsupported expression types do not fail here; Layer 5 emits an evaluator that throws `Unsupported expression: <code>` at runtime.

### Phase 3: Final Assembly
- **UserError**: missing validation expression (`DslSyntaxError`), template variable not a valid identifier (`DslSyntaxError`), template variable without matching with() (`ContextError`), with() referencing a later with() (`ContextError`)
- **InternalError**: missing nodes / with-count mismatch (`TransformationError`), invalid node structure (`NodeEvaluationError`), missing root node (`BadValidationExpressionError`)
- See [Testy Target Builder](./testy-target-builder.md) for the full list of rules and messages.

## Extension Points

The architecture supports several extension points:

1. **Expression Types**
   - Add new expression patterns (Layer 3 `processChildren` / `extractNodeMetadata`)
   - Custom evaluator generation (Layer 5 `generateEvaluatorFunction`)

2. **DSL Elements**
   - New DSL methods (Layer 2 `isDslMethod` / `processChainMethod`)
   - Additional metadata
   - Custom validations (Layer 4 `target-validator.ts`)

## Memory Efficiency

The transformation pipeline is designed for memory efficiency:

1. **Node Identifiers**
   - Numeric node IDs, unique across one testy() chain (starting at 1)
   - Minimal metadata

2. **Compact Runtime Format**
   - The emitted TestyScript stores each node as a `[parent, loc, eval]` tuple
   - Build-time-only fields (`nodeType`, `meta`, `absLoc`, `babelExpr`) are dropped

## See Also

- [Layered Architecture](./testy-layered-architecture.md)
- [TestyDSL Parser](./testy-dsl-parser.md)
- [Expression Node Generator](./testy-expression-node-generator.md)
- [Testy Target Builder](./testy-target-builder.md)
- [Testy Target Schema](./testy-target-schema.md)
- [Runtime Expression Verification](./testy-target-validation.md)
