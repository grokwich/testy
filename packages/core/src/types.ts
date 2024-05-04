/**
 * Configuration for verify instances
 */
export interface VerifyConfig {
    name: string;
    enabled: boolean;
    formatter?: Formatter;
    reporter?: Reporter;
}

/**
 * Result of a validation operation
 */
export interface ValidationResult {
    valid: boolean;
    message?: string;
}

/**
 * Base verification chain interface
 */
export interface VerifyChain<T> {
    with<K extends string, V>(name: K, expression: V | (() => V)): this & Record<K, V>;
    msg(template: string): this;
    context(description: string): this;
    satisfies<R>(predicate: (value: T) => R | ValidationResult): this;
    getWithValues(): Record<string, any>;
}

/**
 * String-specific verification methods
 */
export interface StringVerifyChain<T extends string> extends VerifyChain<T> {
    matches(pattern: RegExp): this;
    startsWith(prefix: string): this;
    endsWith(suffix: string): this;
    includes(substring: string): this;
    length(len: number): this;
}

/**
 * Array-specific verification methods
 */
export interface ArrayVerifyChain<T extends any[]> extends VerifyChain<T> {
    includes(item: any): this;
    length(len: number): this;
    contains(predicate: (item: any) => boolean): this;
    every(predicate: (item: any) => boolean): this;
    some(predicate: (item: any) => boolean): this;
}

/**
 * Object-specific verification methods
 */
export interface ObjectVerifyChain<T extends object> extends VerifyChain<T> {
    hasProperty(key: string | symbol, value?: any): this;
    hasProperties(props: Record<string, any>): this;
}

/**
 * Promise-specific verification methods
 */
export interface PromiseVerifyChain<T extends Promise<U>, U> extends VerifyChain<T> {
    resolves(): Promise<TypedVerifyChain<U>>;
    rejects(): Promise<TypedVerifyChain<Error>>;
    eventually(timeout?: number): Promise<TypedVerifyChain<U>>;
}

/**
 * Type-specific verification chain
 */
export type TypedVerifyChain<T> =
    T extends string ? StringVerifyChain<T> :
    T extends any[] ? ArrayVerifyChain<T> :
    T extends Promise<infer U> ? PromiseVerifyChain<T, U> :
    T extends object ? ObjectVerifyChain<T> :
    VerifyChain<T>;

/**
 * Verify function type
 */
export type VerifyFunction = <T>(expression: T | (() => T)) => TypedVerifyChain<T>;

/**
 * Extension point for adding new verification methods
 */
export interface VerifyExtension<T> {
    [key: string]: (...args: any[]) => TypedVerifyChain<T>;
}

/**
 * Extended verification chain with custom methods
 */
export type ExtendedVerifyChain<T, E extends VerifyExtension<T>> = TypedVerifyChain<T> & E;

/**
 * Custom formatter for verification messages
 */
export interface Formatter {
    format(message: string, context?: string): string;
}

/**
 * Custom reporter for verification results
 */
export interface Reporter {
    report(result: VerificationResult): void;
}

/**
 * Result of a verification operation
 */
export interface VerificationResult {
    success: boolean;
    message?: string;
    context?: string;
    value: any;
    withValues: Record<string, any>;
}
