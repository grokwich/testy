/**
 * Location information for source code
 */
export interface SourceLocation {
    file?: string;
    start: { line: number; column: number };
    end: { line: number; column: number };
}

/**
 * Metadata about a transformed expression
 */
export interface ExpressionMetadata {
    id: string;
    type: string;
    code: string;
    location?: SourceLocation;
    children: ExpressionMetadata[];
    evaluationOrder: number;
    dependencies: string[];
}

/**
 * Metadata about a with expression
 */
export interface WithMetadata {
    name: string;
    expression: ExpressionMetadata;
    dependencies: string[];
}

/**
 * Metadata about a verification chain
 */
export interface ChainMetadata {
    mainExpression: ExpressionMetadata;
    withExpressions: WithMetadata[];
    message?: string;
    evaluationOrder: string[];
}

/**
 * Result of evaluating an expression
 */
export interface EvaluationResult {
    value: unknown;
    error?: Error;
    context?: Record<string, unknown>;
}

/**
 * Result of evaluating a with expression
 */
export interface WithEvaluationResult {
    name: string;
    result: EvaluationResult;
}

/**
 * Result of evaluating a verification chain
 */
export interface ChainEvaluationResult {
    mainResult: EvaluationResult;
    withResults: WithEvaluationResult[];
    context: Record<string, unknown>;
}

/**
 * Configuration for the verification runtime
 */
export interface RuntimeConfig {
    enabled: boolean;
    verifyName: string;
    expression: string;
}

/**
 * Interface that the runtime must implement
 */
export interface Runtime {
    evaluateChain(
        chain: ChainMetadata,
        config: RuntimeConfig
    ): Promise<ChainEvaluationResult>;
}

/**
 * Interface that the transform must implement
 */
export interface Transform {
    transformExpression(
        code: string,
        config: RuntimeConfig
    ): ChainMetadata;
}
