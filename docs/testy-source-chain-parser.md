# Testy: Source Chain Parser

## Overview

The source chain parser extracts structured information from verify() method chains in the AST. It produces a SourceChain structure that captures the essential elements of the verification without any implementation details.

## SourceChain Structure

```typescript
interface SourceChain {
  verify: {
    expression: string;        // The main verification expression
    loc: [number, number];     // [line, column]
  };
  
  msg?: {
    template: string;          // Message with #{var} placeholders
    loc: [number, number];     // [line, column]
  };
  
  with: Array<{
    name: string;             // Variable name in context
    expression: string;       // Expression to evaluate
    loc: [number, number];    // [line, column]
  }>;
  
  enabled?: boolean;          // Whether verification is enabled
}
```

## Chain Parsing Process

### 1. Entry Point

```typescript
function parseVerifyChain(astNode: BabelNodePath): SourceChain {
  // Validate it's a verify() call
  if (!isVerifyCall(astNode)) {
    throw new Error('Not a verify() call');
  }
  
  // Extract chain elements
  const chain = extractChainElements(astNode);
  
  // Validate chain structure
  validateChain(chain);
  
  return chain;
}
```

### 2. Chain Element Extraction

```typescript
function extractChainElements(node: BabelNodePath): SourceChain {
  // Start with verify() call
  const verifyCall = node.get('callee');
  const verifyArgs = node.get('arguments');
  
  // Extract main expression
  const mainExpr = verifyArgs[0];
  const chain: SourceChain = {
    verify: {
      expression: mainExpr.getSource(),
      loc: [mainExpr.node.loc.start.line, mainExpr.node.loc.start.column]
    },
    with: []
  };
  
  // Walk up the chain collecting method calls
  let current = node;
  while (current.parentPath && isChainedCall(current.parentPath)) {
    const method = current.parentPath.get('callee').node.property.name;
    const args = current.parentPath.get('arguments');
    
    switch (method) {
      case 'msg':
        chain.msg = {
          template: args[0].evaluate().value,
          loc: [args[0].node.loc.start.line, args[0].node.loc.start.column]
        };
        break;
        
      case 'with':
        chain.with.push({
          name: args[0].evaluate().value,
          expression: args[1].getSource(),
          loc: [args[1].node.loc.start.line, args[1].node.loc.start.column]
        });
        break;
    }
    
    current = current.parentPath;
  }
  
  return chain;
}
```

### 3. Chain Validation

```typescript
function validateChain(chain: SourceChain): void {
  // Verify expression is required
  if (!chain.verify?.expression) {
    throw new Error('Missing verification expression');
  }
  
  // Message template must be a string if present
  if (chain.msg && typeof chain.msg.template !== 'string') {
    throw new Error('Message template must be a string');
  }
  
  // With expressions must have names and expressions
  for (const w of chain.with) {
    if (!w.name || !w.expression) {
      throw new Error('With expressions must have name and expression');
    }
    
    // Names must be unique
    const nameCount = chain.with.filter(x => x.name === w.name).length;
    if (nameCount > 1) {
      throw new Error(`Duplicate with name: ${w.name}`);
    }
  }
}
```

## AST Patterns

The parser recognizes these AST patterns:

### 1. Basic Verify Call
```typescript
verify(x > 5)

// AST Structure:
CallExpression {
  callee: Identifier('verify'),
  arguments: [
    BinaryExpression('>')
  ]
}
```

### 2. With Message
```typescript
verify(x > 5)
  .msg('Value must be greater than 5')

// AST Structure:
CallExpression {
  callee: MemberExpression {
    object: CallExpression,
    property: Identifier('msg')
  },
  arguments: [
    StringLiteral
  ]
}
```

### 3. With Expressions
```typescript
verify(value > min)
  .with('value', obj.prop)
  .with('min', config.minValue)

// AST Structure:
CallExpression {
  callee: MemberExpression {
    object: CallExpression,
    property: Identifier('with')
  },
  arguments: [
    StringLiteral,
    MemberExpression
  ]
}
```

## Error Handling

The parser provides detailed error messages:

```typescript
// Invalid verify call
throw new ParseError({
  phase: 'chain-parsing',
  code: 'INVALID_VERIFY',
  message: 'Not a valid verify() call',
  location: node.loc
});

// Invalid message template
throw new ParseError({
  phase: 'chain-parsing',
  code: 'INVALID_MSG',
  message: 'Message template must be a string literal',
  location: msgNode.loc
});

// Invalid with expression
throw new ParseError({
  phase: 'chain-parsing',
  code: 'INVALID_WITH',
  message: `Invalid with expression: ${details}`,
  location: withNode.loc
});
```

## Source Location Tracking

Each element in the SourceChain includes its source location:

```typescript
interface SourceLocation {
  line: number;    // 1-based line number
  column: number;  // 0-based column number
}

// Captured as [line, column] tuples in SourceChain
const loc: [number, number] = [node.loc.start.line, node.loc.start.column];
```

This location information is preserved throughout the transformation pipeline and used for:
- Error reporting
- Source mapping
- Debugging

## Usage Example

```typescript
// Input code
verify(user.age >= minAge)
  .msg('User age #{age} must be at least #{required}')
  .with('age', user.profile.age)
  .with('required', config.minAge);

// Parsed SourceChain
{
  verify: {
    expression: "user.age >= minAge",
    loc: [1, 7]
  },
  msg: {
    template: "User age #{age} must be at least #{required}",
    loc: [2, 3]
  },
  with: [
    {
      name: "age",
      expression: "user.profile.age",
      loc: [3, 3]
    },
    {
      name: "required",
      expression: "config.minAge",
      loc: [4, 3]
    }
  ],
  enabled: true
}
```

## See Also

- [Transformation Architecture](./testy-transformation-architecture.md)
- [Expression Node Generator](./testy-expression-node-generator.md)
- [Verify Expression Schema](./testy-verify-expr-schema.md)
