/**
 * Configuration for verify function
 */
export interface VerifyConfig {
    // Whether verification is enabled
    enabled: boolean;

    // Original expression string
    expression: string;

    // Function name used for verify
    verifyName: string;
}

/**
 * Chain for building verifications
 */
export interface VerifyChain<T> {
    // Add named value to context
    with<V>(name: string, value: V): VerifyChain<T>;

    // Add message template
    msg(template: string): VerifyChain<T>;

    // Add type-specific validation
    satisfies(predicate: (value: T) => boolean | ValidationResult): VerifyChain<T>;

    // Get current context
    context(): Record<string, unknown>;
}

/**
 * String-specific verification methods
 */
export interface StringVerifyChain {
    with<V>(name: string, value: V): StringVerifyChain;
    msg(template: string): StringVerifyChain;
    satisfies(predicate: (value: string) => boolean | ValidationResult): StringVerifyChain;
    context(): Record<string, unknown>;
    matches(pattern: RegExp): StringVerifyChain;
    startsWith(prefix: string): StringVerifyChain;
    endsWith(suffix: string): StringVerifyChain;
    includes(substring: string): StringVerifyChain;
    length(length: number): StringVerifyChain;
}

/**
 * Array-specific verification methods
 */
export interface ArrayVerifyChain<T> {
    with<V>(name: string, value: V): ArrayVerifyChain<T>;
    msg(template: string): ArrayVerifyChain<T>;
    satisfies(predicate: (value: T[]) => boolean | ValidationResult): ArrayVerifyChain<T>;
    context(): Record<string, unknown>;
    includes(item: T): ArrayVerifyChain<T>;
    length(length: number): ArrayVerifyChain<T>;
    contains(predicate: (item: T) => boolean): ArrayVerifyChain<T>;
    every(predicate: (item: T) => boolean): ArrayVerifyChain<T>;
    some(predicate: (item: T) => boolean): ArrayVerifyChain<T>;
}

/**
 * Object-specific verification methods
 */
export interface ObjectVerifyChain<T extends object> {
    with<V>(name: string, value: V): ObjectVerifyChain<T>;
    msg(template: string): ObjectVerifyChain<T>;
    satisfies(predicate: (value: T) => boolean | ValidationResult): ObjectVerifyChain<T>;
    context(): Record<string, unknown>;
    hasProperty<K extends keyof T>(key: K): ObjectVerifyChain<T>;
    hasProperties<K extends keyof T>(keys: K[]): ObjectVerifyChain<T>;
}

/**
 * Promise-specific verification methods
 */
export interface PromiseVerifyChain<T> {
    with<V>(name: string, value: V): PromiseVerifyChain<T>;
    msg(template: string): PromiseVerifyChain<T>;
    satisfies(predicate: (value: Promise<T>) => boolean | ValidationResult): PromiseVerifyChain<T>;
    context(): Record<string, unknown>;
    resolves(): Promise<VerifyChain<T>>;
    rejects(): Promise<VerifyChain<Error>>;
    eventually(): Promise<VerifyChain<T>>;
}

/**
 * Function that creates a verification chain
 */
export type VerifyFunction = {
    <T extends string>(expression: T): StringVerifyChain;
    <T extends any[]>(expression: T): ArrayVerifyChain<T[number]>;
    <T extends Promise<any>>(expression: T): PromiseVerifyChain<T extends Promise<infer P> ? P : never>;
    <T extends object>(expression: T): ObjectVerifyChain<T>;
    <T>(expression: T): VerifyChain<T>;
}

/**
 * Result of a validation
 */
export interface ValidationResult {
    valid: boolean;
    message?: string;
}

/**
 * Error thrown when verification fails
 */
export interface VerificationErrorOptions {
    config: VerifyConfig;
    value: unknown;
    message?: string;
    context?: string;
    withValues?: Record<string, unknown>;
}

/**
 * Step in the evaluation process
 */
export interface EvaluationStep {
    type: string;
    code: string;
    value: any;
}

/**
 * Result of a verification
 */
export interface VerificationResult {
    result: any;
    steps: EvaluationStep[];
    withResults: Record<string, {
        result: any;
        steps: EvaluationStep[];
    }>;
}

/**
 * Error message formatter
 */
export interface Formatter {
    format(error: VerificationErrorOptions): string;
}

/**
 * Error reporter
 */
export interface Reporter {
    report(error: VerificationErrorOptions): void;
}
