# Testy Type Checking and TypeScript Integration

## Overview

This document describes the type checking strategy for Testy, including the formal grammar for verification chains, the TypeScript type system design, and the optional TypeScript language service plugin that enhances developer experience.

## Formal Grammar and Chain Constraints

### Chain Grammar

The Testy verification chain follows this grammar:

```
verify_chain = verify() -> msg()? -> with()* -> (type_method | satisfies())*
```

Where:
- `verify()` - Must be the first call, takes any expression
- `msg()` - Optional, must immediately follow verify if present
- `with()` - Zero or more, used to define named values
- `type_method` - Type-specific methods like matches(), includes(), etc.
- `satisfies()` - General validation method

### Examples

```typescript
// Minimal chain
verify(value > 0)

// With message
verify(value > 0)
  .msg('Value must be positive')

// With named values
verify(userAge >= minAge)
  .with('userAge', user.age)
  .with('minAge', 18)

// Full chain
verify(email)
  .msg('Invalid email')
  .with('email', user.email)
  .matches(/^[^@]+@[^@]+$/)
  .satisfies(e => e.length < 255)
```

### Constraints

1. **Single verify()**: Each chain must have exactly one verify() call at the start
2. **Optional msg()**: At most one msg() call, must come immediately after verify()
3. **Multiple with()**: Zero or more with() calls after msg() (or verify() if no msg())
4. **Validation methods**: Type-specific methods and satisfies() come at the end
5. **No interleaving**: Methods must appear in the specified order

## VerifyChain Type System

### Base Interface

```typescript
interface VerifyChain<T> {
  // Core chain methods
  with(name: string, expression: any): VerifyChain<T>;
  msg(template: string): VerifyChain<T>;
  satisfies<R>(predicate: (value: T) => R | ValidationResult): VerifyChain<T>;
}
```

### Type-Specific Chains

```typescript
interface StringVerifyChain<T extends string> extends VerifyChain<T> {
  matches(pattern: RegExp): StringVerifyChain<T>;
  startsWith(prefix: string): StringVerifyChain<T>;
  endsWith(suffix: string): StringVerifyChain<T>;
  includes(substring: string): StringVerifyChain<T>;
  length(len: number): StringVerifyChain<T>;
}

interface ArrayVerifyChain<T extends any[]> extends VerifyChain<T> {
  includes(item: any): ArrayVerifyChain<T>;
  length(len: number): ArrayVerifyChain<T>;
  contains(predicate: (item: any) => boolean): ArrayVerifyChain<T>;
  every(predicate: (item: any) => boolean): ArrayVerifyChain<T>;
  some(predicate: (item: any) => boolean): ArrayVerifyChain<T>;
}

interface ObjectVerifyChain<T extends object> extends VerifyChain<T> {
  hasProperty(key: string | symbol, value?: any): ObjectVerifyChain<T>;
  hasProperties(props: Record<string, any>): ObjectVerifyChain<T>;
}

interface PromiseVerifyChain<T extends Promise<U>, U> extends VerifyChain<T> {
  resolves(): Promise<VerifyChain<U>>;
  rejects(): Promise<VerifyChain<Error>>;
  eventually(timeout?: number): Promise<VerifyChain<U>>;
}
```

## Type Design Decisions

### The `any` Type Decision

Testy uses `any` as the input type for both `verify()` and `with()`:

```typescript
function verify(expression: any): VerifyChain<any>;

interface VerifyChain<T> {
  with(name: string, expression: any): VerifyChain<T>;
  // ...
}
```

#### Rationale

1. **Expression Decomposition**: The primary reason for using `any` is to support the `with()` pattern:
   ```typescript
   verify(userAge >= minAge)
     .with('userAge', user.profile.age)
     .with('minAge', config.minAge)
   ```
   TypeScript cannot statically type `userAge` and `minAge` in the verify expression since they're defined later in the chain.

2. **Runtime Type Detection**: Instead of compile-time generics, Testy uses runtime type detection to provide appropriate methods:
   ```typescript
   verify("hello").matches(/^h/);  // String methods available
   verify([1,2,3]).includes(2);    // Array methods available
   ```

