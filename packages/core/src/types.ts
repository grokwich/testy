/**
 * Constructor type for error types
 */
export type Constructor<T> = { new(...args: any[]): T };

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

    // Get current context
    context(): Record<string, unknown>;

    // Test for expected errors
    throws(errorType?: Constructor<Error>): boolean;
}

/**
 * String-specific verification methods
 */
export interface StringVerifyChain extends VerifyChain<string> {
    with<V>(name: string, value: V): StringVerifyChain;
    msg(template: string): StringVerifyChain;
    context(): Record<string, unknown>;
    throws(errorType?: Constructor<Error>): boolean;
}

/**
 * Array-specific verification methods
 */
export interface ArrayVerifyChain<T> extends VerifyChain<T[]> {
    with<V>(name: string, value: V): ArrayVerifyChain<T>;
    msg(template: string): ArrayVerifyChain<T>;
    context(): Record<string, unknown>;
    throws(errorType?: Constructor<Error>): boolean;
}

/**
 * Object-specific verification methods
 */
export interface ObjectVerifyChain<T extends object> extends VerifyChain<T> {
    with<V>(name: string, value: V): ObjectVerifyChain<T>;
    msg(template: string): ObjectVerifyChain<T>;
    context(): Record<string, unknown>;
    throws(errorType?: Constructor<Error>): boolean;
}

/**
 * Promise-specific verification methods
 */
export interface PromiseVerifyChain<T> extends VerifyChain<Promise<T>> {
    with<V>(name: string, value: V): PromiseVerifyChain<T>;
    msg(template: string): PromiseVerifyChain<T>;
    context(): Record<string, unknown>;
    throws(errorType?: Constructor<Error>): boolean;

    // Promise-specific methods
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
    evaluationSteps?: string;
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
