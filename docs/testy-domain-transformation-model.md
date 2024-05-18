# Testy Transformation Model

## Introduction

The Testy system transforms developer-written validation expressions into executable runtime validation code through a series of well-defined transformations. This document details the transformation pipeline, the entities involved, and the functions that perform these transformations.

## Transformation Pipeline

The transformation pipeline is the core process that converts the developer-written DSL into a runtime validation. This pipeline consists of several stages, each transforming the validation expression into a more executable form.

### Pipeline Overview

```mermaid
graph LR
    A[JavaScript Source Code] -->|parseJavascript| B[Babel-AST]
    B -->|parseTestyDSL| C[TestyAST]
    B -->|buildExpressionNodes| D[Expression Nodes]
    C -->|buildTestyTarget| E[TestyTarget]
    D -->|buildTestyTarget| E
    E -->|compileToJs| F[TestyScript]
    F -->|execute| G[__testy_validate]
    G -->|evaluate| H[Validation Result]
    
    style A fill:#f9f9f9,stroke:#333,stroke-width:2px
    style E fill:#d5e8d4,stroke:#82b366,stroke-width:2px
    style H fill:#dae8fc,stroke:#6c8ebf,stroke-width:2px
```

### Pipeline Stages

1. **Source Parsing**: JavaScript Source Code containing TestyDSL is parsed into a Babel-AST
2. **DSL Extraction**: The Babel-AST is analyzed to extract the TestyAST structure
3. **Expression Parsing**: The expressions in the TestyAST are parsed to create Expression Nodes
4. **Target Building**: The TestyAST and Expression Nodes are combined to create a TestyTarget
5. **Code Generation**: The TestyTarget is compiled into a TestyScript (JavaScript code)
6. **Runtime Execution**: When executed, the TestyScript calls __testy_validate with the TestyTarget
7. **Validation**: The __testy_validate function evaluates the invariant and produces a Validation Result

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
- **msg(template)**: Defines a custom error message template with optional variable placeholders
- **with(name, expression)**: Defines a named value for use in the invariant or message
- **throws(errorType)**: Specifies an expected error type (for validating error cases)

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
    loc: [number, number];
  };
  msg?: {
    template: string;
    loc: [number, number];
  };
  with: Array<{
    name: string;
    expression: string;
    loc: [number, number];
  }>;
  throws?: {
    errorType: any;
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
- **enabled**: Whether validation is enabled

#### Example

```typescript
{
  validation: {
    expression: "user.age >= minAge",
    loc: [1, 10]
  },
  msg: {
    template: "User age #{age} must be at least #{required}",
    loc: [2, 5]
  },
  with: [
    {
      name: "age",
      expression: "user.age",
      loc: [3, 7]
    },
    {
      name: "required",
      expression: "minAge",
      loc: [4, 7]
    }
  ],
  enabled: true
}
```

### Expression Nodes

**Expression Nodes** (ExprNodes) are the parsed representation of JavaScript expressions in a testy() or with() call. They include parent references and evaluator functions.

#### Structure

```typescript
interface ExprNode {
  code: string;
  parent: number | null;
  eval: (ctx: any, res: Record<number, any>) => any;
}

type ExprNodes = Record<number, ExprNode>;
```

#### Components

- **code**: The source code of the expression
- **parent**: The ID of the parent node, or null for the root node
- **eval**: A function that evaluates the expression in a given context

#### Example

```typescript
{
  1: {
    code: "user",
    parent: 2,
    eval: (ctx, res) => ctx.user
  },
  2: {
    code: "user.age",
    parent: 3,
    eval: (ctx, res) => res[1].age
  },
  3: {
    code: "minAge",
    parent: 4,
    eval: (ctx, res) => ctx.minAge
  },
  4: {
    code: "user.age >= minAge",
    parent: null,
    eval: (ctx, res) => res[2] >= res[3]
  }
}
```

### TestyTarget

The **TestyTarget** is the runtime form of the TestyDSL with evaluation functions. It combines the structure of the TestyAST with the evaluation capabilities of Expression Nodes.

#### Structure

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
    loc: [1, 10],
    nodes: {
      1: { code: "user", parent: 2, eval: (ctx, res) => ctx.user },
      2: { code: "user.age", parent: 4, eval: (ctx, res) => res[1].age },
      3: { code: "minAge", parent: 4, eval: (ctx, res) => ctx.minAge },
      4: { code: "user.age >= minAge", parent: null, eval: (ctx, res) => res[2] >= res[3] }
    }
  },
  msg: {
    template: "User age #{age} must be at least #{required}",
    loc: [2, 5]
  },
  with: [
    {
      name: "age",
      code: "user.age",
      loc: [3, 7],
      nodes: {
        1: { code: "user", parent: 2, eval: (ctx, res) => ctx.user },
        2: { code: "user.age", parent: null, eval: (ctx, res) => res[1].age }
      }
    },
    {
      name: "required",
      code: "minAge",
      loc: [4, 7],
      nodes: {
        1: { code: "minAge", parent: null, eval: (ctx, res) => ctx.minAge }
      }
    }
  ],
  enabled: true
}
```

### TestyScript

The **TestyScript** is the final JavaScript Babel-AST of the `__testy_validate(<target>)` call. It represents the compiled form of the validation rule that will be executed at runtime.

#### Structure

The TestyScript is a JavaScript AST that represents a call to the `__testy_validate` function with the TestyTarget as its argument.

#### Example

```javascript
// Simplified representation of the generated code
__testy_validate({
  validation: {
    code: "user.age >= minAge",
    loc: [1, 10],
    nodes: {
      // Expression nodes with evaluator functions
    }
  },
  msg: {
    template: "User age #{age} must be at least #{required}",
    loc: [2, 5]
  },
  with: [
    {
      name: "age",
      code: "user.age",
      loc: [3, 7],
      nodes: {
        // Expression nodes with evaluator functions
      }
    },
    {
      name: "required",
      code: "minAge",
      loc: [4, 7],
      nodes: {
        // Expression nodes with evaluator functions
      }
    }
  ],
  enabled: true
});
```

## Transform Functions

The transformation pipeline is implemented by a series of functions that transform the validation expression from one form to another.

### parseJavascript

```typescript
function parseJavascript(js_source: string): BabelAST
```

Parses JavaScript source code into a Babel-AST.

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

### parseTestyDSL

```typescript
function parseTestyDSL(ast: BabelAST): TestyAST
```

Extracts the TestyAST structure from a Babel-AST.

#### Parameters

- **ast**: The Babel-AST to parse

#### Returns

- A TestyAST representing the parsed DSL expression

#### Example

```typescript
const ast = parseJavascript(source);
const testyAST = parseTestyDSL(ast);
```

### buildExpressionNodes

```typescript
function buildExpressionNodes(js_source: string): ExprNodes
```

Builds expression nodes from a JavaScript source string.

#### Parameters

- **js_source**: The JavaScript source code of the expression

#### Returns

- An ExprNodes object representing the parsed expression

#### Example

```typescript
const validationExpr = "user.age >= minAge";
const validationNodes = buildExpressionNodes(validationExpr);

