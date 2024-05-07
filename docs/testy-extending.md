# Testy: Extension and Customization

## Overview

Testy provides several ways to extend its functionality with custom matchers and verifications. The extension system is designed to be type-safe, flexible, and integrate seamlessly with existing verification chains.

## Extension Architecture

Extensions in Testy can add new methods to verification chains based on the type of value being verified. All extensions must maintain compatibility with the core chain methods like `with()` and `msg()`.

### Core Extension Interface

```typescript
interface VerifyExtension<T> {
  name: string;
  typeGuard?: (value: unknown) => value is T;
  methods: Record<string, (this: VerifyChain<T>, ...args: any[]) => VerifyChain<T>>;
}

interface ExtensionRegistry {
  register<T>(extension: VerifyExtension<T>): void;
  getExtensionsForValue(value: unknown): VerifyExtension<any>[];
}
```

## Extension Mechanisms

Testy provides several approaches to extending its functionality:

1. **Basic Extension Registration**: Register extensions that add methods to verification chains
2. **Custom Class Extensions**: Create specialized verifications for domain objects
3. **Type-Specific Extensions**: Add methods that only appear for specific TypeScript types
4. **Chain-Aware Extensions**: Extensions that work with `with()` and other chain methods

### Basic Extension Registration

The simplest approach using the extension registry:

```typescript
// date-extensions.ts
import { VerifyExtension, VerifyChain, registerExtension } from '@cmdr-dev/testy';

// Define extension interface for better type hints
export interface DateVerifyChain<T extends Date> extends VerifyChain<T> {
  isBefore(date: Date): DateVerifyChain<T>;
  isAfter(date: Date): DateVerifyChain<T>;
  isBetween(start: Date, end: Date): DateVerifyChain<T>;
  isToday(): DateVerifyChain<T>;
  isSameDay(date: Date): DateVerifyChain<T>;
}

// Implement the extension
const dateVerifyExtension: VerifyExtension<Date> = {
  name: 'date',
  typeGuard: (value): value is Date => value instanceof Date,
  methods: {
    isBefore(this: VerifyChain<Date>, date: Date): VerifyChain<Date> {
      return this._satisfies({
        valid: value < date,
        message: `Expected date ${value} to be before ${date}`
      });
    },
    
    isAfter(this: VerifyChain<Date>, date: Date): VerifyChain<Date> {
      return this._satisfies({
        valid: value > date,
        message: `Expected date ${value} to be after ${date}`
      });
    },
    
    isBetween(this: VerifyChain<Date>, start: Date, end: Date): VerifyChain<Date> {
      return this._satisfies({
        valid: value >= start && value <= end,
        message: `Expected date ${value} to be between ${start} and ${end}`
      });
    },
    
    isToday(this: VerifyChain<Date>): VerifyChain<Date> {
      const today = new Date();
      today.setHours(0, 0, 0, 0);
      
      return this._satisfies({
        valid: (() => {
          const valueDate = new Date(value);
          valueDate.setHours(0, 0, 0, 0);
          return valueDate.getTime() === today.getTime();
        })(),
        message: `Expected date to be today`
      });
    },
    
    isSameDay(this: VerifyChain<Date>, other: Date): VerifyChain<Date> {
      return this._satisfies({
        valid: (() => {
          const v1 = new Date(value);
          const v2 = new Date(other);
          v1.setHours(0, 0, 0, 0);
          v2.setHours(0, 0, 0, 0);
          return v1.getTime() === v2.getTime();
        })(),
        message: `Expected dates to be on the same day`
      });
    }
  }
};

// Register the extension
registerExtension(dateVerifyExtension);

// Usage example:
// verify(new Date())
//   .isAfter(yesterday)
//   .isBefore(tomorrow)
//   .msg("Date should be today");
```

### Custom Class Extensions

For domain-specific classes, you can create specialized verifications that work automatically with the base `verify()` function:

