import { VerificationError } from './errors';
import {
    ArrayVerifyChain,
    Constructor,
    ObjectVerifyChain,
    PromiseVerifyChain,
    StringVerifyChain,
    ValidationResult,
    VerifyChain,
    VerifyConfig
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

    protected _evaluationSteps: string[] = [];

    with<V>(name: string, value: V): VerifyChain<T> {
        this._context[name] = value;
        if (typeof value === 'function') {
            const result = value();
            this._evaluationSteps.push(`with("${name}", ${value.toString()}) → ${result}`);
        } else {
            this._evaluationSteps.push(`${name} → ${value}`);
        }
        return this;
    }

    msg(template: string): VerifyChain<T> {
        this._message = template;
        return this;
    }

    protected _satisfies(result: ValidationResult): VerifyChain<T> {
        if (!result.valid) {
            const errorMessage = this._message || result.message;
            const interpolatedMessage = errorMessage && this._context
                ? errorMessage.replace(/#{(\w+)}/g, (_, name) => {
                    const value = this._context[name];
                    return value !== undefined ? String(value) : `#{${name}}`;
                })
                : errorMessage;

            // Add current evaluation step
            if (this.config.expression) {
                this._evaluationSteps.push(`${this.config.expression} → ${String(this.value)}`);
            }

            // Add with expression evaluation steps
            if (this._context) {
                Object.entries(this._context).forEach(([name, value]) => {
                    if (typeof value === 'function') {
                        const result = value();
                        this._evaluationSteps.push(`with("${name}", ${value.toString()}) → ${result}`);
                    } else {
                        this._evaluationSteps.push(`${name} → ${value}`);
                    }
                });
            }

            throw new VerificationError({
                config: this.config,
                value: this.value,
                message: interpolatedMessage,
                withValues: this._context,
                evaluationSteps: this._evaluationSteps.join('\n')
            });
        }
        return this;
    }

    throws(errorType?: Constructor<Error>): boolean {
        try {
            if (typeof this.value === 'function') {
                this.value();
            }
            return false;
        } catch (error) {
            if (errorType) {
                return error instanceof errorType;
            }
            return error instanceof Error;
        }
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

    context(): Record<string, unknown> {
        return super.context();
    }

    throws(errorType?: Constructor<Error>): boolean {
        return super.throws(errorType);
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

    context(): Record<string, unknown> {
        return super.context();
    }

    throws(errorType?: Constructor<Error>): boolean {
        return super.throws(errorType);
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

    context(): Record<string, unknown> {
        return super.context();
    }

    throws(errorType?: Constructor<Error>): boolean {
        return super.throws(errorType);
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

    context(): Record<string, unknown> {
        return super.context();
    }

    throws(errorType?: Constructor<Error>): boolean {
        return super.throws(errorType);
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
