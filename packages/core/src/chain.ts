import {
    VerifyChain, ValidationResult, TypedVerifyChain,
    StringVerifyChain, ArrayVerifyChain, ObjectVerifyChain, PromiseVerifyChain,
    VerifyConfig
} from './types.js';
import { VerificationError } from './errors.js';

// Base chain implementation
export class BaseVerifyChain<T> implements VerifyChain<T> {
    protected _withValues: Record<string, any> = {};

    constructor(
        protected readonly value: T,
        protected readonly config: VerifyConfig,
        protected readonly _message?: string,
        protected readonly _contextDesc?: string,
        withValues: Record<string, any> = {},
        protected readonly _isFalsy: boolean = false
    ) {
        this._withValues = { ...withValues };
    }

    protected throwFalsyError(): never {
        throw new VerificationError({
            config: this.config,
            value: this.value,
            message: this._message || 'Verification failed: value is falsy',
            context: this._contextDesc,
            withValues: this._withValues
        });
    }

    with<K extends string, V>(name: K, expression: V | (() => V)): this & Record<K, V> {
        const value = typeof expression === 'function'
            ? (expression as Function).call(this._withValues)
            : expression;

        const newWithValues = { ...this._withValues, [name]: value };

        // Create a new instance with updated withValues
        const newInstance = new (this.constructor as any)(
            this.value,
            this.config,
            this._message,
            this._contextDesc,
            newWithValues,
            this._isFalsy
        ) as this;

        return newInstance as this & Record<K, V>;
    }

    msg(template: string): this {
        return new (this.constructor as any)(
            this.value,
            this.config,
            template,
            this._contextDesc,
            this._withValues,
            this._isFalsy
        );
    }

    context(description: string): this {
        return new (this.constructor as any)(
            this.value,
            this.config,
            this._message,
            description,
            this._withValues,
            this._isFalsy
        );
    }

    satisfies<R>(predicate: (value: T) => R | ValidationResult): this {
        // If value is falsy, throw with current context
        if (this._isFalsy) {
            this.throwFalsyError();
        }

        const result = predicate(this.value);
        const isValid = result && typeof result === 'object' && 'valid' in result
            ? result.valid
            : Boolean(result);

        if (!isValid) {
            throw new VerificationError({
                config: this.config,
                value: this.value,
                message: result && typeof result === 'object' && 'message' in result && result.message
                    ? result.message
                    : this._message || 'Verification failed',
                context: this._contextDesc,
                withValues: this._withValues
            });
        }

        return this;
    }

    getWithValues(): Record<string, any> {
        return this._withValues;
    }

    protected getContext(): string | undefined {
        return this._contextDesc;
    }
}

// String chain implementation
export class StringVerifyChainImpl extends BaseVerifyChain<string> implements StringVerifyChain<string> {
    matches(pattern: RegExp): this {
        return this.satisfies(value => ({
            valid: pattern.test(value),
            message: `Expected string to match pattern ${pattern}`
        }));
    }

    startsWith(prefix: string): this {
        return this.satisfies(value => ({
            valid: value.startsWith(prefix),
            message: `Expected string to start with "${prefix}"`
        }));
    }

    endsWith(suffix: string): this {
        return this.satisfies(value => ({
            valid: value.endsWith(suffix),
            message: `Expected string to end with "${suffix}"`
        }));
    }

    includes(substring: string): this {
        return this.satisfies(value => ({
            valid: value.includes(substring),
            message: `Expected string to include "${substring}"`
        }));
    }

    length(len: number): this {
        return this.satisfies(value => ({
            valid: value.length === len,
            message: `Expected string to have length ${len}, got ${value.length}`
        }));
    }
}

// Array chain implementation
export class ArrayVerifyChainImpl<T extends any[]> extends BaseVerifyChain<T> implements ArrayVerifyChain<T> {
    includes(item: any): this {
        return this.satisfies(value => ({
            valid: value.includes(item),
            message: `Expected array to include ${item}`
        }));
    }

    length(len: number): this {
        return this.satisfies(value => ({
            valid: value.length === len,
            message: `Expected array to have length ${len}, got ${value.length}`
        }));
    }

