import {
    VerifyChain,
    ValidationResult,
    VerifyConfig,
    StringVerifyChain,
    ArrayVerifyChain,
    ObjectVerifyChain,
    PromiseVerifyChain
} from './types.js';

/**
 * Base verification chain implementation
 */
export class BaseVerifyChain<T> implements VerifyChain<T> {
    protected _context: Record<string, unknown> = {};
    protected _message?: string;

    constructor(
        protected value: T,
        protected config: VerifyConfig
    ) {}

    with<V>(name: string, value: V): VerifyChain<T> {
        this._context[name] = value;
        return this;
    }

    msg(template: string): VerifyChain<T> {
        this._message = template;
        return this;
    }

    satisfies(predicate: (value: T) => boolean | ValidationResult): VerifyChain<T> {
        predicate(this.value); // Execute predicate but ignore result in base implementation
        return this;
    }

    context(): Record<string, unknown> {
        return { ...this._context };
    }
}

/**
 * String-specific verification chain
 */
export class StringVerifyChainImpl extends BaseVerifyChain<string> implements StringVerifyChain {
    with<V>(name: string, value: V): StringVerifyChain {
        super.with(name, value);
        return this;
    }

    msg(template: string): StringVerifyChain {
        super.msg(template);
        return this;
    }

    satisfies(predicate: (value: string) => boolean | ValidationResult): StringVerifyChain {
        super.satisfies(predicate);
        return this;
    }

    matches(pattern: RegExp): StringVerifyChain {
        return this.satisfies(value => pattern.test(value));
    }

    startsWith(prefix: string): StringVerifyChain {
        return this.satisfies(value => value.startsWith(prefix));
    }

    endsWith(suffix: string): StringVerifyChain {
        return this.satisfies(value => value.endsWith(suffix));
    }

    includes(substring: string): StringVerifyChain {
        return this.satisfies(value => value.includes(substring));
    }

    length(length: number): StringVerifyChain {
        return this.satisfies(value => value.length === length);
    }
}

/**
 * Array-specific verification chain
 */
export class ArrayVerifyChainImpl<T> extends BaseVerifyChain<T[]> implements ArrayVerifyChain<T> {
    with<V>(name: string, value: V): ArrayVerifyChain<T> {
        super.with(name, value);
        return this;
    }

    msg(template: string): ArrayVerifyChain<T> {
        super.msg(template);
        return this;
    }

    satisfies(predicate: (value: T[]) => boolean | ValidationResult): ArrayVerifyChain<T> {
        super.satisfies(predicate);
        return this;
    }

    includes(item: T): ArrayVerifyChain<T> {
        return this.satisfies(value => value.includes(item));
    }

    length(length: number): ArrayVerifyChain<T> {
        return this.satisfies(value => value.length === length);
    }

    contains(predicate: (item: T) => boolean): ArrayVerifyChain<T> {
        return this.satisfies(value => value.some(predicate));
    }

    every(predicate: (item: T) => boolean): ArrayVerifyChain<T> {
        return this.satisfies(value => value.every(predicate));
    }

    some(predicate: (item: T) => boolean): ArrayVerifyChain<T> {
        return this.satisfies(value => value.some(predicate));
    }
}

/**
 * Object-specific verification chain
 */
export class ObjectVerifyChainImpl<T extends object> extends BaseVerifyChain<T> implements ObjectVerifyChain<T> {
    with<V>(name: string, value: V): ObjectVerifyChain<T> {
        super.with(name, value);
        return this;
    }

    msg(template: string): ObjectVerifyChain<T> {
        super.msg(template);
        return this;
    }

    satisfies(predicate: (value: T) => boolean | ValidationResult): ObjectVerifyChain<T> {
        super.satisfies(predicate);
        return this;
    }

    hasProperty<K extends keyof T>(key: K): ObjectVerifyChain<T> {
        return this.satisfies(value => key in value);
    }

    hasProperties<K extends keyof T>(keys: K[]): ObjectVerifyChain<T> {
        return this.satisfies(value => keys.every(key => key in value));
    }
}

/**
 * Promise-specific verification chain
 */
export class PromiseVerifyChainImpl<T> extends BaseVerifyChain<Promise<T>> implements PromiseVerifyChain<T> {
    with<V>(name: string, value: V): PromiseVerifyChain<T> {
        super.with(name, value);
        return this;
    }

    msg(template: string): PromiseVerifyChain<T> {
        super.msg(template);
        return this;
    }

    satisfies(predicate: (value: Promise<T>) => boolean | ValidationResult): PromiseVerifyChain<T> {
        super.satisfies(predicate);
        return this;
    }

    async resolves(): Promise<VerifyChain<T>> {
        const value = await this.value;
        return new BaseVerifyChain(value, this.config);
    }

    async rejects(): Promise<VerifyChain<Error>> {
        try {
            await this.value;
            throw new Error('Promise did not reject');
        } catch (error) {
            return new BaseVerifyChain(error as Error, this.config);
        }
    }

    async eventually(): Promise<VerifyChain<T>> {
        const value = await this.value;
        return new BaseVerifyChain(value, this.config);
    }
}

/**
 * Create a verification chain for a value
 */
export function createChain<T>(value: T, config: VerifyConfig): T extends string
    ? StringVerifyChain
    : T extends Array<infer U>
    ? ArrayVerifyChain<U>
    : T extends Promise<infer P>
    ? PromiseVerifyChain<P>
    : T extends object
    ? ObjectVerifyChain<T>
    : VerifyChain<T> {
    if (typeof value === 'string') {
        return new StringVerifyChainImpl(value, config) as any;
    }
    if (Array.isArray(value)) {
        return new ArrayVerifyChainImpl(value, config) as any;
    }
    if (value instanceof Promise) {
        return new PromiseVerifyChainImpl(value, config) as any;
    }
    if (value && typeof value === 'object') {
        return new ObjectVerifyChainImpl(value, config) as any;
    }
    return new BaseVerifyChain(value, config) as any;
}
