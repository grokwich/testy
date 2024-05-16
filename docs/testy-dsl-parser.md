# Testy: VerifyDSL Parser

This document outlines the process of extracting information from verification DSL in the source code to create a VerifyAST structure.

## Overview

The VeriryDSL parser visits Babel AST nodes to extract information for building the VerifyAST:

```javascript
verify(x > 5)
  .msg("Value must be greater than 5")
  .with("x", value)
  .throws(ValidationError);
```

It converts these DSL call-chains into a unified data structure for later processing stages.

## VerifyAST Structure

```typescript
interface VerifyAST {
  verify: {
    expression: string;    // Expression to verify
    loc: [number, number]; // Source location [line, column]
  };
  msg?: {
    template: string;      // Message template
    loc: [number, number]; // Source location
  };
  with: Array<{
    name: string;          // Context variable name
    expression: string;    // Value expression
    loc: [number, number]; // Source location
  }>;
  throws?: {
    errorType: string;     // Error type to expect
    loc?: [number, number]; // Source location
  };
  enabled?: boolean;       // Whether verification is enabled
}
```

## DSL Parsing Process

### 1. Entry Point

```typescript
function parseVerifyDSL(path: NodePath): VerifyAST | null {
  try {
    // Check if path is a valid verify call
    if (!isValidVerifyCall(path)) {
      throw new UserError({
        code: 'NOT_A_VERIFY_CALL',
        message: 'Not a verify() call',
        details: { path: path.toString() }
      });
    }
    
    // Extract VerifyAST
    const verifyAST = parseDSL(path);
    
    // Validate structure
    validateVerifyAST(verifyAST);
    
    return verifyAST;
  } catch (error) {
    // Handle errors according to type
    if (error instanceof VerificationError) {
      throw error; // Bubble up verification errors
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
          message: 'Failed to parse verification DSL',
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

### 2. Verify Check

```typescript
function isValidVerifyCall(path: NodePath): boolean {
  if (!path.isCallExpression()) {
    return false;
  }
  
  const callee = path.get('callee');
  
  if (callee.isIdentifier() && callee.node.name === 'verify') {
    return true;
  }
  
  return false;
}
```

### 3. VerifyAST extraction

```typescript
function parseDSL(callExprPath: NodePath): VerifyAST {
  // Get verify expression
  const args = callExprPath.get('arguments');
  
  if (!args.length) {
    throw new UserError({
      code: 'MISSING_VERIFY_EXPRESSION',
      message: 'Missing verification expression',
      details: { path: callExprPath.toString() }
    });
  }
  
  // Create basic verifyAST structure
  const verifyAST: VerifyAST = {
    verify: {
      expression: args[0].toString(),
      loc: getSourceLocation(args[0])
    },
    with: []
  };
  
  // Find DSL methods
  findDslMethods(callExprPath, verifyAST);
  
  return verifyAST;
}
```

### 4. VerifyDSL Method Processing

```typescript
function findDslMethods(rootPath: NodePath, verifyAST: VerifyAST): void {
  let currentPath = rootPath;
  
  // Follow the call-chain
  while (true) {
    const parentPath = currentPath.parentPath;
    
    if (!parentPath || !parentPath.isCallExpression() || 
        !isDslMethodCall(parentPath)) {
      break;
    }
    
    processDslMethod(parentPath, verifyAST);
    currentPath = parentPath;
  }
}

function processDslMethod(methodPath: NodePath, verifyAST: VerifyAST): void {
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
      processMsgMethod(args, verifyAST);
      break;
    case 'with':
      processWithMethod(args, verifyAST);
      break;
    case 'throws':
      processThrowsMethod(args, verifyAST);
      break;
  }
}
```

### 5. Method-Specific Processing

```typescript
function processMsgMethod(args: NodePath[], verifyAST: VerifyAST): void {
  if (args.length < 1 || !args[0].isStringLiteral()) {
    throw new UserError({
      code: 'INVALID_MSG_ARGS',
      message: 'Message template must be a string',
      details: { args: args.map(a => a.toString()) }
    });
  }
  
  verifyAST.msg = {
    template: args[0].node.value,
    loc: getSourceLocation(args[0])
  };
}

function processWithMethod(args: NodePath[], verifyAST: VerifyAST): void {
  if (args.length < 2 || !args[0].isStringLiteral()) {
    throw new UserError({
      code: 'INVALID_WITH_ARGS',
      message: 'With expressions must have name and expression',
      details: { args: args.map(a => a.toString()) }
    });
  }
  
  const name = args[0].node.value;
  
  // Check for duplicate names
  const duplicate = verifyAST.with.find(w => w.name === name);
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
  
  verifyAST.with.push({
    name,
    expression: args[1].toString(),
    loc: getSourceLocation(args[1])
  });
}

function processThrowsMethod(args: NodePath[], verifyAST: VerifyAST): void {
  if (args.length < 1) {
    throw new UserError({
      code: 'INVALID_THROWS_ARGS',
      message: 'Throws requires an error type',
      details: { args: args.map(a => a.toString()) }
    });
  }
  
  verifyAST.throws = {
    errorType: args[0].toString(),
    loc: getSourceLocation(args[0])
  };
}
```

### 6. VerifyAST Validation

```typescript
function validateVerifyAST(verifyAST: VerifyAST): void {
  // verifyAST is required
  if (!verifyAST.verify || !verifyAST.verify.expression) {
    throw new UserError({
      code: 'MISSING_VERIFICATION_EXPRESSION',
      message: 'Missing verification expression',
      details: { verifyAST }
    });
  }
  
  // Template variables must be in with expressions
  if (verifyAST.msg) {
    const templateVars = extractTemplateVariables(verifyAST.msg.template);
    
    for (const variable of templateVars) {
      const found = verifyAST.with.some(w => w.name === variable);
      
      if (!found) {
        throw new UserError({
          code: 'MISSING_WITH_VARIABLE',
          message: `Message template variable not found: ${variable}`,
          details: { 
            variable,
            template: verifyAST.msg.template,
            withVariables: verifyAST.with.map(w => w.name)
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

### 1. VerificationError

Not typically thrown during parsing, but will be passed through if encountered.

### 2. UserError

For developer mistakes in the DSL structure:

```typescript
// Missing verification expression
throw new UserError({
  code: 'MISSING_VERIFICATION_EXPRESSION',
  message: 'Missing verification expression',
  details: { verifySource }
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

## Implementation Example

```typescript
// Original source code
verify(user.age > 18)
  .msg("User must be at least #{min} years old, but was #{age}")
  .with("age", user.age)
  .with("min", 18);

// Parsing process
const callExprPath = findVerifyCall(babelAST);
const verifyAST = parseVerifyDSL(callExprPath);

// Resulting VerifyAST
{
  verify: {
    expression: "user.age > 18",
    loc: [1, 8]
  },
  msg: {
    template: "User must be at least #{min} years old, but was #{age}",
    loc: [2, 3]
  },
  with: [
    {
      name: "age",
      expression: "user.age",
      loc: [3, 8]
    },
    {
      name: "min",
      expression: "18",
      loc: [4, 7]
    }
  ]
}
```

## See Also

- [Layered Architecture](./testy-layered-architecture.md)
- [Expression Node Generator](./testy-expression-node-generator.md)
- [Verify Target Schema](./testy-target-schema.md)