```typescript
// user-extensions.ts
import { VerifyChain, registerExtension, VerifyExtension } from '@cmdr-dev/testy';

// Define a User class
class User {
  constructor(
    public id: string,
    public email: string,
    public name: string,
    public role: 'admin' | 'user' | 'guest',
    public lastLogin?: Date,
    public permissions: string[] = []
  ) {}
  
  hasPermission(permission: string): boolean {
    return this.permissions.includes(permission);
  }
  
  get isAdmin(): boolean {
    return this.role === 'admin';
  }
}

// Define type-specific chain for User objects
export interface UserVerifyChain<T extends User> extends VerifyChain<T> {
  hasValidEmail(): UserVerifyChain<T>;
  hasRole(role: string | string[]): UserVerifyChain<T>;
  hasPermission(permission: string): UserVerifyChain<T>;
  isActive(cutoffDays?: number): UserVerifyChain<T>;
  hasAllPermissions(permissions: string[]): UserVerifyChain<T>;
}

// Implement the extension
const userVerifyExtension: VerifyExtension<User> = {
  name: 'user',
  typeGuard: (value): value is User => value instanceof User,
  methods: {
    hasValidEmail(this: VerifyChain<User>): VerifyChain<User> {
      return this._satisfies({
        valid: /^[^@]+@[^@]+\.[^@]+$/.test(user.email),
        message: `Expected user to have valid email`
      });
    },
    
    hasRole(this: VerifyChain<User>, role: string | string[]): VerifyChain<User> {
      const roles = Array.isArray(role) ? role : [role];
      return this._satisfies({
        valid: roles.includes(user.role),
        message: `Expected user to have role ${roles.join(' or ')}`
      });
    },
    
    hasPermission(this: VerifyChain<User>, permission: string): VerifyChain<User> {
      return this._satisfies({
        valid: user.hasPermission(permission),
        message: `User lacks permission: ${permission}`
      });
    },
    
    hasAllPermissions(this: VerifyChain<User>, permissions: string[]): VerifyChain<User> {
      return this._satisfies({
        valid: permissions.every(p => user.hasPermission(p)),
        message: `User lacks some permissions: ${permissions.join(', ')}`
      });
    },
    
    isActive(this: VerifyChain<User>, cutoffDays = 30): VerifyChain<User> {
      const cutoff = new Date();
      cutoff.setDate(cutoff.getDate() - cutoffDays);
      
      return this._satisfies({
        valid: user.lastLogin !== undefined && user.lastLogin > cutoff,
        message: `User hasn't logged in within the last ${cutoffDays} days`
      });
    }
  }
};

// Register the extension
registerExtension(userVerifyExtension);

// Type augmentation for automatic type inference
declare module '@cmdr-dev/testy' {
  interface TypedVerifyChain<T> {
    T extends User ? UserVerifyChain<T> : VerifyChain<T>;
  }
}

// Export everything
export { User };

// Usage example:
// const user = new User('123', 'john@example.com', 'John Smith', 'admin', new Date());
// 
// verify(user)
//   .hasValidEmail()
//   .hasRole('admin')
//   .hasPermission('edit')
//   .isActive()
//   .with("loginDays", getDaysSinceLogin(user))
//   .msg('User validation failed. Last login was #{loginDays} days ago');
```

## TypeScript Integration

### Approach 1: Type Augmentation with Declaration Merging

This approach provides seamless typing with no explicit casts required:

```typescript
// date-extensions.ts
import { VerifyChain } from '@cmdr-dev/testy';

// Define the extension methods
export interface DateVerifyChain<T extends Date> extends VerifyChain<T> {
  isBefore(date: Date): DateVerifyChain<T>;
  isAfter(date: Date): DateVerifyChain<T>;
  isBetween(start: Date, end: Date): DateVerifyChain<T>;
  isToday(): DateVerifyChain<T>;
  isSameDay(date: Date): DateVerifyChain<T>;
}

// Augment the module declaration to add Date handling
declare module '@cmdr-dev/testy' {
  // Update TypedVerifyChain for conditional type resolution
  interface TypedVerifyChain<T> {
    T extends Date ? DateVerifyChain<T> : 
    T extends User ? UserVerifyChain<T> :
    VerifyChain<T>;
  }
}

// Implement and register extension as shown above
// ...
```

Usage:
```typescript
import { verify } from '@cmdr-dev/testy';
import './date-extensions'; // Import extension for side effects

function verifyDateRange(date: Date): void {
  // No cast needed - TypeScript automatically recognizes Date type
  verify(date)
    .isBetween(startDate, endDate)
    .with("dayOfWeek", date.getDay())
    .msg(`Date must be within the active period (got day #{dayOfWeek})`);
}
```

### Approach 2: Specialized Verify Functions

For more domain-specific verifications:

```typescript
// Create a specialized factory function
export function verifyDate<T extends Date>(date: T): DateVerifyChain<T> {
  return verify(date) as DateVerifyChain<T>;
}

