# validation: TestyDSL Parser

This document outlines the process of extracting information from testy DSL in the source code to create a TestyAST structure.

## Overview

The VeriryDSL parser visits Babel AST nodes to extract information for building the TestyAST:

```javascript
testy(x > 5)
  .msg("Value must be greater than 5")
  .with("x", value)
  .throws(ValidationError);
```

It converts these DSL call-chains into a unified data structure for later processing stages.

## TestyAST Structure

```typescript
interface TestyAST {
  validation: {
    expression: string;    // Expression to verify
    loc: [number, number]; // Source location [line, column]
    isContextArrow: boolean; // Whether this is a context arrow function
  };
  msg?: {
    template: string;      // Message template
    loc: [number, number]; // Source location
  };
  with: Array<{
    name: string;          // Context variable name
    expression: string;    // Value expression
    loc: [number, number]; // Source location
    isContextArrow: boolean; // Whether this is a context arrow function
  }>;
  throws?: {
    errorType: string;     // Error type to expect
    loc?: [number, number]; // Source location
  };
  enabled?: boolean;       // Whether validation is enabled
}
```

## DSL Parsing Process

### 1. Entry Point

```typescript
function parseTestyDSL(path: NodePath): TestyAST | null {
  try {
    // Check if path is a valid testy call
    if (!isValidTestyCall(path)) {
      throw new UserError({
        code: 'NOT_A_TESTY_CALL',
        message: 'Not a testy() call',
        details: { path: path.toString() }
      });
    }
    
    // Extract TestyAST
    const testyAST = parseDSL(path);
    
    // Validate structure
    validateTestyAST(testyAST);
    
    return testyAST;
  } catch (error) {
    // Handle errors according to type
    if (error instanceof ValidationError) {
      throw error; // Bubble up validation errors
    } else if (error instanceof UserError) {
      reportUserError(error);
      return null;
    } else {
      // Handle internal errors
      let unexpectedError;
      
      if (error instanceof InternalError) {
        unexpectedError = error;
      } else {
        unexpectedError = new DslParserError({
          code: 'DSL_PARSING_FAILED',
          message: 'Failed to parse testy DSL',
          details: {
            path: path.toString(),
            originalError: error
          }
        });
      }
      
      reportUnexpectedError(unexpectedError);
      return null;
    }
  }
}
```

### 2. Identifying Testy Calls

The system uses a sophisticated approach to identify Testy validation calls, supporting multiple usage patterns:

```typescript
/**
 * Determines if a NodePath represents a Testy validation call that should be transformed.
 * 
 * @param path Babel NodePath to check
 * @returns true if this call should be transformed, false otherwise
 */
function isTestyCall(path: NodePath): boolean {
  // Basic structure checks
  if (!path.isCallExpression()) return false;
  
  // Ensure we have exactly one argument (the validation expression)
  const args = path.get('arguments');
  if (args.length !== 1) return false;
  
  // Only handle direct identifiers as callees for now
  const callee = path.get('callee');
  if (!callee.isIdentifier()) return false;
  
  const name = callee.node.name;
  
  // Lazily analyze bindings the first time we need them
  if (!testyBindings) {
    const program = path.scope.getProgramParent().path;
    testyBindings = analyzeTestyBindings(program);
  }
  
  // Check if the name is in any of our identified sets
  return (
    testyBindings.officialFactories.has(name) ||
    testyBindings.clientFactories.has(name) ||
    testyBindings.directImports.has(name)
  );
}
```

#### 2.1 Binding Analysis

The system analyzes import declarations and variable assignments to identify Testy validation functions:

