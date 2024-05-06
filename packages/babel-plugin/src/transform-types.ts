/**
 * Interface for transform implementation
 */
export interface Transform {
    transformExpression(code: string, config: RuntimeConfig): ChainMetadata;
}

/**
 * Runtime configuration
 */
export interface RuntimeConfig {
    enabled: boolean;
    verifyName: string;
    expression: string;
}

/**
 * Metadata about a transformed expression
 */
export interface ChainMetadata {
    mainExpression: ExpressionMetadata;
    withExpressions: Array<{
        name: string;
        expression: ExpressionMetadata;
        dependencies: string[];
    }>;
    evaluationOrder: string[];
}

/**
 * Metadata about a transformed expression
 */
export interface ExpressionMetadata {
    id: string;
    type: string;
    code: string;
    location: {
        start: { line: number; column: number };
        end: { line: number; column: number };
    };
    children: ExpressionMetadata[];
    evaluationOrder: number;
    dependencies: string[];
}