export function verifyUser<T extends User>(user: T): UserVerifyChain<T> {
  return verify(user) as UserVerifyChain<T>;
}
```

Usage:
```typescript
import { verifyDate, verifyUser } from './custom-verifiers';

function checkDateRange(date: Date): void {
  verifyDate(date)
    .isBetween(startDate, endDate)
    .with("formatted", formatDate(date))
    .msg(`Date #{formatted} must be within the active period`);
}

function validateUser(user: User): void {
  verifyUser(user)
    .hasValidEmail()
    .isActive()
    .with("permissions", user.permissions)
    .msg("User validation failed with permissions: #{permissions}");
}
```

### Approach 3: Extended Verify Function

Another approach is to extend the verify function itself:

```typescript
import { verify as baseVerify, VerifyChain } from '@cmdr-dev/testy';

// Create a specialized verify function with custom type resolution
export function verify<T>(value: T): ExtendedVerifyChain<T> {
  // Call the base verify function
  const chain = baseVerify(value);
  
  // Add extension methods based on value type
  if (value instanceof Date) {
    Object.assign(chain, createDateMethods(chain));
  } else if (value instanceof User) {
    Object.assign(chain, createUserMethods(chain));
  }
  
  return chain as any;
}

type ExtendedVerifyChain<T> = 
  T extends Date ? DateVerifyChain<T> :
  T extends User ? UserVerifyChain<T> :
  VerifyChain<T>;

function createDateMethods(chain: VerifyChain<Date>) {
  return {
    isBefore(date: Date) { 
      return chain.satisfies(v => v < date);
    },
    isAfter(date: Date) { 
      return chain.satisfies(v => v > date);
    },
    isBetween(start: Date, end: Date) { 
      return chain.satisfies(v => v >= start && v <= end);
    }
  };
}
```

## Domain-Specific Extensions

The extension mechanism can be used for many domains. Here are some examples showing how extensions integrate with Testy's chain features:

### Network Extension Example

```typescript
// network-extensions.ts
import { VerifyExtension, VerifyChain, registerExtension } from '@cmdr-dev/testy';

// Define extension interface
export interface HttpResponseVerifyChain<T extends Response> extends VerifyChain<T> {
  hasStatus(status: number): HttpResponseVerifyChain<T>;
  hasContentType(contentType: string): HttpResponseVerifyChain<T>;
  hasHeader(name: string, value?: string): HttpResponseVerifyChain<T>;
  isJson(): HttpResponseVerifyChain<T>;
  isHtml(): HttpResponseVerifyChain<T>;
  hasJsonBody<B = any>(validator?: (body: B) => boolean): HttpResponseVerifyChain<T>;
}

// Implement the extension
const httpResponseExtension: VerifyExtension<Response> = {
  name: 'httpResponse',
  typeGuard: (value): value is Response => 
    value instanceof Response || (value && typeof value.status === 'number'),
  methods: {
    hasStatus(this: VerifyChain<Response>, status: number): VerifyChain<Response> {
      return this._satisfies({
        valid: res.status === status,
        message: `Expected response status to be ${status}`
      });
    },
    
    hasContentType(this: VerifyChain<Response>, contentType: string): VerifyChain<Response> {
      return this._satisfies({
        valid: (() => {
          const actualType = res.headers.get('content-type') || '';
          return actualType.includes(contentType);
        })(),
        message: `Expected content-type to include ${contentType}`
      });
    },
    
    hasHeader(this: VerifyChain<Response>, name: string, value?: string): VerifyChain<Response> {
      if (value === undefined) {
        return this._satisfies({
          valid: res.headers.has(name),
          message: `Expected response to have header ${name}`
        });
      }
      
      return this._satisfies({
        valid: res.headers.get(name) === value,
        message: `Expected header ${name} to be ${value}`
      });
    },
    
    isJson(this: VerifyChain<Response>): VerifyChain<Response> {
      return this.hasContentType('application/json');
    },
    
    isHtml(this: VerifyChain<Response>): VerifyChain<Response> {
      return this.hasContentType('text/html');
    },
    
    async hasJsonBody<B = any>(
      this: VerifyChain<Response>,
      validator?: (body: B) => boolean
    ): Promise<VerifyChain<Response>> {
      const result = await (async () => {
        try {
          const body = await res.json();
          return {
            valid: validator ? validator(body) : true,
            message: "Response should have valid JSON body"
          };
        } catch {
          return {
            valid: false,
            message: "Response should have valid JSON body"
          };
        }
      })();
      return this._satisfies(result);
    }
  }
};