```typescript
/**
 * Analyze a program to identify all possible Testy function bindings.
 */
function analyzeTestyBindings(program: NodePath<t.Program>): TestyBindings {
  const officialFactories = new Set<string>();
  const clientFactories = new Set<string>();
  const directImports = new Set<string>();
  
  program.traverse({
    ImportDeclaration(path) {
      const source = path.node.source.value;
      
      // OFFICIAL PACKAGE HANDLING (non-configurable)
      if (source.startsWith('@cmdr-dev/testy')) {
        // Find createTesty imports
        path.node.specifiers.forEach(specifier => {
          const importedName = t.isImportSpecifier(specifier) && t.isIdentifier(specifier.imported) 
            ? specifier.imported.name 
            : 'default';
          
          if (importedName === 'createTesty' || importedName === 'default') {
            const localName = specifier.local.name;
            
            // Track factory usage
            trackFactoryCalls(path, localName, officialFactories);
          }
        });
      }
      
      // CLIENT FACTORY HANDLING (configurable)
      if (config.clientFactories.modulePatterns.some(pattern => source.includes(pattern))) {
        path.node.specifiers.forEach(specifier => {
          const localName = specifier.local.name;
          
          // Check if this import matches any of our factory function names
          if (config.clientFactories.functionNames.some(name => 
              localName === name || localName.includes(name))) {
            
            // Track usage of this client factory
            trackFactoryCalls(path, localName, clientFactories);
          }
        });
      }
      
      // DIRECT IMPORT HANDLING (configurable)
      if (config.directImports.modulePatterns.some(pattern => source.includes(pattern))) {
        path.node.specifiers.forEach(specifier => {
          if (specifier.local) {
            directImports.add(specifier.local.name);
          }
        });
      }
    }
  });
  
  return { officialFactories, clientFactories, directImports };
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

The system supports customizing client factory and direct import patterns through a configuration file:

```typescript
// Default configuration
const DEFAULT_CONFIG = {
  clientFactories: {
    modulePatterns: ['/testy'],
    functionNames: ['getTesty']
  },
  directImports: {
    modulePatterns: ['testies']
  },
  debug: {
    logBindingResolution: false
  }
};
```

Example `.testyrc.json` configuration:

```json
{
  "clientFactories": {
    "modulePatterns": ["/testy", "/validation"],
    "functionNames": ["getTesty", "createValidator"]
  },
  "directImports": {
    "modulePatterns": ["testies", "validators"]
  },
  "debug": {
    "logBindingResolution": true
  }
}
```

#### 2.4 Supported Usage Patterns

The system supports three main usage patterns:

1. **Official Package Factory**:
   ```typescript
   import { createTesty } from '@cmdr-dev/testy';
   const assert = createTesty();
   assert(x > 5);
   ```

2. **Custom Factory Function**:
   ```typescript
   import { getTesty } from './utils/testy';
   const verify = getTesty();
   verify(x > 5);
   ```

3. **Direct Import**:
   ```typescript
   import { validate } from './my-testies';
   validate(x > 5);
   ```

#### 2.5 Runtime Safety

For calls that aren't properly transformed, a runtime error provides clear guidance:

```typescript
export function testy(predicateExpr: any): any {
  // Get current module info
  const stack = new Error().stack || '';
  const moduleMatch = stack.match(/at\s+(.+)\s+\((.+\.js):(\d+):(\d+)\)/);
  const modulePath = moduleMatch?.[2] || 'unknown';
  
  // Only show error once per module
  if (!shownErrorModules.has(modulePath)) {
    shownErrorModules.add(modulePath);
    
    throw new Error(
      'Testy call not transformed! This runtime error means the Babel plugin ' +
      'did not transform this testy() call during build.\n\n' +
      'Source location: ' + modulePath + '\n\n' +
      'Make sure your calls follow one of the supported patterns...'
    );
  } else {
    // Simpler subsequent error for the same module
    throw new Error(
      `Testy call not transformed at ${modulePath}`
    );
  }
}
```

### 3. TestyAST extraction

```typescript
function parseDSL(callExprPath: NodePath): TestyAST {
  // Get testy expression
  const args = callExprPath.get('arguments');
  
  if (!args.length) {
    throw new UserError({
      code: 'MISSING_TESTY_EXPRESSION',
      message: 'Missing validation expression',
      details: { path: callExprPath.toString() }
    });
  }
  
  // Check if this is a context arrow function
  const isContextArrow = isContextArrowFunction(args[0]);
  
  // Create basic testyAST structure
  const testyAST: TestyAST = {
    validation: {
      expression: args[0].toString(),
      loc: getSourceLocation(args[0]),
      isContextArrow
    },
    with: []
  };
  
  // Find DSL methods
  findDslMethods(callExprPath, testyAST);
  
  return testyAST;
}