const withExpr1 = "user.age";
const withNodes1 = buildExpressionNodes(withExpr1);

const withExpr2 = "minAge";
const withNodes2 = buildExpressionNodes(withExpr2);
```

### buildTestyTarget

```typescript
function buildTestyTarget(
  testyAST: TestyAST,
  testyExprNodes: ExprNodes,
  withExprNodes: ExprNodes[]
): TestyTarget
```

Builds a TestyTarget from a TestyAST and expression nodes.

#### Parameters

- **testyAST**: The TestyAST to transform
- **testyExprNodes**: The expression nodes for the validation expression
- **withExprNodes**: An array of expression nodes for the with expressions

#### Returns

- A TestyTarget representing the runtime form of the validation rule

#### Example

```typescript
const testyTarget = buildTestyTarget(
  testyAST,
  validationNodes,
  [withNodes1, withNodes2]
);
```

## Transformation Process Details

### 1. Source Parsing

The first step in the transformation pipeline is parsing the JavaScript source code into a Babel-AST. This is done using the `parseJavascript` function, which uses the Babel parser to convert the source code into an abstract syntax tree.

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

The next step is extracting the TestyAST structure from the Babel-AST. This is done using the `parseTestyDSL` function, which analyzes the AST to identify the testy() call and its chain of method calls.

```typescript
const testyAST = parseTestyDSL(ast);
```

The resulting TestyAST contains the validation expression, message template, with expressions, and other components of the DSL.

### 3. Expression Parsing

The expressions in the TestyAST are then parsed to create Expression Nodes. This is done using the `buildExpressionNodes` function, which parses each expression into a tree of nodes with parent references and evaluator functions.

```typescript
const validationExpr = testyAST.validation.expression;
const validationNodes = buildExpressionNodes(validationExpr);

