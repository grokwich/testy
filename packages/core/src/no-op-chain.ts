import {
    VerifyChain,
    ValidationResult,
    StringVerifyChain,
    ArrayVerifyChain,
    ObjectVerifyChain,
    PromiseVerifyChain
} from './types.js';

/**
 * Zero-cost implementation for disabled verifications.
 * When config.enabled is false, this chain is returned which implements
 * all methods as no-ops, ensuring no expressions or parameters are evaluated.
 */
export class NoOpChain implements VerifyChain<any>, StringVerifyChain<string>, ArrayVerifyChain<any[]>, ObjectVerifyChain<object>, PromiseVerifyChain<Promise<any>, any> {
    // Core chain methods
    with(_name: string, _expression: any): this {
        return this;
    }

    msg(_template: string): this {
        return this;
    }

    context(_description: string): this {
        return this;
    }

    satisfies<R>(_predicate: (value: any) => R | ValidationResult): this {
        return this;
    }

    // String-specific methods
    matches(_pattern: RegExp): this {
        return this;
    }

    startsWith(_prefix: string): this {
        return this;
    }

    endsWith(_suffix: string): this {
        return this;
    }

    includes(_substring: string | any): this {
        return this;
    }

    length(_len: number): this {
        return this;
    }

    // Array-specific methods
    contains(_predicate: (item: any) => boolean): this {
        return this;
    }

    every(_predicate: (item: any) => boolean): this {
        return this;
    }

    some(_predicate: (item: any) => boolean): this {
        return this;
    }

    // Object-specific methods
    hasProperty(_key: string | symbol, _value?: any): this {
        return this;
    }

    hasProperties(_props: Record<string, any>): this {
        return this;
    }

    // Promise-specific methods
    resolves(): Promise<VerifyChain<any>> {
        return Promise.resolve(this);
    }

    rejects(): Promise<VerifyChain<Error>> {
        return Promise.resolve(this);
    }

    eventually(_timeout?: number): Promise<VerifyChain<any>> {
        return Promise.resolve(this);
    }
}
