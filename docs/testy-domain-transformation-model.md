# Testy Transformation Model

## Introduction

The Testy system transforms developer-written validation expressions into executable runtime validation code through a series of well-defined transformations. This document details the transformation pipeline, the entities involved, and the functions that perform these transformations.

## Transformation Pipeline

The transformation pipeline is the core process that converts the developer-written DSL into a runtime validation. This pipeline consists of several stages, each transforming the validation expression into a more executable form.

### Pipeline Overview

```mermaid
graph TD
    A[TestyDSL in JavaScript Source Code] -->|Babel Plugin| B[Babel-AST]
    B -->|isTestyCall + babelToTestyAST| C[TestyAST]
    C -->|compileTestyAST - ExprNodeGenerator| D[TestyTarget]
    D -->|targetToScriptAST| E["TestyScript (object literal Babel-AST)"]
    E -->|generateValidateCall| F["Babel-AST/JS: __testy_validate(...) call"]
    F -->|execute| G["__testy_validate(script: TestyScript)"]
    G -->|evaluate| H[Validation Result]
    
    style A fill:#f9f9f9,stroke:#333,stroke-width:2px,color:#000
    style B fill:#e6f2ff,stroke:#0066cc,stroke-width:2px,color:#000
    style C fill:#e6ffe6,stroke:#009900,stroke-width:2px,color:#000
    style D fill:#d5e8d4,stroke:#82b366,stroke-width:3px,color:#000
    style E fill:#ffcc99,stroke:#ff9933,stroke-width:3px,color:#000
    style F fill:#e6e6ff,stroke:#0000cc,stroke-width:2px,color:#000
    style G fill:#d5e8d4,stroke:#82b366,stroke-width:3px,color:#000
    style H fill:#dae8fc,stroke:#6c8ebf,stroke-width:3px,color:#000
```

### Pipeline Stages

