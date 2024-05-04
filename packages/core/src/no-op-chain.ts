import {
    VerifyChain, ValidationResult,
    StringVerifyChain, ArrayVerifyChain, ObjectVerifyChain, PromiseVerifyChain,
    TypedVerifyChain
} from './types.js';

/**
 * Zero-cost implementation for disabled verifications.
 * When config.enabled is false, this chain is returned which implements
 * all methods as no-ops, ensuring no expressions or parameters are evaluated.
 */
export class NoOpChain<T> {
    // Core chain methods
    with<K extends string, V>(name: K, expression: V | (() => V)): this & Record<K, V> {
        return this as any;
    }

    msg(template: string): this {
        return this;
    }

    context(description: string): this {
        return this;
    }

    satisfies<R>(predicate: (value: any) => R | ValidationResult): this {
        return this;
    }

    // String-specific methods
    matches(pattern: RegExp): this {
        return this;
    }

    startsWith(prefix: string): this {
        return this;
    }

    endsWith(suffix: string): this {
        return this;
    }

    includes(substring: string | any): this {
        return this;
    }

    length(len: number): this {
        return this;
    }

    // Array-specific methods
    contains(predicate: (item: any) => boolean): this {
        return this;
    }

    every(predicate: (item: any) => boolean): this {
        return this;
    }

    some(predicate: (item: any) => boolean): this {
        return this;
    }

    // Object-specific methods
    hasProperty(key: string | symbol, value?: any): this {
        return this;
    }

    hasProperties(props: Record<string, any>): this {
        return this;
    }

    // Promise-specific methods
    resolves(): Promise<NoOpChain<any>> {
        return Promise.resolve(new NoOpChain<any>());
    }

    rejects(): Promise<NoOpChain<Error>> {
        return Promise.resolve(new NoOpChain<Error>());
    }

    eventually(timeout?: number): Promise<NoOpChain<any>> {
        return Promise.resolve(new NoOpChain<any>());
    }
}

// Type assertion function to cast NoOpChain to the appropriate TypedVerifyChain
export function asTypedVerifyChain<T>(chain: NoOpChain<T>): TypedVerifyChain<T> {
    return chain as unknown as TypedVerifyChain<T>;
}
