/**
 * Base configuration for verify functions
 */
export interface VerifyConfig {
    name: string;
    enabled: boolean;
    formatter?: Formatter;
    reporter?: Reporter;
}

/**
 * Base verification chain interface
 */
export interface VerifyChain<T> {
    with(name: string, expression: any): this;
    msg(template: string): this;
    context(description: string): this;
    satisfies<R>(predicate: (value: T) => R | ValidationResult): this;
}

/**
 * String-specific verification chain
 */
export interface StringVerifyChain<T extends string> extends VerifyChain<T> {
    matches(pattern: RegExp): this;
    startsWith(prefix: string): this;
    endsWith(suffix: string): this;
    includes(substring: string): this;
    length(len: number): this;
}

/**
 * Array-specific verification chain
 */
export interface ArrayVerifyChain<T extends any[]> extends VerifyChain<T> {
    includes(item: any): this;
    length(len: number): this;
    contains(predicate: (item: any) => boolean): this;
    every(predicate: (item: any) => boolean): this;
    some(predicate: (item: any) => boolean): this;
}

/**
 * Object-specific verification chain
 */
export interface ObjectVerifyChain<T extends object> extends VerifyChain<T> {
    hasProperty(key: string | symbol, value?: any): this;
    hasProperties(props: Record<string, any>): this;
}

/**
 * Promise-specific verification chain
 */
export interface PromiseVerifyChain<T extends Promise<U>, U> extends VerifyChain<T> {
    resolves(): Promise<VerifyChain<U>>;
    rejects(): Promise<VerifyChain<Error>>;
    eventually(timeout?: number): Promise<VerifyChain<U>>;
}

/**
 * Result of a validation operation
 */
export interface ValidationResult {
    valid: boolean;
    message?: string;
}

/**
 * Result of a verification operation
 */
export interface VerificationResult {
    success: boolean;
    value: unknown;
    message?: string;
    context?: string;
    withValues?: Record<string, unknown>;
}

/**
 * Error formatting interface
 */
export interface Formatter {
    format(error: Error): string;
}

/**
 * Error reporting interface
 */
export interface Reporter {
    report(error: Error): void;
}

/**
 * Core verify function type
 */
export type VerifyFunction = (expression: any) => VerifyChain<any>;

/**
 * Type guard functions for chain types
 */
export function isStringVerifyChain<T>(chain: VerifyChain<T>): chain is StringVerifyChain<T & string> {
    return typeof (chain as any)['matches'] === 'function';
}

export function isArrayVerifyChain<T>(chain: VerifyChain<T>): chain is ArrayVerifyChain<T & any[]> {
    return typeof (chain as any)['includes'] === 'function';
}

export function isObjectVerifyChain<T>(chain: VerifyChain<T>): chain is ObjectVerifyChain<T & object> {
    return typeof (chain as any)['hasProperty'] === 'function';
}

export function isPromiseVerifyChain<T, U>(chain: VerifyChain<T>): chain is PromiseVerifyChain<T & Promise<U>, U> {
    return typeof (chain as any)['resolves'] === 'function';
}