/**
 * Determines if a node is a context arrow function.
 * A context arrow function must:
 * - Be an arrow function
 * - Have exactly one parameter
 * - The parameter must be named 'ctx'
 */
function isContextArrowFunction(path: NodePath): boolean {
  if (!path.isArrowFunctionExpression()) {
    return false;
  }
  
  const params = path.get('params');
  
  // Must have exactly one parameter
  if (params.length !== 1) {
    throw new UserError({
      code: 'INVALID_CONTEXT_ARROW',
      message: 'Context arrow functions must have exactly one parameter',
      details: { path: path.toString() }
    });
  }
  
  // The parameter must be an identifier
  const param = params[0];
  if (!param.isIdentifier()) {
    throw new UserError({
      code: 'INVALID_CONTEXT_ARROW',
      message: 'Context arrow function parameter must be an identifier',
      details: { path: path.toString() }
    });
  }
  
  // The parameter must be named 'ctx'
  if (param.node.name !== 'ctx') {
    throw new UserError({
      code: 'INVALID_CONTEXT_ARROW',
      message: 'Context arrow function parameter must be named "ctx"',
      details: { 
        path: path.toString(),
        paramName: param.node.name
      }
    });
  }
  
  return true;
}
```

### 4. TestyDSL Method Processing

```typescript
function findDslMethods(rootPath: NodePath, testyAST: TestyAST): void {
  let currentPath = rootPath;
  
  // Follow the call-chain
  while (true) {
    const parentPath = currentPath.parentPath;
    
    if (!parentPath || !parentPath.isCallExpression() || 
        !isDslMethodCall(parentPath)) {
      break;
    }
    
    processDslMethod(parentPath, testyAST);
    currentPath = parentPath;
  }
}

function processDslMethod(methodPath: NodePath, testyAST: TestyAST): void {
  const callee = methodPath.get('callee');
  
  if (!callee.isMemberExpression()) {
    return;
  }
  
  const property = callee.get('property');
  
  if (!property.isIdentifier()) {
    return;
  }
  
  const methodName = property.node.name;
  const args = methodPath.get('arguments');
  
  switch (methodName) {
    case 'msg':
      processMsgMethod(args, testyAST);
      break;
    case 'with':
      processWithMethod(args, testyAST);
      break;
    case 'throws':
      processThrowsMethod(args, testyAST);
      break;
  }
}
```

### 5. Method-Specific Processing

```typescript
function processMsgMethod(args: NodePath[], testyAST: TestyAST): void {
  if (args.length < 1 || !args[0].isStringLiteral()) {
    throw new UserError({
      code: 'INVALID_MSG_ARGS',
      message: 'Message template must be a string',
      details: { args: args.map(a => a.toString()) }
    });
  }
  
  testyAST.msg = {
    template: args[0].node.value,
    loc: getSourceLocation(args[0])
  };
}

function processWithMethod(args: NodePath[], testyAST: TestyAST): void {
  if (args.length < 2 || !args[0].isStringLiteral()) {
    throw new UserError({
      code: 'INVALID_WITH_ARGS',
      message: 'With expressions must have name and expression',
      details: { args: args.map(a => a.toString()) }
    });
  }
  
  const name = args[0].node.value;
  
  // Check for duplicate names
  const duplicate = testyAST.with.find(w => w.name === name);
  if (duplicate) {
    throw new UserError({
      code: 'DUPLICATE_WITH_NAME',
      message: `Duplicate with name: ${name}`,
      details: { 
        name,
        existing: duplicate,
        newValue: args[1].toString()
      }
    });
  }
  
  // Check if this is a context arrow function
  const isContextArrow = isContextArrowFunction(args[1]);
  
  testyAST.with.push({
    name,
    expression: args[1].toString(),
    loc: getSourceLocation(args[1]),
    isContextArrow
  });
}