1. **Source Parsing**: JavaScript Source Code containing TestyDSL is parsed into a Babel-AST (done by Babel itself; the plugin visits the resulting AST)
2. **DSL Extraction** (Layer 2): testy() call sites are identified (`isTestyCall`) and the call chain is converted to a TestyAST (`babelToTestyAST`)
3. **Expression Parsing** (Layer 3): The expressions in the TestyAST are parsed to create Expression Nodes (`ExprNodeGenerator`)
4. **Target Building** (Layer 4): The TestyAST and Expression Nodes are combined to create a TestyTarget (`compileTestyAST` / `buildTestyTarget`)
5. **Script Generation** (Layer 5): The TestyTarget is transformed into the Babel-AST of a compact TestyScript object literal, including a generated evaluator arrow function per node (`targetToScriptAST`)
6. **Code Generation** (Layer 5): The TestyScript literal is wrapped in a `__testy_validate(...)` call (`generateValidateCall`); the plugin adds `instance: <callee>` when the called instance is bound in scope, replaces the DSL chain with the call (the whole statement when the chain is a statement of its own), and, if at least one call in the file was transformed, adds an `import { __testy_validate } from "@cmdr-dev/testy-runtime"` (or `require`) to the file. Calls of an instance whose mode is `erased` in the build environment are removed instead (see [Code Generation](#6-code-generation))
7. **Runtime Execution** (Layer 6): When executed, the generated code calls `__testy_validate` with the TestyScript
8. **Validation** (Layer 6): The `__testy_validate` function evaluates the invariant and produces a Validation Result

### Package Structure

The transformation pipeline is implemented across several packages, each responsible for specific stages of the transformation:

1. **@cmdr-dev/testy-core**:
   - Contains Layer 1: Core Types and Utilities
   - Provides fundamental types, interfaces and error classes used by all other packages
   - Depends on testy-shared (logging, configuration)

2. **@cmdr-dev/testy-babel-plugin**:
   - Contains Layers 2-5 (DSL Parsing through Script Generation)
   - Implements the build-time transformation pipeline
   - Depends on testy-core (types) and testy-shared (logging, Babel configuration)

3. **@cmdr-dev/testy-runtime**:
   - Contains Layer 6: Runtime Validation
   - Implements the `__testy_validate` function and the error formatters
   - Depends on testy-core (types) and testy-shared (logging, colors)

4. **@cmdr-dev/testy-cli**:
   - Command-line wrapper that runs the Babel plugin over files
   - Depends on testy-babel-plugin, testy-core and testy-shared

5. **@cmdr-dev/testy-test-integration**:
   - Integration tests for the full pipeline and the formatters
   - Dev-depends on testy-core, testy-shared, testy-babel-plugin, testy-runtime and testy-test-utils

   (Test helpers live in **@cmdr-dev/testy-test-utils**, e.g. `parseJavascript`; DSL source fixtures in `packages/test-integration/src/fixtures/`.)

6. **@cmdr-dev/testy-shared**:
   - Shared utilities used by multiple packages
   - Logging, unified configuration, color helper
   - No dependencies on other Testy packages

7. **@cmdr-dev/testy**:
   - Main package that re-exports functionality from other packages
   - Entry point for users

## Entity Descriptions

### TestyDSL

The **TestyDSL** is the developer-facing API for expressing invariants. It provides a fluent, chainable interface that allows developers to define validation rules in a readable, expressive manner.

#### Structure

The TestyDSL consists of a series of method calls that form a call chain:

```typescript
testy(expression)
  .msg(template)
  .with(name, expression)
  .throws(errorType);
```

#### Components

- **testy(expression)**: The entry point that defines the invariant expression
- **msg(template)**: Defines a custom error message template with optional `#{var}` placeholders (must be a string literal; each placeholder must be a valid identifier naming a `with()` variable)
- **with(name, expression)**: Defines a named value for use in the invariant or message
- **throws(errorType)**: Specifies an expected error type (for validating error cases). *Planned / not yet implemented at runtime*: the plugin records it, but `__testy_validate` does not check it

Both `testy()` and `with()` also accept a **context arrow** `ctx => <expr>` (single parameter named `ctx`, expression body only). The arrow body becomes the expression and is flagged `isContextArrow`; inside it, `ctx` is the context object, so `ctx.<name>` (or `ctx[key]`) reads values defined with `with()`.

#### Example

```typescript
testy(user.age >= minAge)
  .msg("User age #{age} must be at least #{required}")
  .with("age", user.age)
  .with("required", minAge);
```

### TestyAST

The **TestyAST** is the parsed structure of DSL expressions. It represents the logical structure of the validation rule, independent of its syntactic representation in the source code.

#### Structure

```typescript
interface TestyAST {
  validation: {
    expression: string;
    loc: [number, number];        // [line, column] of the testy() argument
    isContextArrow?: boolean;     // true for testy(ctx => ...)
  };
  msg?: {
    template: string;
    loc: [number, number];
  };
  with: Array<{
    name: string;
    expression: string;
    loc: [number, number];
    isContextArrow?: boolean;     // true for .with("x", ctx => ...)
  }>;
  throws?: {
    errorType: any;               // the error type's source text, e.g. "SyntaxError"
    loc?: [number, number];
  };
  enabled?: boolean;
}
```

#### Components

- **validation**: The main validation expression
- **msg**: Optional message template
- **with**: Array of named expressions
- **throws**: Optional expected error type
- **enabled**: Whether validation is enabled (part of the type, but not currently set by the DSL parser)

#### Example

```typescript
{
  validation: {
    expression: "user.age >= minAge",
    loc: [1, 6],
    isContextArrow: false
  },
  msg: {
    template: "User age #{age} must be at least #{required}",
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
      name: "required",
      expression: "minAge",
      loc: [4, 20],
      isContextArrow: false
    }
  ]
}
```

### Expression Nodes

**Expression Nodes** (ExprNodes) are the parsed representation of JavaScript expressions in a testy() or with() call. They include parent references, the node type and node-specific metadata. They do **not** contain evaluator functions: evaluators are generated as code in Layer 5 (`targetToScriptAST`) from `nodeType`, `meta` and the child structure.

#### Structure

```typescript
interface ExprNode {
  code: string;                 // source code of this sub-expression
  parent: number | null;        // parent node ID, null for the root
  loc?: [number, number];       // [start_index, length] within the expression; omitted for the root
  absLoc?: {                    // absolute Babel location
    start: { line: number; column: number };
    end: { line: number; column: number };
  };
  nodeType: string;             // Babel node type
  meta: {
    operator?: string;          // Binary/Logical/Unary expressions
    property?: string;          // non-computed MemberExpression
    computed?: boolean;         // MemberExpression
    arguments?: number[];       // CallExpression
    isMethodCall?: boolean;     // CallExpression with a member callee (obj.method())
    methodName?: string;
    objectNodeId?: number;      // node ID of `obj` in obj.method()
    pattern?: string;           // RegExpLiteral
    flags?: string;             // RegExpLiteral
    value?: string;             // BigIntLiteral digits
    quasis?: Array<{ raw: string; cooked?: string | null }>; // TemplateLiteral string parts
    alternate?: number;         // ConditionalExpression
    consequent?: number;
    test?: number;
    elements?: number[];        // ArrayExpression
    properties?: Record<string, number>; // ObjectExpression
    expressions?: number[];     // SequenceExpression
  };
  babelExpr?: any;              // Babel AST node (build-time only)
}

type ExprNodes = Record<number, ExprNode>;
```

#### Components

- **code**: The source code of the expression
- **parent**: The ID of the parent node, or null for the root node
- **loc**: Optional source location as [start_index, length], relative to the expression source (not set on the root)
- **absLoc**: Optional absolute line/column location from the Babel AST
- **nodeType**: Type of the AST node (e.g., "BinaryExpression", "Identifier")
- **meta**: Node-specific metadata based on node type
- **babelExpr**: The Babel expression node, used during transformation

#### Node IDs

Node IDs are assigned in pre-order (a node gets its ID before its children), so the root of the `testy()` expression is node `1`. `compileTestyAST` uses a single `ExprNodeGenerator` for the validation expression and all `with()` expressions, so IDs are unique across the whole TestyTarget (the first `with()` expression continues numbering where the validation expression stopped). In context-arrow mode the `ctx` identifier itself does not get a node.

#### Example

```typescript
// user.age >= minAge
{
  1: { code: "user.age >= minAge", parent: null, nodeType: "BinaryExpression", meta: { operator: ">=" } },
  2: { code: "user.age", parent: 1, loc: [0, 8], nodeType: "MemberExpression", meta: { computed: false, property: "age" } },
  3: { code: "user", parent: 2, loc: [0, 4], nodeType: "Identifier", meta: {} },
  4: { code: "minAge", parent: 1, loc: [12, 6], nodeType: "Identifier", meta: {} }
}
```

### TestyTarget

The **TestyTarget** is the complete, information-rich representation of the validation rule. It combines the structure of the TestyAST with the Expression Nodes. TestyTarget contains all the information needed for code generation.

#### Structure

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

#### Components

- **validation**: The main validation expression with its nodes
- **msg**: Optional message template
- **with**: Array of named expressions with their nodes
- **throws**: Optional expected error type
- **enabled**: Whether validation is enabled

#### Example

```typescript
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
    template: "User age #{age} must be at least #{required}",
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
      name: "required",
      code: "minAge",
      loc: [4, 20],
      isContextArrow: false,
      nodes: {
        7: { code: "minAge", parent: null, nodeType: "Identifier", meta: {} }
      }
    }
  ]
}
```

### TestyScript

The **TestyScript** is the optimized, runtime-efficient representation of the validation rule. It is a reduced, serialized format of TestyTarget specifically designed for efficient runtime validation. TestyScript uses a compact tuple-based representation for expression nodes to minimize memory usage and improve evaluation performance. It only exists as generated JavaScript: Layer 5 emits it as an object literal (Babel `ObjectExpression`) passed to `__testy_validate`, and it becomes a runtime object when that code runs.

#### Structure

```typescript
interface TestyScript {
  // Main validation expression (renamed from 'validation' to 'testy')
  testy: {
    code: string;
    loc: [number, number];
    nodes: TestyScriptNodes;
  };
  
  with: Array<{
    name: string;
    code: string;
    loc: [number, number];
    nodes: TestyScriptNodes;
  }>;
  
  msg?: {
    template: string;
    loc: [number, number];
  };
  
  throws?: {
    errorType: any;
    loc?: [number, number];
  };
  
  enabled?: boolean;

  // The calling Testy instance (added by the plugin when the callee is bound in scope)
  instance?: { config?: TestyConfig };
}

// Compact tuple representation of an expression node
// [parent, loc, eval]
type TestyScriptNode = [
  number | null,                      // Parent node ID or null for root
  [number, number] | null,            // Source location or null
  (ctx: any, res: Record<number, any>) => any  // Evaluator function
];

// Node collection type using tuple format
type TestyScriptNodes = Record<number, TestyScriptNode>;
```

#### Components

- **testy**: The main validation expression with its nodes in tuple format (renamed from 'validation')
- **with**: Array of named expressions with their nodes in tuple format
- **msg**: Optional message template
- **throws**: Optional expected error type (emitted as a string literal of the error type's source text)
- **enabled**: Whether validation is enabled (only emitted when set on the TestyTarget)
- **instance**: The Testy instance the call was made with (e.g. `assert`); the runtime reads its live `config` (name, enabled, formatter, reporter)

The tuple indices are exported from `@cmdr-dev/testy-core` as the constants `PARENT = 0`, `LOC = 1`, `EVAL = 2`.

#### Evaluator Functions

Each node's evaluator is a generated arrow function `(ctx, res) => ...`:

- **Identifiers** reference the variable directly (`(ctx, res) => user`), so the evaluator is a closure over the scope where the testy() call was written (also inside a context arrow). In a context arrow, the `ctx` identifier is its own node with the evaluator `(ctx, res) => ctx`, and `ctx.user` is an ordinary member node over it (`(ctx, res) => res[3].user`).
- **Literals** return the literal value (numeric, string, boolean, `null`, RegExp from `meta.pattern`/`meta.flags`, BigInt from `meta.value`). A template literal is rebuilt from `meta.quasis` with each `${...}` read from its child node: `` (ctx, res) => `hi ${res[2]}` ``.
- **Binary, logical and unary expressions** combine child results (`res[2] >= res[4]`). Children are read through `res[id]`, which the runtime evaluates lazily on first access, so logical expressions (`res[2] && res[3]`, with the node's `meta.operator`: `&&`, `||` or `??`) short-circuit like JavaScript.
- **Conditional expressions** evaluate only the taken branch: `(ctx, res) => res[2] ? res[3] : res[4]`.
- **Member expressions** read the property from the object's result (`res[3].age`, or `res[a][res[b]]` when computed).
- **Calls** call the callee's result (`res[7](res[8])`); method calls (`obj.method(...)` and computed `obj[k](...)`, including calls on context values such as `ctx.set.has(x)`) are emitted as `res[calleeId].call(res[objId], args)`, so the callee node (`obj.method`) is evaluated too and `this` is bound to the object.
- *Planned / not yet implemented*: evaluators for other node types. Array and object expressions, `await`, etc. (and any other literal type) get an evaluator that throws `Unsupported expression: <code>`.

#### Example

```typescript
// Generated by the Babel plugin (property order as emitted)
{
  testy: {
    code: "user.age >= minAge",
    loc: [1, 6],
    nodes: {
      1: [null, null, (ctx, res) => res[2] >= res[4]],
      2: [1, [0, 8], (ctx, res) => res[3].age],
      3: [2, [0, 4], (ctx, res) => user],
      4: [1, [12, 6], (ctx, res) => minAge]
    }
  },
  with: [
    {
      name: "age",
      code: "user.age",
      loc: [3, 15],
      nodes: {
        5: [null, null, (ctx, res) => res[6].age],
        6: [5, [0, 4], (ctx, res) => user]
      }
    },
    {
      name: "required",
      code: "minAge",
      loc: [4, 20],
      nodes: {
        7: [null, null, (ctx, res) => minAge]
      }
    }
  ],
  msg: {
    template: "User age #{age} must be at least #{required}",
    loc: [2, 7]
  },
  instance: testy    // only when the callee (here `testy`, imported from '@cmdr-dev/testy') is bound in scope
}
```

## Transform Functions

The transformation pipeline is implemented by a series of functions that transform the validation expression from one form to another. All of them live in `@cmdr-dev/testy-babel-plugin` (`packages/babel-plugin/src/layerN/`), except `parseJavascript`, which is a test helper.

### parseJavascript

```typescript
function parseJavascript(js_source: string): BabelAST   // @cmdr-dev/testy-test-utils
```

Parses JavaScript source code into a Babel-AST. In production, Babel parses the file itself and the plugin visits the resulting AST; this helper is used by tests.

#### Parameters

- **js_source**: The JavaScript source code to parse

#### Returns

- A Babel-AST representing the parsed JavaScript code

#### Example

```typescript
const source = `
  testy(user.age >= minAge)
    .msg("User age #{age} must be at least #{required}")
    .with("age", user.age)
    .with("required", minAge);
`;

const ast = parseJavascript(source);
```

### isTestyCall (Layer 2)

```typescript
function isTestyCall(path: NodePath): boolean
```

Decides whether a call expression is a Testy call by resolving its binding: instances created with `createTesty()`, the conventional `assert`/`testy` instances, client factories and direct imports configured under `babel.clientFactories` / `babel.directImports` in the unified config. Module patterns and function names match exactly, never as substrings (see [TestyDSL Parser](./testy-dsl-parser.md)). The argument count is not checked here: a recognized Testy call with the wrong number of arguments is reported by `babelToTestyAST` as a build error. A path without scope information (not from a real Babel traversal) is never a Testy call. The plugin calls it from its `CallExpression` visitor (when `includeImports` is set).

### babelToTestyAST (Layer 2)

```typescript
function babelToTestyAST(path: NodePath<t.CallExpression>): TestyAST
```

Extracts the TestyAST structure from a testy() call and the `.msg()`, `.with()` and `.throws()` calls chained after it. (Earlier designs called this `parseTestyDSL(ast)`.)

#### Parameters

- **path**: The Babel `NodePath` of the testy() call expression

#### Returns

- A TestyAST representing the parsed DSL expression

#### Throws

- `DslSyntaxError` (`Invalid Testy call: ...`) if the call is malformed, for example `testy()` without exactly one argument (`expected exactly one argument (the validation expression), got N`), a non-literal `msg()` argument, invalid `with()` arguments, or a context arrow with a block body.

#### Example

```typescript
const path = findFirstCallExpression(source)!;   // test-utils: first `testy(...)` call
const testyAST = babelToTestyAST(path);
```

### ExprNodeGenerator.generateNodes (Layer 3)

```typescript
class ExprNodeGenerator {
  generateNodes(
    source: string,
    options?: { isContextArrow?: boolean }
  ): { nodes: ExprNodes; rootId: number }
}
```

Builds expression nodes from a JavaScript expression string. A new generator starts node IDs at 1; further calls on the same generator continue the sequence, so IDs stay unique across expressions.

#### Parameters

- **source**: The JavaScript source code of the expression
- **options.isContextArrow**: Set when the expression is the body of a `ctx => ...` arrow

#### Returns

- The generated `nodes` and the `rootId` of the root node

#### Example

```typescript
const generator = new ExprNodeGenerator();
const { nodes: validationNodes } = generator.generateNodes("user.age >= minAge"); // IDs 1-4
const { nodes: withNodes1 } = generator.generateNodes("user.age");                // IDs 5-6
const { nodes: withNodes2 } = generator.generateNodes("minAge");                  // ID 7
```

### compileTestyAST (Layer 4)

```typescript
function compileTestyAST(
  testyAST: TestyAST,
  suppressErrors?: boolean   // default false
): TestyTarget
```

Generates expression nodes for the validation expression and all with expressions using a single `ExprNodeGenerator` (so node IDs are unique across the whole target), then calls `buildTestyTarget`. This is the function the Babel plugin uses (with `suppressErrors = false`, so errors fail the build).

### buildTestyTarget (Layer 4)

```typescript
function buildTestyTarget(
  testyAST: TestyAST,
  testyExprNodes: ExprNodes,
  withExprNodes: ExprNodes[],
  suppressErrors?: boolean   // default false
): TestyTarget
```

Builds a TestyTarget from a TestyAST and expression nodes.

#### Parameters

- **testyAST**: The TestyAST to transform
- **testyExprNodes**: The expression nodes for the validation expression
- **withExprNodes**: An array of expression nodes for the with expressions
- **suppressErrors**: When true, errors are logged and a placeholder target that always passes (`true`) is returned instead of throwing. The Babel plugin does not use this: it calls `compileTestyAST(testyAST, false)`, so errors fail the build

#### Returns

- A TestyTarget representing the complete form of the validation rule

#### Example

```typescript
const testyTarget = buildTestyTarget(
  testyAST,
  validationNodes,
  [withNodes1, withNodes2]
);
```

### targetToScriptAST (Layer 5)

```typescript
function targetToScriptAST(testyTarget: TestyTarget): t.ObjectExpression
```

Transforms a TestyTarget into the optimized TestyScript format, emitted as the Babel-AST of an object literal. This is where the evaluator function of each node is generated.

#### Parameters

- **testyTarget**: The TestyTarget to transform

#### Returns

- A Babel `ObjectExpression` that, when the generated code runs, evaluates to a TestyScript

#### Example

```typescript
const testyScriptAST = targetToScriptAST(testyTarget);
```

### generateValidateCall (Layer 5)

```typescript
function generateValidateCall(
  testyTarget: TestyTarget,
  testyTestyId: t.Identifier | null
): t.CallExpression
```

Generates a Babel-AST call expression for the `__testy_validate` function with the TestyScript as its only argument. It calls `targetToScriptAST` internally, so it takes the TestyTarget, not a TestyScript.

#### Parameters

- **testyTarget**: The TestyTarget to convert and include in the call
- **testyTestyId**: Optional identifier for the `__testy_validate` function (defaults to `__testy_validate`)

#### Returns

- A Babel-AST call expression for the `__testy_validate` function

#### Example

```typescript
const callExpr = generateValidateCall(testyTarget, null);
```

## Transformation Process Details

### 1. Source Parsing

The first step in the transformation pipeline is parsing the JavaScript source code into a Babel-AST. In the Babel plugin, Babel does this itself; in tests, the `parseJavascript` helper uses the Babel parser to convert the source code into an abstract syntax tree.

```typescript
const source = `
  testy(user.age >= minAge)
    .msg("User age #{age} must be at least #{required}")
    .with("age", user.age)
    .with("required", minAge);
`;

const ast = parseJavascript(source);
```

### 2. DSL Extraction

The next step is extracting the TestyAST structure from the Babel-AST. The plugin visits every `CallExpression`, checks it with `isTestyCall`, and calls `babelToTestyAST`, which walks up the call chain to collect the `.msg()`, `.with()` and `.throws()` calls.

```typescript
const testyAST = babelToTestyAST(path);
```

The resulting TestyAST contains the validation expression, message template, with expressions, and other components of the DSL.

### 3. Expression Parsing

The expressions in the TestyAST are then parsed to create Expression Nodes. `compileTestyAST` does this with a single `ExprNodeGenerator` so that IDs are globally unique.

```typescript
const generator = new ExprNodeGenerator();
const { nodes: validationNodes } = generator.generateNodes(
  testyAST.validation.expression,
  { isContextArrow: testyAST.validation.isContextArrow }
);
const withNodes = testyAST.with.map(w =>
  generator.generateNodes(w.expression, { isContextArrow: w.isContextArrow }).nodes
);
```

### 4. Target Building

The TestyAST and Expression Nodes are then combined to create a TestyTarget. This is done by `buildTestyTarget`, which also validates the result: every `#{var}` in the message template must be a valid identifier (`DslSyntaxError`) that names a `with()` variable (`ContextError`).

```typescript
const testyTarget = buildTestyTarget(testyAST, validationNodes, withNodes);
// or, in one step:
const testyTarget = compileTestyAST(testyAST);
```

### 5. Script Generation

The TestyTarget is then transformed into the optimized TestyScript format. This is done by `targetToScriptAST`, which converts the object-based ExprNodes into compact tuple-based TestyScriptNodes and generates each node's evaluator function, all as Babel-AST.

```typescript
const testyScriptAST = targetToScriptAST(testyTarget);
```

### 6. Code Generation

The TestyScript literal is then wrapped in a call to the `__testy_validate` function. If the callee is bound in scope (the identifier, or the object of a member callee such as `obj.testy`), the plugin appends `instance: <callee>` to the TestyScript so the runtime can apply the instance's live configuration. The plugin then replaces the DSL chain (the testy() call and its `.msg()` / `.with()` / `.throws()` calls) with this call; when the chain is a statement of its own, the whole statement is replaced.

```typescript
const callExpr = generateValidateCall(testyTarget, null);
```

The `__testy_validate` import is added on `Program` exit, and only if at least one call in the file was transformed; files without Testy calls are left untouched.

**Build-time erasure**: if `getInstanceConfig(<instance name>).mode` is `'erased'` in the build process's environment, the chain is removed instead: a chain used as a statement is deleted, a chain inside a larger expression is replaced with `true`. The instance name is resolved from the callee's binding: the imported name for an aliased import (`import { testy as check }` → `testy`), the `name` passed to `createTesty({ name: 'testy' })` for a factory variable (`default` when no name is given), otherwise the name at the call site (the callee identifier, or the member property name in `obj.testy(...)`). With the built-in defaults this happens for `testy()` when the build runs with `TESTY_ENV=production`.

### 7. Runtime Execution

When the generated code is executed, it calls the `__testy_validate` function with the TestyScript. No separate context argument is passed: identifiers in the evaluators are closures over the surrounding scope.

```javascript
__testy_validate({ testy: {...}, with: [...], msg: {...}, instance: assert });
```

### 8. Validation

The `__testy_validate` function evaluates the invariant and produces a Validation Result. If the invariant holds true, the function returns true. If the invariant is violated, the function throws a ValidationError with detailed information about the failure (default `fail-fast` mode), or reports it and returns `false` (instance `reporter`, or mode `report-fast`). Disabled, `disabled` and `erased` instances are skipped.

## Optimization Techniques

The transformation process includes several optimization techniques to improve the performance and reliability of the validation:

### TestyScript Optimization

The TestyScript format is optimized for runtime efficiency:

- **Tuple Representation**: Expression nodes are represented as tuples `[parent, loc, eval]` instead of objects with properties, making them more memory-efficient
- **Compact Location**: Node locations are represented more compactly, using `[start_index, length]` instead of storing the full code
- **Lazy Evaluation**: Only the root node is evaluated directly; evaluators read their children through `res[id]`, which evaluates node `id` on first access. Operands that JavaScript would skip are never evaluated

### Expression Node Optimization

Expression nodes are optimized to minimize the amount of work done during validation:

- **Parent References**: Each node has a reference to its parent, allowing for efficient traversal of the expression tree
- **Cached Results**: Each node is evaluated at most once; its result is memoized in the results map
- **Specialized Evaluators**: Different types of expressions (identifiers, literals, binary operations, etc.) get specialized evaluator functions generated at build time (no `eval` at runtime)

### Context Building Optimization

The context for validation is built efficiently:

- **With Expressions**: With expressions are evaluated in order; a `ctx => ...` with expression can read the values of previous with expressions through `ctx`
- **Short-Circuit Evaluation**: `&&`, `||`, `??` and `?:` short-circuit as in JavaScript; skipped operands are absent from the results and shown as `(not evaluated)` in error reports, so guards such as `user && user.name` work with `user = null`
- **Error Handling**: Errors in expression evaluation are caught and wrapped (`NodeEvaluationError`, `ContextEvaluationError`) with detailed context information

## Error Handling

The transformation process includes robust error handling to provide helpful feedback to developers:

### Syntax Errors

If the JavaScript source code contains syntax errors, the Babel parser (or the `parseJavascript` helper) throws an error with information about the syntax error.

### DSL Errors

If the DSL usage is incorrect (e.g., wrong number of `testy()` arguments, a non-literal `msg()` argument, a context arrow with a block body), `babelToTestyAST` throws a `DslSyntaxError` (`Invalid Testy call: ...`). The plugin turns every error raised while transforming a Testy call into a Babel error with a code frame at the call (`path.buildCodeFrameError('[testy] <message>')`), so the build fails:

```
file.js: [testy] Invalid Testy call: expected exactly one argument (the validation expression), got 2
  1 | import { testy } from '@cmdr-dev/testy';
> 2 | testy(a, b);
    | ^^^^^^^^^^^
```

### Expression Errors

If an expression string cannot be parsed, the `ExprNodeGenerator` (used by `compileTestyAST`) throws an `ExpressionSyntaxError` (`Expression parsing error: ...`, a `UserError`); any other failure during node generation is wrapped in a `NodeGenerationError` (a babel-plugin-local `InternalError` with code `TRANSFORMATION_INTERNAL_ERROR`). Unsupported node types are not rejected at build time; their generated evaluator throws `Unsupported expression: <code>` when it runs.

### Target Building Errors

If the TestyTarget cannot be built, `buildTestyTarget` raises a `DslSyntaxError` (missing validation expression, a template variable that is not a valid identifier), a `ContextError` (a template variable without a matching `with()`, or a context-arrow `with()` that references its own or a later `with()` via `ctx.<name>`), a `TransformationError` (missing nodes, node count mismatch), a `NodeEvaluationError` (invalid node structure), a `BadValidationExpressionError` (missing root node), or a `TestyBuilderError` (wrapping any non-Testy error).

The Babel plugin calls `compileTestyAST(testyAST, false)`, so these errors fail the build (with a code frame, as above). Only a direct caller passing `suppressErrors = true` gets the logged-error behavior with a placeholder TestyTarget whose expression is `true`.

## Conclusion

The transformation model of Testy provides a robust, efficient pipeline for converting developer-written validation expressions into executable runtime validation code. By breaking the process into well-defined stages and entities, Testy ensures that validation rules are correctly parsed, optimized, and executed. The introduction of the TestyScript format as an intermediate step between TestyTarget and runtime execution provides significant performance benefits through its compact representation and optimized evaluation process.
