import { NodePath } from '@babel/traverse';
import { Expression } from '@babel/types';
import { ExpressionMetadata, EvaluationStep } from './types.js';

/**
 * Merges sub-expression transformation results into the parent metadata
 */
export function mergeSubexpressionResults(
    metadata: ExpressionMetadata,
    subMeta: ExpressionMetadata
): void {
    metadata.steps.push(...subMeta.steps);
    metadata.contextRefs.push(...subMeta.contextRefs);
    metadata.evaluationOrder!.sequence.push(...subMeta.evaluationOrder!.sequence);
    Object.assign(metadata.evaluationOrder!.dependencies, subMeta.evaluationOrder!.dependencies);
}

/**
 * Transforms a sub-expression and merges its results
 */
export function transformSubexpression(
    path: NodePath<Expression>,
    metadata: ExpressionMetadata,
    scope: Map<string, string>,
    transform: (path: NodePath<Expression>, scope: Map<string, string>, withContext?: { definedNames: string[]; evaluationOrder: string[] }) => ExpressionMetadata
): string {
    const subMeta = transform(path, scope, metadata.withContext);
    mergeSubexpressionResults(metadata, subMeta);
    return subMeta.steps[subMeta.steps.length - 1].resultId;
}

/**
 * Adds a step to the metadata and updates evaluation order
 */
export function addStep(metadata: ExpressionMetadata, step: EvaluationStep): void {
    metadata.steps.push(step);
    metadata.evaluationOrder!.sequence.push(step.resultId);
    if (step.dependencies) {
        metadata.evaluationOrder!.dependencies[step.resultId] = step.dependencies;
    }
}

// Counter for generating unique IDs
let idCounter = 0;

/**
 * Generates a unique ID for a step
 */
export function generateId(prefix: string): string {
    return `_${prefix}_${++idCounter}`;
}

/**
 * Creates initial metadata for an expression
 */
export function createMetadata(path: NodePath<Expression>): ExpressionMetadata {
    const node = path.node;
    const code = path.hub.getCode?.() || '';
    const start = node.loc?.start;
    const end = node.loc?.end;

    return {
        code: node.start != null && node.end != null
            ? code.slice(node.start, node.end)
            : path.toString(),
        location: {
            start: start ? { line: start.line, column: start.column } : { line: 0, column: 0 },
            end: end ? { line: end.line, column: end.column } : { line: 0, column: 0 }
        },
        steps: [],
        contextRefs: [],
        evaluationOrder: {
            sequence: [],
            dependencies: {}
        },
        withContext: undefined
    };
}

/**
 * Merges with context from sub-expressions
 */
export function mergeWithContext(
    metadata: ExpressionMetadata,
    subMeta: ExpressionMetadata
): void {
    if (subMeta.withContext) {
        if (!metadata.withContext) {
            metadata.withContext = {
                definedNames: [...subMeta.withContext.definedNames],
                evaluationOrder: [...subMeta.withContext.evaluationOrder]
            };
        } else {
            metadata.withContext.definedNames.push(...subMeta.withContext.definedNames);
            metadata.withContext.evaluationOrder.push(...subMeta.withContext.evaluationOrder);
        }
    }
}
