# validation: TestyDSL Parser

This document outlines the process of extracting information from testy DSL in the source code to create a TestyAST structure.

## Overview

The TestyDSL parser visits Babel AST nodes to extract information for building the TestyAST:

```javascript
testy(x > 5)
  .msg("Value must be greater than 5")
  .with("x", value)
  .throws(ValidationError);
```

It converts these DSL call-chains into a unified data structure for later processing stages.

## TestyAST Structure

Defined in `packages/core/src/layer1/types.ts`:

```typescript
interface TestyAST {
  validation: {
    expression: string;    // Expression to verify (for a context arrow: the arrow *body* only)
    loc: [number, number]; // Source location [line (1-based), column (0-based)] of the testy() argument
    isContextArrow?: boolean; // Whether this is a context arrow function (ctx => expr)
  };
  msg?: {
    template: string;      // Message template with #{var} placeholders
    loc: [number, number]; // Source location of the msg() string argument
  };
  with: Array<{
    name: string;          // Context variable name
    expression: string;    // Value expression (for a context arrow: the arrow body only)
    loc: [number, number]; // Source location of the value argument
    isContextArrow?: boolean; // Whether this is a context arrow function
  }>;
  throws?: {
    errorType: any;        // Error type to expect (the parser stores the argument's source text)
    loc?: [number, number]; // Source location
  };
  enabled?: boolean;       // Whether validation is enabled (not set by the parser)
}
```

## DSL Parsing Process

Layer 2 lives in `packages/babel-plugin/src/layer2/`:

- `ast-finder.ts`: `isTestyCall()`, `findTestyCalls()`, `initConfig()`, `resetBindingCache()` (call-site identification)
- `babel-to-testy-ast.ts`: `babelToTestyAST()` (TestyAST extraction), `getChainEndPath()` (outermost call of the DSL chain)

### 1. Entry Point

The Babel plugin (`layer5/plugin.ts`) first checks `isTestyCall(path)` and then calls `babelToTestyAST(path)`. `babelToTestyAST` does not re-check the binding; it relies on the caller to have identified a Testy call. It always returns a TestyAST or throws a `DslSyntaxError`; the plugin turns that error into a build error with a code frame (`path.buildCodeFrameError('[testy] <message>')`).

```typescript
export function babelToTestyAST(path: NodePath<t.CallExpression>): TestyAST {
  try {
    // A Testy call takes exactly one argument: the validation expression
    if (path.node.arguments.length !== 1) {
      throw new Error(`expected exactly one argument (the validation expression), got ${path.node.arguments.length}`);
    }

    const testyTarget = path.get('arguments')[0];

    // Context arrow function (ctx => expr): keep only the body
    let isContextArrow = false;
    let expression = '';
    if (t.isArrowFunctionExpression(testyTarget.node) &&
        testyTarget.node.params.length === 1 &&
        t.isIdentifier(testyTarget.node.params[0]) &&
        testyTarget.node.params[0].name === 'ctx') {
      isContextArrow = true;
      if (t.isExpression(testyTarget.node.body)) {
        expression = testyTarget.get('body').toString();
      } else {
        throw new Error('Arrow function with block body not supported');
      }
    } else {
      expression = testyTarget.toString();
    }

    const testyAST: TestyAST = {
      validation: { expression, loc: getLocation(testyTarget), isContextArrow },
      with: []
    };

    // Find and process all DSL methods in the chain
    processChainMethods(path, testyAST);

    return testyAST;
  } catch (err) {
    if (err instanceof TestyError) {
      throw err;
    }
    // Plain errors become user errors: "Invalid Testy call: <message>"
    throw new DslSyntaxError(`Invalid Testy call: ${err.message}`, {
      cause: err,
      details: { location: getLocation(path) }
    });
  }
}
```

### 2. Identifying Testy Calls

The system uses a binding analysis to identify Testy validation calls, supporting multiple usage patterns (`packages/babel-plugin/src/layer2/ast-finder.ts`):

