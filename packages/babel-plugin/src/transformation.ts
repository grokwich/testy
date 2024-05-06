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
 * Transform with expressions in order, building context as we go
 */
export function transformWithExpressions(chain: ReturnType<typeof parseVerifyChain>) {
    const withContext = {
        definedNames: [] as string[],
        evaluationOrder: [] as string[]
    };

    // Create a scope map to track variable references
    const scope = new Map<string, string>();

    return chain.withCalls.map(withCall => {
        const exprPath = withCall.path.get('arguments.1') as NodePath<Expression>;
        if (!exprPath) {
            throw new Error(`Missing expression in with() call`);
        }

        // Transform with current context and scope
        const metadata = transformExpression(exprPath, scope, withContext);
        if (!metadata.steps.length) {
            throw new Error('Failed to transform with expression');
        }

        // Add this with() name to context for later expressions
        withContext.definedNames.push(withCall.name);
        withContext.evaluationOrder.push(withCall.name);

        // Add the result to scope for later expressions to reference
        const lastStep = metadata.steps[metadata.steps.length - 1];
        scope.set(withCall.name, lastStep.resultId);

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

    // Transform with() expressions first, building context
    const withMetas = transformWithExpressions(chain);

    // Create context for main expression from all with() expressions
    const withContext = {
        definedNames: withMetas.map(w => w.name),
        evaluationOrder: withMetas.map(w => w.name)
    };

    // Transform main expression with complete context
    const mainMeta = transformExpression(
        path.get('arguments.0') as NodePath<Expression>,
        new Map(),
        withContext
    );

    // Build AST nodes
    const evaluationFn = createEvaluationFunction(mainMeta, withMetas);
    const metadata = createMetadataObject(mainMeta, withMetas);

    return { evaluationFn, metadata };
}