function processThrowsMethod(args: NodePath[], testyAST: TestyAST): void {
  if (args.length < 1) {
    throw new UserError({
      code: 'INVALID_THROWS_ARGS',
      message: 'Throws requires an error type',
      details: { args: args.map(a => a.toString()) }
    });
  }
  
  testyAST.throws = {
    errorType: args[0].toString(),
    loc: getSourceLocation(args[0])
  };
}
```

### 6. TestyAST Validation

```typescript
function validateTestyAST(testyAST: TestyAST): void {
  // testyAST is required
  if (!testyAST.validation || !testyAST.validation.expression) {
    throw new UserError({
      code: 'MISSING_TESTY_EXPRESSION',
      message: 'Missing validation expression',
      details: { testyAST }
    });
  }
  
  // Template variables must be in with expressions
  if (testyAST.msg) {
    const templateVars = extractTemplateVariables(testyAST.msg.template);
    
    for (const variable of templateVars) {
      const found = testyAST.with.some(w => w.name === variable);
      
      if (!found) {
        throw new UserError({
          code: 'MISSING_WITH_VARIABLE',
          message: `Message template variable not found: ${variable}`,
          details: { 
            variable,
            template: testyAST.msg.template,
            withVariables: testyAST.with.map(w => w.name)
          }
        });
      }
    }
  }
}

function extractTemplateVariables(template: string): string[] {
  const matches = template.match(/#{([^}]+)}/g) || [];
  return matches.map(m => m.slice(2, -1));
}
```

## Error Handling

The source DSL parser follows Testy's three-tier error handling approach:

### 1. ValidationError

Not typically thrown during parsing, but will be passed through if encountered.

### 2. UserError

For developer mistakes in the DSL structure:

```typescript
// Missing validation expression
throw new UserError({
  code: 'MISSING_TESTY_EXPRESSION',
  message: 'Missing validation expression',
  details: { testySource }
});

// Invalid DSL method arguments
throw new UserError({
  code: 'INVALID_MSG_ARGS',
  message: 'Message template must be a string',
  details: { args: args.map(a => a.toString()) }
});

// Duplicate with names
throw new UserError({
  code: 'DUPLICATE_WITH_NAME',
  message: `Duplicate with name: ${name}`,
  details: { name, existing, newValue }
});
```

### 3. InternalError

For bugs in the parser implementation:

```typescript
// AST traversal errors
throw new DslParserError({
  code: 'BABEL_TRAVERSAL_FAILED',
  message: 'Failed to traverse AST',
  details: { node, originalError: error }
});

// Unexpected node types
throw new DslParserError({
  code: 'UNEXPECTED_NODE_TYPE',
  message: `Unexpected node type: ${node.type}`,
  details: { node, expectedType: 'CallExpression' }
});
```

## Implementation Examples

### Example 1: Regular Expression

```typescript
// Original source code
testy(user.age > 18)
  .msg("User must be at least #{min} years old, but was #{age}")
  .with("age", user.age)
  .with("min", 18);

// Parsing process
const callExprPath = findCall(babelAST);
const testyAST = parseTestyDSL(callExprPath);

// Resulting TestyAST
{
  validation: {
    expression: "user.age > 18",
    loc: [1, 8],
    isContextArrow: false
  },
  msg: {
    template: "User must be at least #{min} years old, but was #{age}",
    loc: [2, 3]
  },
  with: [
    {
      name: "age",
      expression: "user.age",
      loc: [3, 8],
      isContextArrow: false
    },
    {
      name: "min",
      expression: "18",
      loc: [4, 7],
      isContextArrow: false
    }
  ]
}
```

### Example 2: Context Arrow Function

```typescript
// Original source code
testy(ctx => ctx.user.age > 18)
  .msg("User must be at least #{min} years old, but was #{age}")
  .with("age", ctx => ctx.user.age)
  .with("min", 18);

// Parsing process
const callExprPath = findCall(babelAST);
const testyAST = parseTestyDSL(callExprPath);

// Resulting TestyAST
{
  validation: {
    expression: "ctx => ctx.user.age > 18",
    loc: [1, 8],
    isContextArrow: true
  },
  msg: {
    template: "User must be at least #{min} years old, but was #{age}",
    loc: [2, 3]
  },
  with: [
    {
      name: "age",
      expression: "ctx => ctx.user.age",
      loc: [3, 8],
      isContextArrow: true
    },
    {
      name: "min",
      expression: "18",
      loc: [4, 7],
      isContextArrow: false
    }
  ]
}
```

## See Also

- [Layered Architecture](./testy-layered-architecture.md)
- [Expression Node Generator](./testy-expression-node-generator.md)
- [Testy Target Schema](./testy-target-schema.md)