```typescript
/**
 * Determines if a NodePath represents a Testy validation call that should be transformed.
 * 
 * @param path Babel NodePath to check
 * @returns true if this call should be transformed, false otherwise
 */
export function isTestyCall(path: NodePath): boolean {
  // Basic structure checks
  if (!path.isCallExpression()) return false;
  
  // The argument count is not checked here: a recognized Testy binding with the
  // wrong number of arguments is reported by babelToTestyAST, not skipped
  
  // Only handle direct identifiers as callees for now
  const callee = path.get('callee');
  if (!callee.isIdentifier()) return false;
  
  const name = callee.node.name;
  
  // Lazily analyze bindings the first time we need them (cached per file)
  if (!testyBindings) {
    // Without scope information (not a real Babel NodePath) nothing can be resolved
    if (!path.scope || !path.scope.getProgramParent) return false;
    const program = path.scope.getProgramParent().path;
    testyBindings = analyzeTestyBindings(program);
  }
  
  // Check if the name is in any of our identified sets
  return (
    testyBindings.officialFactories.has(name) ||
    testyBindings.conventionalInstances.has(name) ||
    testyBindings.clientFactories.has(name) ||
    testyBindings.directImports.has(name)
  );
}
```

The binding cache is reset per file by `initConfig()` (called from the plugin's `Program.enter`) and by `findTestyCalls()`.

When the plugin runs with `includeImports: false` (test/VM environments), it skips this analysis and uses a permissive name check instead (`looksLikeTestyCall` in `layer5/plugin.ts`: callee named `testy` or `assert`, or a member call `obj.testy(...)`). Because this check guesses by name only, it also requires exactly one argument, so e.g. Node's `assert(value, message)` is not mistaken for a Testy call.

#### 2.1 Binding Analysis

The system analyzes ES module imports and CommonJS `require()` declarations to identify Testy validation functions (simplified; the ESM branch is shown):

```typescript
const OFFICIAL_PACKAGES = ['@cmdr-dev/testy', '@cmdr-dev/testy-core'];
const OFFICIAL_FACTORY_NAME = 'createTesty';
const CONVENTIONAL_INSTANCES = ['assert', 'testy'];

/**
 * Analyze a program to identify all possible Testy function bindings.
 */
function analyzeTestyBindings(program: NodePath<t.Program>): TestyBindings {
  const officialFactories = new Set<string>();      // Variables created via createTesty()
  const conventionalInstances = new Set<string>();  // Pre-created instances (assert, testy)
  const clientFactories = new Set<string>();        // Variables created via custom factories
  const directImports = new Set<string>();          // Names directly imported from testies modules
  const config = getBabelConfig();
  
  program.traverse({
    ImportDeclaration(path) {
      const source = path.node.source.value;
      
      // OFFICIAL PACKAGE HANDLING (non-configurable)
      // '@cmdr-dev/testy' or a subpath ('@cmdr-dev/testy/...'), not '@cmdr-dev/testy-runtime'
      if (OFFICIAL_PACKAGES.some(pkg => source === pkg || source.startsWith(pkg + '/'))) {
        path.node.specifiers.forEach(specifier => {
          const importedName = t.isImportSpecifier(specifier) && t.isIdentifier(specifier.imported) 
            ? specifier.imported.name 
            : 'default';
          const localName = specifier.local.name;
          
          if (importedName === OFFICIAL_FACTORY_NAME || importedName === 'default') {
            // Track variables assigned from createTesty(...)
            trackFactoryCalls(path, localName, officialFactories);
          } else if (CONVENTIONAL_INSTANCES.includes(importedName)) {
            // Pre-created instances are Testy functions themselves
            conventionalInstances.add(localName);
          }
        });
      }
      
      // CLIENT FACTORY HANDLING (configurable)
      if (matchesModulePattern(source, config.clientFactories.modulePatterns)) {
        path.node.specifiers.forEach(specifier => {
          const localName = specifier.local.name;
          // Match on the imported name, as for require() and directImports;
          // an alias (`import { getTesty as mk }`) is tracked under its local name
          const importedName = t.isImportSpecifier(specifier)
            ? (t.isIdentifier(specifier.imported) ? specifier.imported.name : specifier.imported.value)
            : localName;
          if (config.clientFactories.functionNames.includes(importedName)) {
            trackFactoryCalls(path, localName, clientFactories);
          }
        });
      }
      
      // DIRECT IMPORT HANDLING (configurable)
      if (matchesModulePattern(source, config.directImports.modulePatterns)) {
        path.node.specifiers.forEach(specifier => {
          // If directImports.functionNames is non-empty, only imported names equal to
          // one of them are accepted; otherwise every import is accepted.
          if (matchesFunctionNames(importedName)) {
            directImports.add(specifier.local.name);
          }
        });
      }
    },

    // CommonJS: const { createTesty, assert } = require('...') / const x = require('...')
    VariableDeclarator(path) {
      // Same three categories for require() calls with a string literal argument,
      // supporting object destructuring and direct assignment.
    }
  });
  
  return { officialFactories, conventionalInstances, clientFactories, directImports };
}
```

#### 2.2 Factory Call Tracking

For factory functions, the system tracks variable declarations that use these factories:

```typescript
/**
 * Track function calls to a factory and record the resulting variables.
 */
function trackFactoryCalls(
  path: NodePath, 
  factoryName: string, 
  resultSet: Set<string>
) {
  // Search the scope for variable declarations using the factory
  path.scope.path.traverse({
    VariableDeclarator(varPath) {
      if (
        t.isIdentifier(varPath.node.id) && 
        t.isCallExpression(varPath.node.init) &&
        t.isIdentifier(varPath.node.init.callee) &&
        varPath.node.init.callee.name === factoryName
      ) {
        // Record the variable name as a TestyCall creator
        resultSet.add(varPath.node.id.name);
      }
    }
  });
}
```

#### 2.3 Configuration

Client factory and direct import patterns come from the `babel` section of the unified Testy configuration (`getBabelConfig()` in `@cmdr-dev/testy-shared`). The defaults are defined in `packages/shared/src/default-config.ts`:

```typescript
// Default configuration (babel section)
babel: {
  clientFactories: {
    modulePatterns: ["testy", "testies"],
    functionNames: ["getTesty"]
  },
  directImports: {
    modulePatterns: ["testy", "testies"],
    functionNames: ["assert", "testy"]
  },
  debug: {
    logBindingResolution: false
  }
}
```

Module patterns are matched exactly by `matchesModulePattern(source, patterns)` (exported from `ast-finder.ts`), never as substrings. A pattern matches when it equals:

- the whole import/require source (`testy`), or
- the imported file's base name without extension (`.js`, `.ts`, `.mjs`, `.cjs`, `.jsx`, `.tsx`): `./lib/testy.js` matches `testy`, or
- the folder name of an index module: `./testy/index` matches `testy`.

So `./testy-helpers`, `./my-testies` and `@cmdr-dev/testy-runtime` do **not** match `testy` / `testies`. Function names match exactly as well (`functionNames.includes(name)`): `getTestyInstance` does not match `getTesty`.

Note: `getResolvedConfig()` (`packages/shared/src/config.ts`) currently builds the configuration from these defaults plus environment and runtime overrides only, and runtime overrides do not touch the `babel` section. Loading a project configuration file (see [Developer Configuration](./testy-developer-config.md)) is *planned / not yet implemented* in the shared config module, so the babel patterns above are effectively fixed.

#### 2.4 Supported Usage Patterns

The system supports four usage patterns (each via ESM `import` or CommonJS `require`):

1. **Official Package Factory**:
   ```typescript
   import { createTesty } from '@cmdr-dev/testy';
   const assert = createTesty({ name: 'assert', enabled: true });
   assert(x > 5);
   ```

2. **Official Package Conventional Instances**:
   ```typescript
   import { assert, testy } from '@cmdr-dev/testy';
   assert(x > 5);
   testy(x > 5);
   ```

3. **Custom Factory Function**:
   ```typescript
   import { getTesty } from './utils/testy';
   const verify = getTesty();
   verify(x > 5);
   ```
   The factory is matched by its imported name, so an aliased import works (`import { getTesty as mk } from './utils/testy'; const verify = mk();`), while `import { other as getTesty }` is not a factory.

4. **Direct Import** (with the default config the imported name must be exactly `assert` or `testy`, and the module must match `testy` / `testies` exactly, as above):
   ```typescript
   import { assert } from './testies';
   assert(x > 5);
   ```

Only calls whose callee is a plain identifier are recognized; member calls such as `testies.assert(x)` are not transformed.

#### 2.5 Runtime Safety

For calls that aren't properly transformed, the core package's `testy()` fallback (`packages/core/src/layer1/testy-dsl.ts`) throws a runtime error with guidance:

```typescript
export function testy(_predicateExpr: any): TestyDSL {
  // Get current module info from stack trace
  const stack = new Error().stack || '';
  const moduleMatch = stack.match(/at\s+(.+)\s+\((.+\.js):(\d+):(\d+)\)/);
  const modulePath = moduleMatch?.[2] || 'unknown';
  const lineNumber = moduleMatch?.[3] || '?';
  const columnNumber = moduleMatch?.[4] || '?';
  
  // Only show detailed error once per module
  if (!shownErrorModules.has(modulePath)) {
    shownErrorModules.add(modulePath);
    
    throw new Error(
      'Testy call not transformed! This runtime error means the Babel plugin ' +
      'did not transform this testy() call during build.\n\n' +
      'Source location: ' + modulePath + ':' + lineNumber + ':' + columnNumber + '\n\n' +
      'Possible causes: ...\n\n' +
      'Make sure your calls follow one of these patterns: ...'
    );
  } else {
    // Simpler subsequent error for the same module
    throw new Error(
      `Testy call not transformed at ${modulePath}:${lineNumber}`
    );
  }
}
```

Instances created with `createTesty()` (including the conventional `assert`/`testy` instances of `@cmdr-dev/testy`) do not throw this error; when untransformed they return a `TestyDSLImpl`, which records `.msg()`/`.with()`/`.throws()` but checks nothing on its own. Only when the chain is coerced to a primitive (its `Symbol.toPrimitive` method, e.g. `assert(x) == true`; a boolean test such as `if (assert(x))` does not coerce) does it log a warning and check the truthiness of the already-computed predicate value (if the instance is enabled); a bare untransformed `assert(x > 5);` statement checks nothing.

### 3. TestyAST extraction

`babelToTestyAST` (see Entry Point) creates the TestyAST from the single testy() argument. A context arrow function is recognized when the argument:

- is an arrow function,
- has exactly one parameter,
- whose parameter is an identifier named `ctx`.

Any other argument (including arrow functions with a different parameter) is treated as a regular expression and its full source text is used. For a context arrow, only the arrow **body** is stored in `expression` (e.g. `ctx.user.age > 18`), with `isContextArrow: true`; a block body throws `Arrow function with block body not supported`. Locations come from `getLocation(path)`, which returns `[loc.start.line, loc.start.column]` (or `[0, 0]` if unavailable).

### 4. TestyDSL Method Processing

```typescript
function processChainMethods(rootPath: NodePath, testyAST: TestyAST): void {
  traverseCallChain(rootPath, (node: NodePath) => {
    if (isDslMethod(node)) {
      processChainMethod(node, testyAST);
    }
  });
}

// Walk outward from the testy() call, one directly chained DSL call at a time
function traverseCallChain(startPath: NodePath, visitor: (path: NodePath) => void): void {
  let current: NodePath = startPath;
  let next = getNextChainCall(current);
  while (next) {
    visitor(next);
    current = next;
    next = getNextChainCall(current);
  }
}

// Returns `<call>.msg(...)` / `.with(...)` / `.throws(...)` when the given call is the
// object of that member call, otherwise null (end of the chain)
function getNextChainCall(callPath: NodePath): NodePath | null {
  const member = callPath.parentPath;
  if (!member || !member.isMemberExpression() || member.node.object !== callPath.node) {
    return null;
  }
  const call = member.parentPath;
  if (!call || !call.isCallExpression() || call.node.callee !== member.node || !isDslMethod(call)) {
    return null;
  }
  return call;
}

// A DSL method is a CallExpression whose callee is a MemberExpression with an
// identifier property named 'msg', 'with' or 'throws'.
function isDslMethod(path: NodePath): boolean;
```

The walk only follows direct `call.method(...)` links, so it never leaves the chain: it stops at the first link that is not a DSL method call (e.g. `testy(x).msg("m").then(...)` stops before `.then`) and never climbs into an enclosing call or callback. The same walk is exported as `getChainEndPath(testyCallPath)`, which returns the outermost DSL call of the chain; the plugin uses it to replace (or erase) exactly the chain.

Methods are visited in source order (innermost first), so `with` entries keep their chain order. There is no enforced method order; a repeated `.msg()` or `.throws()` overwrites the earlier one.

### 5. Method-Specific Processing

`processChainMethod` handles each method in a `switch`:

```typescript
switch (methodName) {
  case 'msg':
    if (args.length < 1 || !t.isStringLiteral(args[0].node)) {
      throw new Error('msg() requires a string literal argument');
    }
    testyAST.msg = {
      template: args[0].node.value,
      loc: getLocation(args[0])
    };
    break;

  case 'with':
    if (args.length < 2 || !t.isStringLiteral(args[0].node)) {
      throw new Error('with() requires a string name and value');
    }
    // Context arrow detection as for the validation expression (body only)
    testyAST.with.push({
      name: args[0].node.value,
      expression: withExpression,
      loc: getLocation(args[1]),
      isContextArrow: withIsContextArrow
    });
    break;

  case 'throws':
    if (args.length < 1) {
      throw new Error('throws() requires an error type argument');
    }
    testyAST.throws = {
      errorType: args[0].toString(),   // source text, e.g. "TypeError"
      loc: getLocation(args[0])
    };
    break;
}
```

These are plain `Error`s; `babelToTestyAST` catches them and rethrows them as `DslSyntaxError` (`Invalid Testy call: <message>`), which fails the build.

The recorded `throws` entry is carried through to the TestyScript (its `errorType` is emitted as a string literal), but the runtime `__testy_validate` does not act on it yet (*planned / not yet implemented*).

*Planned / not yet implemented*: duplicate with() name detection (`.with("x", a).with("x", b)` is currently accepted; at runtime the later value wins).

### 6. TestyAST Validation

Layer 2 performs no separate TestyAST validation step. Structural checks (missing validation expression, template variables that must be valid identifiers and must match a with() name, with() ordering) are performed in Layer 4 by `validateInputs` / `validateFinalStructure` (`packages/babel-plugin/src/layer4/target-validator.ts`); see [Testy Target Builder](./testy-target-builder.md).

## Error Handling

The source DSL parser follows Testy's three-tier error handling approach, in a simplified form:

### 1. ValidationError

Not thrown during parsing.

### 2. UserError

Developer mistakes in the DSL structure are raised as plain `Error`s inside `babelToTestyAST` and rethrown as a `DslSyntaxError` (a `UserError`) with the message `Invalid Testy call: <message>` and the call location in `details.location`:

```typescript
throw new Error(`expected exactly one argument (the validation expression), got ${n}`);
throw new Error('msg() requires a string literal argument');
throw new Error('with() requires a string name and value');
throw new Error('throws() requires an error type argument');
throw new Error('Arrow function with block body not supported');
```

The plugin turns the error into a Babel error with a code frame at the call, so the build fails:

```
file.js: [testy] Invalid Testy call: expected exactly one argument (the validation expression), got 2
  1 | import { testy } from '@cmdr-dev/testy';
> 2 | testy(a, b);
    | ^^^^^^^^^^^
```

### 3. InternalError

Unexpected failures (e.g. Babel traversal issues) are caught by the same `try/catch` in `babelToTestyAST` and, like user mistakes, rethrown as `DslSyntaxError` (`Invalid Testy call: ...`); `TestyError`s pass through unchanged. Either way the build fails.

*Planned / not yet implemented*: distinguishing internal parser failures as `DslParserError` (the class exists in `@cmdr-dev/testy-core` but is not used by the parser).

## Implementation Examples

### Example 1: Regular Expression

```typescript
// Original source code
testy(user.age > 18)
  .msg("User must be at least #{min} years old, but was #{age}")
  .with("age", user.age)
  .with("min", 18);

// Parsing process (inside the plugin's CallExpression visitor)
if (isTestyCall(path)) {
  const testyAST = babelToTestyAST(path);
}

// Resulting TestyAST
{
  validation: {
    expression: "user.age > 18",
    loc: [1, 6],
    isContextArrow: false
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
      expression: "18",
      loc: [4, 15],
      isContextArrow: false
    }
  ],
  msg: {
    template: "User must be at least #{min} years old, but was #{age}",
    loc: [2, 7]
  }
}
```

### Example 2: Context Arrow Function

```typescript
// Original source code
testy(ctx => ctx.user.age > 18)
  .msg("User must be at least #{min} years old, but was #{age}")
  .with("age", ctx => ctx.user.age)
  .with("min", 18);

// Resulting TestyAST (arrow bodies only)
{
  validation: {
    expression: "ctx.user.age > 18",
    loc: [1, 6],
    isContextArrow: true
  },
  with: [
    {
      name: "age",
      expression: "ctx.user.age",
      loc: [3, 15],
      isContextArrow: true
    },
    {
      name: "min",
      expression: "18",
      loc: [4, 15],
      isContextArrow: false
    }
  ],
  msg: {
    template: "User must be at least #{min} years old, but was #{age}",
    loc: [2, 7]
  }
}
```

## See Also

- [Layered Architecture](./testy-layered-architecture.md)
- [Transformation Architecture](./testy-transformation-architecture.md)
- [Expression Node Generator](./testy-expression-node-generator.md)
- [Testy Target Schema](./testy-target-schema.md)