    contains(predicate: (item: any) => boolean): this {
        return this.satisfies(value => ({
            valid: value.some(predicate),
            message: 'Expected array to contain matching item'
        }));
    }

    every(predicate: (item: any) => boolean): this {
        return this.satisfies(value => ({
            valid: value.every(predicate),
            message: 'Expected every item in array to match predicate'
        }));
    }

    some(predicate: (item: any) => boolean): this {
        return this.satisfies(value => ({
            valid: value.some(predicate),
            message: 'Expected some item in array to match predicate'
        }));
    }
}

// Object chain implementation
export class ObjectVerifyChainImpl<T extends object> extends BaseVerifyChain<T> implements ObjectVerifyChain<T> {
    hasProperty(key: string | symbol, value?: any): this {
        return this.satisfies(obj => ({
            valid: key in obj && (value === undefined || (obj as any)[key] === value),
            message: value === undefined
                ? `Expected object to have property ${String(key)}`
                : `Expected property ${String(key)} to equal ${value}`
        }));
    }

    hasProperties(props: Record<string, any>): this {
        return this.satisfies(obj => {
            for (const [key, value] of Object.entries(props)) {
                if (!(key in obj) || (obj as any)[key] !== value) {
                    return {
                        valid: false,
                        message: `Expected object to have property ${key} with value ${value}`
                    };
                }
            }
            return { valid: true };
        });
    }
}

// Promise chain implementation
export class PromiseVerifyChainImpl<T extends Promise<U>, U> extends BaseVerifyChain<T> implements PromiseVerifyChain<T, U> {
    async resolves(): Promise<TypedVerifyChain<U>> {
        try {
            const value = await this.value;
            return createChain(value, this.config, this._withValues);
        } catch (error) {
            throw new VerificationError({
                config: this.config,
                value: this.value,
                message: `Expected promise to resolve, but it rejected with: ${error}`,
                context: this.getContext(),
                withValues: this.getWithValues()
            });
        }
    }

    async rejects(): Promise<TypedVerifyChain<Error>> {
        try {
            await this.value;
            throw new VerificationError({
                config: this.config,
                value: this.value,
                message: 'Expected promise to reject, but it resolved',
                context: this.getContext(),
                withValues: this.getWithValues()
            });
        } catch (error) {
            if (error instanceof VerificationError) throw error;
            return createChain(error as Error, this.config, this._withValues);
        }
    }

    async eventually(timeout = 5000): Promise<TypedVerifyChain<U>> {
        const timeoutPromise = new Promise<never>((_, reject) => {
            setTimeout(() => reject(new Error(`Timeout of ${timeout}ms exceeded`)), timeout);
        });

        try {
            const value = await Promise.race([this.value, timeoutPromise]);
            return createChain(value as U, this.config, this._withValues);
        } catch (error) {
            throw new VerificationError({
                config: this.config,
                value: this.value,
                message: `Promise failed: ${error}`,
                context: this.getContext(),
                withValues: this.getWithValues()
            });
        }
    }
}

// Concrete base chain for primitive types
export class PrimitiveVerifyChain<T> extends BaseVerifyChain<T> {}

// Factory function to create appropriate chain type
export function createChain<T>(
    value: T,
    config: VerifyConfig,
    withValues: Record<string, any> = {},
    isFalsy: boolean = false
): TypedVerifyChain<T> {
    if (typeof value === 'string') {
        return new StringVerifyChainImpl(value, config, undefined, undefined, withValues, isFalsy) as unknown as TypedVerifyChain<T>;
    }

    if (Array.isArray(value)) {
        return new ArrayVerifyChainImpl(value, config, undefined, undefined, withValues, isFalsy) as unknown as TypedVerifyChain<T>;
    }

    if (value instanceof Promise) {
        return new PromiseVerifyChainImpl(value, config, undefined, undefined, withValues, isFalsy) as unknown as TypedVerifyChain<T>;
    }

    if (value !== null && typeof value === 'object') {
        return new ObjectVerifyChainImpl(value, config, undefined, undefined, withValues, isFalsy) as unknown as TypedVerifyChain<T>;
    }

    return new PrimitiveVerifyChain(value, config, undefined, undefined, withValues, isFalsy) as unknown as TypedVerifyChain<T>;
}
