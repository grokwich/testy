# Testy: Source Chain Parser

This document outlines the process of extracting information from verification chains in the source code to create a SourceChain structure.

## Overview

The source chain parser examines AST nodes to extract information from verification chains like:

```javascript
verify(x > 5)
  .msg("Value must be greater than 5")
  .with("x", value)
  .throws(ValidationError);
```

It converts these chains into a unified data structure for later processing stages.

## SourceChain Structure

```typescript
interface SourceChain {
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

## Chain Extraction Process

### 1. Entry Point

```typescript
function parseVerifyChain(path: NodePath): SourceChain | null {
  try {
    // Check if path is a valid verify call
    if (!isValidVerifyCall(path)) {
      throw new UserError({
        code: 'NOT_A_VERIFY_CALL',
        message: 'Not a verify() call',
        details: { path: path.toString() }
      });
    }
    
    // Extract chain components
    const chain = extractChain(path);
    
    // Validate structure
    validateChain(chain);
    
    return chain;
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
        unexpectedError = new ChainParserError({
          code: 'CHAIN_PARSING_FAILED',
          message: 'Failed to parse verification chain',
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

### 3. Chain Extraction

```typescript
function extractChain(callExprPath: NodePath): SourceChain {
  // Get verify expression
  const args = callExprPath.get('arguments');
  
  if (!args.length) {
    throw new UserError({
      code: 'MISSING_VERIFY_EXPRESSION',
      message: 'Missing verification expression',
      details: { path: callExprPath.toString() }
    });
  }
  
  // Create basic chain structure
  const chain: SourceChain = {
    verify: {
      expression: args[0].toString(),
      loc: getSourceLocation(args[0])
    },
    with: []
  };
  
  // Find chain methods
  findChainMethods(callExprPath, chain);
  
  return chain;
}
```

### 4. Chain Method Processing

```typescript
function findChainMethods(rootPath: NodePath, chain: SourceChain): void {
  let currentPath = rootPath;
  
  // Follow the chain
  while (true) {
    const parentPath = currentPath.parentPath;
    
    if (!parentPath || !parentPath.isCallExpression() || 
        !isChainMethodCall(parentPath)) {
      break;
    }
    
    processChainMethod(parentPath, chain);
    currentPath = parentPath;
  }
}

function processChainMethod(methodPath: NodePath, chain: SourceChain): void {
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
      processMsgMethod(args, chain);
      break;
    case 'with':
      processWithMethod(args, chain);
      break;
    case 'throws':
      processThrowsMethod(args, chain);
      break;
  }
}
```

### 5. Method-Specific Processing

```typescript
function processMsgMethod(args: NodePath[], chain: SourceChain): void {
  if (args.length < 1 || !args[0].isStringLiteral()) {
    throw new UserError({
      code: 'INVALID_MSG_ARGS',
      message: 'Message template must be a string',
      details: { args: args.map(a => a.toString()) }
    });
  }
  
  chain.msg = {
    template: args[0].node.value,
    loc: getSourceLocation(args[0])
  };
}

function processWithMethod(args: NodePath[], chain: SourceChain): void {
  if (args.length < 2 || !args[0].isStringLiteral()) {
    throw new UserError({
      code: 'INVALID_WITH_ARGS',
      message: 'With expressions must have name and expression',
      details: { args: args.map(a => a.toString()) }
    });
  }
  
  const name = args[0].node.value;
  
  // Check for duplicate names
  const duplicate = chain.with.find(w => w.name === name);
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
  
  chain.with.push({
    name,
    expression: args[1].toString(),
    loc: getSourceLocation(args[1])
  });
}

function processThrowsMethod(args: NodePath[], chain: SourceChain): void {
  if (args.length < 1) {
    throw new UserError({
      code: 'INVALID_THROWS_ARGS',
      message: 'Throws requires an error type',
      details: { args: args.map(a => a.toString()) }
    });
  }
  
  chain.throws = {
    errorType: args[0].toString(),
    loc: getSourceLocation(args[0])
  };
}
```

### 6. Chain Validation

```typescript
function validateChain(chain: SourceChain): void {
  // Verify expression is required
  if (!chain.verify || !chain.verify.expression) {
    throw new UserError({
      code: 'MISSING_VERIFICATION_EXPRESSION',
      message: 'Missing verification expression',
      details: { chain }
    });
  }
  
  // Template variables must be in with expressions
  if (chain.msg) {
    const templateVars = extractTemplateVariables(chain.msg.template);
    
    for (const variable of templateVars) {
      const found = chain.with.some(w => w.name === variable);
      
      if (!found) {
        throw new UserError({
          code: 'MISSING_WITH_VARIABLE',
          message: `Message template variable not found: ${variable}`,
          details: { 
            variable,
            template: chain.msg.template,
            withVariables: chain.with.map(w => w.name)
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

The source chain parser follows Testy's three-tier error handling approach:

### 1. VerificationError

Not typically thrown during parsing, but will be passed through if encountered.

### 2. UserError

For developer mistakes in the chain structure:

```typescript
// Missing verification expression
throw new UserError({
  code: 'MISSING_VERIFICATION_EXPRESSION',
  message: 'Missing verification expression',
  details: { chain }
});

// Invalid chain method arguments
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
throw new ChainParserError({
  code: 'AST_TRAVERSAL_FAILED',
  message: 'Failed to traverse AST',
  details: { node, originalError: error }
});

// Unexpected node types
throw new ChainParserError({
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
const callExprPath = findVerifyCall(ast);
const chain = parseVerifyChain(callExprPath);

// Resulting SourceChain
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
- [Verify Expression Schema](./testy-verify-expr-schema.md)
