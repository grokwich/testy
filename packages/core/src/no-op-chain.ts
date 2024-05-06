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
        return this;
    }

    context(): Record<string, unknown> {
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
        return this;
    }

    context(): Record<string, unknown> {
        return {};
    }

    matches(_pattern: RegExp): StringVerifyChain {
        return this;
    }

    startsWith(_prefix: string): StringVerifyChain {
        return this;
    }

    endsWith(_suffix: string): StringVerifyChain {
        return this;
    }

    includes(_substring: string): StringVerifyChain {
        return this;
    }

    length(_length: number): StringVerifyChain {
        return this;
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
        return this;
    }

    context(): Record<string, unknown> {
        return {};
    }

    includes(_item: T): ArrayVerifyChain<T> {
        return this;
    }

    length(_length: number): ArrayVerifyChain<T> {
        return this;
    }

    contains(_predicate: (item: T) => boolean): ArrayVerifyChain<T> {
        return this;
    }

    every(_predicate: (item: T) => boolean): ArrayVerifyChain<T> {
        return this;
    }

    some(_predicate: (item: T) => boolean): ArrayVerifyChain<T> {
        return this;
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
        return this;
    }

    context(): Record<string, unknown> {
        return {};
    }

    hasProperty<K extends keyof T>(_key: K): ObjectVerifyChain<T> {
        return this;
    }

    hasProperties<K extends keyof T>(_keys: K[]): ObjectVerifyChain<T> {
        return this;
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
        return this;
    }

    context(): Record<string, unknown> {
        return {};
    }

    async resolves(): Promise<VerifyChain<T>> {
        return new NoOpChain<T>();
    }

    async rejects(): Promise<VerifyChain<Error>> {
        return new NoOpChain<Error>();
    }

    async eventually(): Promise<VerifyChain<T>> {
        return new NoOpChain<T>();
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