// Register the extension
registerExtension(httpResponseExtension);

// Type augmentation
declare module '@cmdr-dev/testy' {
  interface TypedVerifyChain<T> {
    T extends Response ? HttpResponseVerifyChain<T> : VerifyChain<T>;
  }
}

// Usage example:
async function testEndpoint() {
  const response = await fetch('/api/users');
  
  await verify(response)
    .hasStatus(200)
    .isJson()
    .with("contentLength", response.headers.get('content-length'))
    .with("responseTime", getResponseTime(response))
    .msg('API endpoint failed: status=#{status}, contentLength=#{contentLength}, responseTime=#{responseTime}ms');
    
  // Verify JSON body
  const body = await response.json();
  verify(body)
    .hasProperty('users')
    .with("userCount", body.users?.length || 0)
    .msg('Invalid response body structure - found #{userCount} users');
}
```

### Collection Extension Example

```typescript
// collection-extensions.ts
import { VerifyExtension, VerifyChain, registerExtension } from '@cmdr-dev/testy';

export interface CollectionVerifyChain<T extends any[]> extends VerifyChain<T> {
  isEmpty(): CollectionVerifyChain<T>;
  isNotEmpty(): CollectionVerifyChain<T>;
  hasLength(length: number): CollectionVerifyChain<T>;
  hasMinLength(min: number): CollectionVerifyChain<T>;
  hasMaxLength(max: number): CollectionVerifyChain<T>;
  containsAll(...items: T[number][]): CollectionVerifyChain<T>;
  containsAny(...items: T[number][]): CollectionVerifyChain<T>;
  allMatch(predicate: (item: T[number]) => boolean): CollectionVerifyChain<T>;
  anyMatch(predicate: (item: T[number]) => boolean): CollectionVerifyChain<T>;
}

const collectionExtension: VerifyExtension<any[]> = {
  name: 'collection',
  typeGuard: (value): value is any[] => Array.isArray(value),
  methods: {
    isEmpty(this: VerifyChain<any[]>): VerifyChain<any[]> {
      return this._satisfies({
        valid: arr.length === 0,
        message: `Expected array to be empty`
      });
    },
    
    isNotEmpty(this: VerifyChain<any[]>): VerifyChain<any[]> {
      return this._satisfies({
        valid: arr.length > 0,
        message: `Expected array to not be empty`
      });
    },
    
    hasLength(this: VerifyChain<any[]>, length: number): VerifyChain<any[]> {
      return this._satisfies({
        valid: arr.length === length,
        message: `Expected array to have length ${length}`
      });
    },
    
    containsAll(this: VerifyChain<any[]>, ...items: any[]): VerifyChain<any[]> {
      return this._satisfies({
        valid: items.every(item => arr.includes(item)),
        message: `Expected array to contain all items: ${items.join(', ')}`
      });
    },
    
    allMatch(this: VerifyChain<any[]>, predicate: (item: any) => boolean): VerifyChain<any[]> {
      return this._satisfies({
        valid: arr.every(predicate),
        message: `Expected all items to match predicate`
      });
    }
  }
};

registerExtension(collectionExtension);

// Usage with chains:
const users = await fetchUsers();
verify(users)
  .isNotEmpty()
  .allMatch(user => user.isActive)
  .with("activeCount", users.filter(u => u.isActive).length)
  .with("totalCount", users.length)
  .msg("Expected all users to be active (found #{activeCount}/#{totalCount} active users)");
