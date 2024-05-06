import { NodePath } from '@babel/traverse';
import { CallExpression, Expression } from '@babel/types';
import { transformExpression } from './expression-transformer.js';
import { parseVerifyChain, ChainParseError } from './chain-parser.js';
import { createEvaluationFunction, createMetadataObject } from './ast-builders.js';
import { TesyBabelPluginOptions } from './types.js';

/**
 * Transform the main verify expression
 */
export function transformMainExpression(path: NodePath<CallExpression>) {
    const exprPath = path.get('arguments.0') as NodePath<Expression>;
    if (!exprPath) {
        throw new Error('Missing verify expression');
    }
    const metadata = transformExpression(exprPath);
    if (!metadata.steps.length) {
        throw new Error('Failed to transform main expression');
    }
    return metadata;
}

/**
 * Transform with expressions
 */
export function transformWithExpressions(chain: ReturnType<typeof parseVerifyChain>) {
    return chain.withCalls.map(withCall => {
        const exprPath = withCall.path.get('arguments.1') as NodePath<Expression>;
        if (!exprPath) {
            throw new Error(`Missing expression in with() call`);
        }
        const metadata = transformExpression(exprPath);
        if (!metadata.steps.length) {
            throw new Error('Failed to transform with expression');
        }
        return {
            name: withCall.name,
            metadata
        };
    });
}

/**
 * Handle transformation errors
 */
export function handleError(path: NodePath<CallExpression>, error: unknown) {
    if (error instanceof ChainParseError) {
        throw error;
    }
    if (error instanceof Error && 'buildCodeFrameError' in path) {
        throw path.buildCodeFrameError(error.message);
    }
    throw error;
}

/**
 * Transform a verify chain
 */
export function transformVerifyChain(path: NodePath<CallExpression>, opts: Required<TesyBabelPluginOptions>) {
    // Parse the chain
    const chain = parseVerifyChain(path, opts.verifyNames);

    // Transform expressions
    const mainMeta = transformMainExpression(path);
    const withMetas = transformWithExpressions(chain);

    // Build AST nodes
    const evaluationFn = createEvaluationFunction(mainMeta, withMetas);
    const metadata = createMetadataObject(mainMeta, withMetas);

    return { evaluationFn, metadata };
}