3. **Simplified API**: Avoids complex generic type signatures that would make the API harder to use and understand.

4. **Progressive Enhancement**: The TypeScript plugin can add compile-time checking while the base API remains simple.

### Trade-offs

**Benefits:**
- Simple, consistent API
- Supports expression decomposition pattern
- No complex generic type signatures
- Works in both JavaScript and TypeScript

**Limitations:**
- No compile-time type checking without the plugin
- Potential for runtime type errors
- Less IDE support without the plugin

## Runtime Type Inference

### Detection Mechanism

Testy performs runtime type detection to select the appropriate chain implementation:

```typescript
function verify(expression: any): VerifyChain<any> {
  const value = typeof expression === 'function' ? expression() : expression;

  if (typeof value === 'string') {
    return new StringVerifyChainImpl<string>(value, config);
  }

  if (Array.isArray(value)) {
    return new ArrayVerifyChainImpl<any[]>(value, config);
  }

  if (value instanceof Promise) {
    return new PromiseVerifyChainImpl<Promise<any>, any>(value, config);
  }

  if (value !== null && typeof value === 'object') {
    return new ObjectVerifyChainImpl<object>(value, config);
  }

  return new VerifyChainImpl<any>(value, config);
}
```

### Implementation Details

1. **Type Detection Order**: More specific types are checked first (string, array) before general types (object)
2. **Promise Handling**: Promise detection uses `instanceof` to ensure proper async handling
3. **Function Values**: Functions are executed if passed directly to verify()
4. **Null Safety**: Explicit null check prevents treating null as an object

### Chain Implementation

Each type-specific chain implements both base methods and type-specific methods:

```typescript
class StringVerifyChainImpl<T extends string> extends VerifyChainImpl<T>
  implements StringVerifyChain<T> {

  matches(pattern: RegExp): StringVerifyChain<T> {
    if (!pattern.test(this._value)) {
      throw new VerificationError({
        config: this._config,
        value: this._value,
        message: `Expected string to match pattern ${pattern}`
      });
    }
    return this;
  }

  // ... other string methods
}
```

## TypeScript Language Service Plugin

### Overview

The optional TypeScript plugin enhances developer experience by providing:
- IntelliSense for `with()` variables in `verify()` expressions
- Template string validation in `msg()` calls
- Hover information for with variables
- Go-to-definition support

### Architecture

```typescript
class TestyLanguageServicePlugin {
  create(info: ts.server.PluginCreateInfo) {
    const proxy = Object.create(null);

    // Hook into completions
    proxy.getCompletionsAtPosition = (fileName, position, options) => {
      const prior = info.languageService.getCompletionsAtPosition(
        fileName, position, options
      );

      // Detect if we're in a verify() expression
      const verifyChain = findContainingVerifyChain(fileName, position, info);
      if (!verifyChain) return prior;

      // Add with() variables to completions
      const withCompletions = extractWithVariables(verifyChain).map(v => ({
        name: v.name,
        kind: ts.ScriptElementKind.variableElement,
        sortText: '0',
        insertText: v.name
      }));

      return {
        ...prior,
        entries: [...(prior?.entries || []), ...withCompletions]
      };
    };

    // Hook into diagnostics for template validation
    proxy.getSemanticDiagnostics = (fileName) => {
      const prior = info.languageService.getSemanticDiagnostics(fileName);
      const templateDiags = validateTemplates(fileName, info);

      return [...prior, ...templateDiags];
    };

    return proxy;
  }
}
```

### Key Features

#### 1. Chain Detection

```typescript
function findContainingVerifyChain(
  fileName: string,
  position: number,
  info: ts.server.PluginCreateInfo
): VerifyChain | null {
  const sourceFile = info.languageService.getProgram()?.getSourceFile(fileName);
  if (!sourceFile) return null;

  // Find the node at the cursor position
  const node = findNodeAtPosition(sourceFile, position);

  // Walk up to find verify() call
  let current = node;
  while (current && !isVerifyCall(current)) {
    current = current.parent;
  }

  if (!current) return null;

  // Parse the chain structure
  return parseVerifyChain(current as ts.CallExpression);
}
```

