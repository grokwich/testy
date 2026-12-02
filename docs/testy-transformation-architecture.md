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
- Output: TestyAST structure (a chain that cannot be parsed throws a `DslSyntaxError`, which fails the build)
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
- Output: Babel AST for `__testy_validate({ testy, with, msg?, throws?, enabled?, instance? })` (`instance` is added by the plugin when the callee is bound in scope), where every expression node is a `[parent, loc, eval]` tuple with a generated evaluator arrow function
- Responsibility: Serialize the TestyTarget into the compact TestyScript format and generate per-node evaluators
- Code: `packages/babel-plugin/src/layer5/testy-script-generator.ts`, `packages/babel-plugin/src/layer5/plugin.ts`
- See: [Testy Target Schema](./testy-target-schema.md) (TestyScript section) and [Runtime Expression Verification](./testy-target-validation.md)

## Core Functions

```typescript
// Phase 1 (layer2): identify and parse testy DSL (from Babel AST).
function isTestyCall(path: NodePath): boolean;
function babelToTestyAST(path: NodePath<t.CallExpression>): TestyAST;   // throws DslSyntaxError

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
// includeImports === false, prepares an ESM import or CJS require of
// __testy_validate from '@cmdr-dev/testy-runtime' (moduleFormat: 'esm' | 'cjs' | 'auto').
// Program.exit: inserts that import only if at least one call was transformed,
// so files without Testy calls are left untouched.

CallExpression(path) {
  try {
    // Identify Testy calls (strict binding analysis; when includeImports === false
    // a permissive name check is used instead: `testy`/`assert`/`obj.testy` with exactly one argument)
    if (!isTestyCall(path)) return;

    // Phase 1: Parse the Testy DSL (throws DslSyntaxError for a malformed call)
    const testyAST = babelToTestyAST(path);

    // Phases 2 + 3: generate nodes with one shared ExprNodeGenerator and assemble.
    // suppressErrors = false: usage errors fail the build.
    const testyTarget = compileTestyAST(testyAST, false);

    // Phase 4: generate __testy_validate(<TestyScript>)
    const testyCall = generateValidateCall(testyTarget, testyEvaluatorIdentifier);

    // Build-time erasure (after Phases 1-4, so an erased call must still be valid):
    // if getInstanceConfig(getInstanceName(path)).mode === 'erased' in the build
    // environment (e.g. TESTY_ENV=production), remove the chain's ExpressionStatement,
    // or replace the chain with `true` inside a larger expression, and stop here.
    // Erased calls do not count as transformed (no runtime import for them).

    // Pass the calling instance (when bound in scope) so the runtime can apply its live config
    // scriptObject.properties.push(instance: <callee>)

    // Replace the DSL chain (testy().msg().with()), and only the chain
    transformedCount++;
    const chainEnd = getChainEndPath(path);
    if (chainEnd.parentPath.isExpressionStatement()) {
      chainEnd.parentPath.replaceWith(t.expressionStatement(testyCall));
    } else {
      chainEnd.replaceWith(testyCall);
    }
  } catch (err) {
    // Fail the build with a code frame pointing at the offending Testy call
    throw path.buildCodeFrameError(`[testy] ${err.message}`);
  }
}
```

`getInstanceName(path)` resolves the configured instance name used for the erasure lookup: for a callee imported by name it is the *imported* name (`import { testy as check }` -> `testy`); for a variable initialized by a call whose first argument is an object literal with a string `name` property it is that name (`createTesty({ name: 'testy' })` -> `testy`); for `createTesty()` without a name it is `default`; otherwise it is the name used at the call site. The `instance` property is added only when `getInstanceReference(path)` finds the callee bound in scope (an identifier with a binding, or `obj.testy` with `obj` bound); it is the callee expression itself, e.g. `instance: assert`.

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

Note: the plugin passes `suppressErrors = false`, so the placeholder branch above is never used by the plugin: a testy() chain that fails Phase 1, 2 or 3 fails the build with a `[testy] <message>` error and a code frame at the call. The placeholder (`validation.code === 'true'`) is only returned to direct callers that pass `suppressErrors = true`.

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
2. **UserError**: Fail the build with the error message and a code frame at the call.
3. **InternalError**: Fail the build the same way (the message carries the details).

In all non-validation cases during transformation, the Babel plugin throws `path.buildCodeFrameError('[testy] <message>')`; no call is silently left untransformed or replaced by an always-passing check (the only intended removal is build-time erasure of `'erased'` instances, which happens after the call was validated).

## Phase-Specific Error Handling

### Phase 1: DSL Parsing
- A wrong argument count (`expected exactly one argument (the validation expression), got N`), invalid DSL method arguments (`msg()` without a string literal, `with()` without a string name and value, `throws()` without an argument) and block-bodied context arrows throw plain `Error`s inside `babelToTestyAST`, which rethrows them as `DslSyntaxError` (`Invalid Testy call: ...`). The plugin turns this into a build error with a code frame.
- Calls that don't match a recognized binding (see [TestyDSL Parser](./testy-dsl-parser.md); module patterns and function names match exactly) are skipped; an info message is logged if the callee is named `testy`/`assert`, and, when `includeImports` is true, for a member call `obj.testy(...)` (member calls are not transformed; assign the instance to a variable first). A call to a recognized binding is never skipped for having the wrong number of arguments.
- *Planned / not yet implemented*: duplicate with() name detection, and reporting internal parser failures as `DslParserError` in Layer 2.

### Phase 2: Node Generation
- **UserError**: `ExpressionSyntaxError` when Babel cannot parse the expression string
- **InternalError**: `NodeGenerationError` wrapping any other failure
- Unsupported expression types do not fail here; Layer 5 emits an evaluator that throws `Unsupported expression: <code>` at runtime, where `<code>` is the node's normalized code (a type placeholder such as `[ArrayExpression]` for most unsupported types); see [Expression Node Generator](testy-expression-node-generator.md).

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
   - Build-time-only fields (per-node `code`, `nodeType`, `meta`, `absLoc`, `babelExpr`, and `isContextArrow`) are dropped

## See Also

- [Layered Architecture](./testy-layered-architecture.md)
- [TestyDSL Parser](./testy-dsl-parser.md)
- [Expression Node Generator](./testy-expression-node-generator.md)
- [Testy Target Builder](./testy-target-builder.md)
- [Testy Target Schema](./testy-target-schema.md)
- [Runtime Expression Verification](./testy-target-validation.md)