```## Development Roadmap

### Initial Release (v0.1.0)
- Core extension interface and registry
- Basic type augmentation support
- Documentation for common extension patterns
- Initial set of built-in extensions (Date, Response)

### Short-term (v0.2.0)
- Enhanced extension registry with auto-discovery
- Plugin system for extension bundles  
- TypeScript plugin for improved type inference
- CLI tool for generating extension templates

### Mid-term (v0.5.0)
- Advanced TypeScript support for conditional extensions
- Extension testing utilities and helpers
- Visual extension browser/documentation generator
- Performance optimizations for extension lookup

### Long-term (v1.0.0)
- Extension marketplace/repository
- Hot-reloading of extensions in development
- Cross-extension dependencies and composition
- Advanced type inference for complex extension chains

## Writing Effective Extensions

### Best Practices

1. **Type Safety First**
   - Always include proper TypeScript interfaces
   - Use type guards for runtime type checking
   - Leverage declaration merging for seamless integration

2. **Maintain Chain Compatibility**
   - Extensions should return proper VerifyChain types
   - Support all core chain methods (with, msg, etc.)
   - Don't break existing functionality

3. **Clear Error Messages**
   - Provide specific, actionable error messages
   - Include actual vs expected values where appropriate
   - Use template literals for dynamic messages

4. **Performance Considerations**
   - Keep type guards lightweight
   - Avoid expensive operations in verification methods
   - Cache computed values when appropriate

### Extension Testing

```typescript
// user-extensions.test.ts
import { describe, test, expect } from 'vitest';
import { verify } from '@cmdr-dev/testy';
import { User } from './user-extensions';

describe('User Extensions', () => {
  test('validates email format', () => {
    const validUser = new User('1', 'test@example.com', 'Test User', 'user');
    const invalidUser = new User('2', 'invalid-email', 'Test User', 'user');
    
    // Should pass
    verify(validUser).hasValidEmail();
    
    // Should fail
    expect(() => {
      verify(invalidUser).hasValidEmail();
    }).toThrow(/valid email/);
  });
  
  test('works with with() expressions', () => {
    const user = new User('1', 'test@example.com', 'Test User', 'admin');
    
    verify(user)
      .hasRole('admin')
      .with("permissions", ['read', 'write', 'delete'])
      .hasAllPermissions(['read', 'write'])
      .msg('Admin should have read/write permissions');
  });
  
  test('integrates with core verification features', () => {
    const user = new User('1', 'test@example.com', 'Test User', 'user', new Date());
    
    verify(user)
      .satisfies(u => u.name.length > 0)
      .hasValidEmail()
      .isActive(30)
      .with("lastLoginDays", 5)
      .msg('User validation failed - last login: #{lastLoginDays} days ago');
  });
});
```

### Creating Extension Bundles

```typescript
// auth-extensions.ts
import { VerifyExtension, registerExtensions } from '@cmdr-dev/testy';
import { userExtension } from './user-extensions';
import { sessionExtension } from './session-extensions';
import { tokenExtension } from './token-extensions';

// Bundle related extensions together
export const authExtensions = {
  user: userExtension,
  session: sessionExtension,
  token: tokenExtension
};

// Register all auth-related extensions
export function registerAuthExtensions() {
  Object.values(authExtensions).forEach(ext => registerExtension(ext));
}

// Alternative: register as a plugin
export const authPlugin = {
  name: 'auth',
  extensions: authExtensions,
  
  install() {
    registerAuthExtensions();
    
    // Additional setup if needed
    configureAuthVerifications();
  }
};
```

## Future Extension Features

### Dynamic Extension Loading

```typescript
// Future API for dynamic extension loading
import { loadExtension } from '@cmdr-dev/testy';

// Load extensions on demand
async function loadDomainExtensions() {
  await loadExtension('user', () => import('./user-extensions'));
  await loadExtension('http', () => import('./http-extensions'));
}

// Conditional loading based on environment
if (typeof window !== 'undefined') {
  await loadExtension('dom', () => import('./dom-extensions'));
}
```

### Extension Composition

```typescript
// Future API for composing extensions
import { composeExtensions } from '@cmdr-dev/testy';

const dateTimeExtension = composeExtensions(
  dateExtension,
  timeExtension,
  {
    methods: {
      isBusinessHours() {
        return this
          .isWeekday()
          .isBetweenTime('09:00', '17:00');
      }
    }
  }
);
```

### Shared Extension State

```typescript
// Future API for extensions with shared state
interface StatefulExtension<T, S> extends VerifyExtension<T> {
  state: S;
  reducers: {
    [K: string]: (state: S, action: any) => S;
  };
}

const countingExtension: StatefulExtension<number[], CounterState> = {
  name: 'counting',
  state: { count: 0 },
  reducers: {
    increment: (state) => ({ count: state.count + 1 }),
    reset: () => ({ count: 0 })
  },
  methods: {
    trackCounts() {
      this.dispatch('increment');
      return this;
    }
  }
};
```

This extensible architecture ensures that Testy can grow to meet the needs of diverse development teams and ecosystems while maintaining its core principles of type safety, expressive assertions, and clear error reporting.