#### 2. Chain Parsing

```typescript
interface ParsedChain {
  verifyCall: ts.CallExpression;
  msgCall?: ts.CallExpression;
  withCalls: Array<{
    name: string;
    expression: ts.Expression;
    node: ts.CallExpression;
  }>;
  validationCalls: ts.CallExpression[];
}

function parseVerifyChain(verifyCall: ts.CallExpression): ParsedChain {
  const chain: ParsedChain = {
    verifyCall,
    withCalls: [],
    validationCalls: []
  };

  let current = verifyCall;
  let state: 'verify' | 'msg' | 'with' | 'validation' = 'verify';

  // Follow chain structure according to grammar
  while (current.parent?.kind === ts.SyntaxKind.PropertyAccessExpression) {
    const propAccess = current.parent as ts.PropertyAccessExpression;
    const methodCall = propAccess.parent as ts.CallExpression;
    const methodName = propAccess.name.text;

    switch (state) {
      case 'verify':
        if (methodName === 'msg') {
          chain.msgCall = methodCall;
          state = 'msg';
        } else if (methodName === 'with') {
          chain.withCalls.push(parseWithCall(methodCall));
          state = 'with';
        } else {
          chain.validationCalls.push(methodCall);
          state = 'validation';
        }
        break;

      case 'msg':
        if (methodName === 'with') {
          chain.withCalls.push(parseWithCall(methodCall));
          state = 'with';
        } else {
          chain.validationCalls.push(methodCall);
          state = 'validation';
        }
        break;

      case 'with':
        if (methodName === 'with') {
          chain.withCalls.push(parseWithCall(methodCall));
        } else {
          chain.validationCalls.push(methodCall);
          state = 'validation';
        }
        break;

      case 'validation':
        chain.validationCalls.push(methodCall);
        break;
    }

    current = methodCall;
  }

  return chain;
}
```

#### 3. Template Validation

```typescript
function validateTemplates(
  fileName: string,
  info: ts.server.PluginCreateInfo
): ts.Diagnostic[] {
  const diagnostics: ts.Diagnostic[] = [];
  const sourceFile = info.languageService.getProgram()?.getSourceFile(fileName);
  if (!sourceFile) return diagnostics;

  // Find all verify chains
  const chains = findAllVerifyChains(sourceFile);

  for (const chain of chains) {
    if (chain.msgCall) {
      const template = extractStringLiteral(chain.msgCall.arguments[0]);
      if (template) {
        validateTemplateVariables(template, chain.withCalls, diagnostics);
      }
    }
  }

  return diagnostics;
}

function validateTemplateVariables(
  template: string,
  withCalls: Array<{name: string}>,
  diagnostics: ts.Diagnostic[]
) {
  const regex = /#{(\w+)}/g;
  let match;

  while ((match = regex.exec(template)) !== null) {
    const varName = match[1];
    if (!withCalls.some(w => w.name === varName)) {
      diagnostics.push({
        file: sourceFile,
        start: match.index,
        length: match[0].length,
        messageText: `Variable '${varName}' not defined in with() calls`,
        category: ts.DiagnosticCategory.Error,
        code: 9999
      });
    }
  }
}
```

#### 4. IntelliSense Integration

```typescript
function getCompletionsInVerifyExpression(
  position: number,
  chain: ParsedChain
): ts.CompletionEntry[] {
  // Extract all with variable names
  const withVars = chain.withCalls.map(w => w.name);

  return withVars.map(name => ({
    name,
    kind: ts.ScriptElementKind.variableElement,
    kindModifiers: '',
    sortText: '0', // Show these first
    insertText: name,
    documentation: `From with('${name}', ...)`,
    hasAction: true // Enable "auto-import" style actions
  }));
}
```

### Limitations

