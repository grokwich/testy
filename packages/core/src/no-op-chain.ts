import {
    VerifyChain,
    StringVerifyChain,
    ArrayVerifyChain,
    ObjectVerifyChain,
    PromiseVerifyChain,
    ValidationResult
} from './types.js';

/**
 * Base no-op chain implementation
 */
export class NoOpChain<T> implements VerifyChain<T> {
    with<V>(_name: string, _value: V): VerifyChain<T> {
        return this;
    }

    msg(_template: string): VerifyChain<T> {
        return this;
    }

    satisfies(_predicate: (value: T) => boolean | ValidationResult): VerifyChain<T> {
        // Skip evaluation for disabled verifications
        return this;
    }

    context(): Record<string, unknown> {
        // Return empty context for disabled verifications
        return {};
    }
}

/**
 * String-specific no-op chain
 */
export class NoOpStringChain implements StringVerifyChain {
    with<V>(_name: string, _value: V): StringVerifyChain {
        return this;
    }

    msg(_template: string): StringVerifyChain {
        return this;
    }

    satisfies(_predicate: (value: string) => boolean | ValidationResult): StringVerifyChain {
        // Skip evaluation for disabled verifications
        return this;
    }

    context(): Record<string, unknown> {
        // Return empty context for disabled verifications
        return {};
    }

    matches(_pattern: RegExp): StringVerifyChain {
        return this as StringVerifyChain;
    }

    startsWith(_prefix: string): StringVerifyChain {
        return this as StringVerifyChain;
    }

    endsWith(_suffix: string): StringVerifyChain {
        return this as StringVerifyChain;
    }

    includes(_substring: string): StringVerifyChain {
        return this as StringVerifyChain;
    }

    length(_length: number): StringVerifyChain {
        return this as StringVerifyChain;
    }
}

/**
 * Array-specific no-op chain
 */
export class NoOpArrayChain<T> implements ArrayVerifyChain<T> {
    with<V>(_name: string, _value: V): ArrayVerifyChain<T> {
        return this;
    }

    msg(_template: string): ArrayVerifyChain<T> {
        return this;
    }

    satisfies(_predicate: (value: T[]) => boolean | ValidationResult): ArrayVerifyChain<T> {
        // Skip evaluation for disabled verifications
        return this;
    }

    context(): Record<string, unknown> {
        // Return empty context for disabled verifications
        return {};
    }

    includes(_item: T): ArrayVerifyChain<T> {
        return this as ArrayVerifyChain<T>;
    }

    length(_length: number): ArrayVerifyChain<T> {
        return this as ArrayVerifyChain<T>;
    }

    contains(_predicate: (item: T) => boolean): ArrayVerifyChain<T> {
        return this as ArrayVerifyChain<T>;
    }

    every(_predicate: (item: T) => boolean): ArrayVerifyChain<T> {
        return this as ArrayVerifyChain<T>;
    }

    some(_predicate: (item: T) => boolean): ArrayVerifyChain<T> {
        return this as ArrayVerifyChain<T>;
    }
}

/**
 * Object-specific no-op chain
 */
export class NoOpObjectChain<T extends object> implements ObjectVerifyChain<T> {
    with<V>(_name: string, _value: V): ObjectVerifyChain<T> {
        return this;
    }

    msg(_template: string): ObjectVerifyChain<T> {
        return this;
    }

    satisfies(_predicate: (value: T) => boolean | ValidationResult): ObjectVerifyChain<T> {
        // Skip evaluation for disabled verifications
        return this;
    }

    context(): Record<string, unknown> {
        // Return empty context for disabled verifications
        return {};
    }

    hasProperty<K extends keyof T>(_key: K): ObjectVerifyChain<T> {
        return this as ObjectVerifyChain<T>;
    }

    hasProperties<K extends keyof T>(_keys: K[]): ObjectVerifyChain<T> {
        return this as ObjectVerifyChain<T>;
    }
}

/**
 * Promise-specific no-op chain
 */
export class NoOpPromiseChain<T> implements PromiseVerifyChain<T> {
    with<V>(_name: string, _value: V): PromiseVerifyChain<T> {
        return this;
    }

    msg(_template: string): PromiseVerifyChain<T> {
        return this;
    }

    satisfies(_predicate: (value: Promise<T>) => boolean | ValidationResult): PromiseVerifyChain<T> {
        // Skip evaluation for disabled verifications
        return this;
    }

    context(): Record<string, unknown> {
        // Return empty context for disabled verifications
        return {};
    }

    async resolves(): Promise<VerifyChain<T>> {
        return this as unknown as VerifyChain<T>;
    }

    async rejects(): Promise<VerifyChain<Error>> {
        return this as unknown as VerifyChain<Error>;
    }

    async eventually(): Promise<VerifyChain<T>> {
        return this as unknown as VerifyChain<T>;
    }
}

/**
 * Create a no-op chain for a value
 */
export function createNoOpChain<T>(value: T): T extends string ? StringVerifyChain :
    T extends Array<infer U> ? ArrayVerifyChain<U> :
    T extends Promise<infer P> ? PromiseVerifyChain<P> :
    T extends object ? ObjectVerifyChain<T> :
    VerifyChain<T> {
    if (typeof value === 'string') {
        return new NoOpStringChain() as any;
    }
    if (Array.isArray(value)) {
        return new NoOpArrayChain() as any;
    }
    if (value instanceof Promise) {
        return new NoOpPromiseChain() as any;
    }
    if (value && typeof value === 'object') {
        return new NoOpObjectChain() as any;
    }
    return new NoOpChain() as any;
}