const withNodes = testyAST.with.map(w => buildExpressionNodes(w.expression));
```

### 4. Target Building

The TestyAST and Expression Nodes are then combined to create a TestyTarget. This is done using the `buildTestyTarget` function, which integrates the structure of the TestyAST with the evaluation capabilities of the Expression Nodes.

```typescript
const testyTarget = buildTestyTarget(testyAST, validationNodes, withNodes);
```

### 5. Code Generation

The TestyTarget is then compiled into a TestyScript, which is a JavaScript AST representing a call to the `__testy_validate` function with the TestyTarget as its argument.

```typescript
const testyScript = compileToJs(testyTarget);
```

### 6. Runtime Execution

When the generated code is executed, it calls the `__testy_validate` function with the TestyTarget.

```javascript
__testy_validate(testyTarget);
```

### 7. Validation

The `__testy_validate` function evaluates the invariant and produces a Validation Result. If the invariant holds true, the function returns true. If the invariant is violated, the function throws a ValidationError with detailed information about the failure.

## Optimization Techniques

The transformation process includes several optimization techniques to improve the performance and reliability of the validation:

### Expression Node Optimization

Expression nodes are optimized to minimize the amount of work done during validation:

- **Parent References**: Each node has a reference to its parent, allowing for efficient traversal of the expression tree
- **Cached Results**: The results of evaluating each node are cached to avoid redundant computation
- **Specialized Evaluators**: Different types of expressions (identifiers, literals, binary operations, etc.) have specialized evaluator functions

### Context Building Optimization

The context for validation is built efficiently:

- **With Expressions**: With expressions are evaluated in order, with each expression having access to the results of previous expressions
- **Lazy Evaluation**: Expressions are only evaluated when needed
- **Error Handling**: Errors in expression evaluation are caught and reported with detailed context information

## Error Handling

The transformation process includes robust error handling to provide helpful feedback to developers:

### Syntax Errors

If the JavaScript source code contains syntax errors, the `parseJavascript` function will throw an error with information about the syntax error.

### DSL Errors

If the DSL usage is incorrect (e.g., missing required components, invalid method calls), the `parseTestyDSL` function will throw a UserError with information about the DSL error.

### Expression Errors

If an expression cannot be parsed or contains unsupported constructs, the `buildExpressionNodes` function will throw an ExpressionSyntaxError with information about the expression error.

### Target Building Errors

If the TestyTarget cannot be built (e.g., missing nodes, invalid structure), the `buildTestyTarget` function will throw an error with information about the target building error.

## Conclusion

The transformation model of Testy provides a robust, efficient pipeline for converting developer-written validation expressions into executable runtime validation code. By breaking the process into well-defined stages and entities, Testy ensures that validation rules are correctly parsed, optimized, and executed.