1. **Single File Analysis**: The plugin only analyzes within a single file
2. **Static Strings**: Only works with string literal names in with() calls
3. **No Type Inference**: Doesn't infer types of with() expressions
4. **Basic Validation**: Only validates template variable existence, not types

## Installation and Configuration

### NPM Package

```bash
npm install --save-dev @cmdr-dev/testy-typescript-plugin
```

### TypeScript Configuration

```json
// tsconfig.json
{
  "compilerOptions": {
    "plugins": [
      {
        "name": "@cmdr-dev/testy-typescript-plugin"
      }
    ]
  }
}
```

### VS Code Setup

```json
// .vscode/settings.json
{
  "typescript.tsserver.pluginPaths": [
    "node_modules/@cmdr-dev/testy-typescript-plugin"
  ],
  "typescript.enablePromptUseWorkspaceTsdk": true
}
```

### Workspace TypeScript

For monorepo setups, ensure VS Code uses the workspace TypeScript version:

1. Open Command Palette (Cmd/Ctrl + Shift + P)
2. Run "TypeScript: Select TypeScript Version"
3. Choose "Use Workspace Version"

### Troubleshooting

Common issues and solutions:

1. **Plugin Not Loading**
   - Verify TypeScript version compatibility (requires TS 4.0+)
   - Check VS Code is using workspace TypeScript
   - Restart VS Code after configuration changes

2. **No IntelliSense**
   - Ensure cursor is within a verify() expression
   - Check that with() calls use string literals
   - Verify plugin is listed in tsconfig.json

3. **Template Validation Not Working**
   - Confirm msg() uses string literals (not variables)
   - Check that template uses #{var} syntax

## Implementation Details

### Performance Considerations

1. **Caching**: Chain analysis results are cached per verify() call
2. **Lazy Parsing**: Only parses chains when needed
3. **Incremental Updates**: Reuses previous analysis when possible
4. **Minimal Overhead**: Plugin only activates for Testy-related code

### Error Handling

The plugin gracefully handles errors to avoid disrupting the IDE:

```typescript
try {
  const result = analyzeChain(node);
  return processResult(result);
} catch (error) {
  logger.error('Testy plugin error:', error);
  return prior; // Fall back to default behavior
}
```

### Debugging

Enable plugin debugging in VS Code:

```json
// .vscode/launch.json
{
  "version": "0.2.0",
  "configurations": [
    {
      "name": "Debug TS Server Plugin",
      "type": "node",
      "request": "attach",
      "protocol": "inspector",
      "port": 7777,
      "sourceMaps": true,
      "outFiles": ["${workspaceFolder}/node_modules/@cmdr-dev/testy-typescript-plugin/dist/**/*.js"]
    }
  ]
}
```

Set environment variable before starting VS Code:
```bash
TSS_DEBUG=7777 code .
```

## Future Considerations

### Potential Enhancements

1. **Type Inference**: Infer types of with() expressions for better checking
2. **Cross-file Analysis**: Support with() variables defined in other files
3. **Smart Rename**: Support renaming with() variables across chain
4. **Code Actions**: Quick fixes for common issues
5. **Advanced Diagnostics**: Type compatibility checking in expressions

### API Evolution

As the library evolves, the type system may be enhanced with:

1. **Generic Type Parameters**: Optional type parameters for verify()
2. **Type Guards**: Custom type guard integration
3. **Extension Types**: Support for custom chain extensions
4. **Async Type Handling**: Better Promise type inference

### Community Extensions

The plugin architecture allows for community contributions:

1. **Custom Chain Methods**: Support for library extensions
2. **Framework Integration**: React, Vue, Angular specific features
3. **Testing Framework Support**: Jest, Vitest matcher integration
4. **Linting Rules**: ESLint plugin for Testy best practices

## Related Documentation

- [Testy Architecture](./testy-architecture.md)
- [Babel Transformation](./testy-babel-transformation.md)
- [Developer Guide](./testy-developer-guide.md)
- [Extension System](./testy-extending.md)
