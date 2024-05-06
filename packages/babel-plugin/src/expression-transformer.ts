import { NodePath } from '@babel/traverse';
import {
    Expression,
    Identifier,
    MemberExpression,
    CallExpression,
    BinaryExpression,
    UnaryExpression,
    LogicalExpression,
    ConditionalExpression,
    ObjectExpression,
    ArrayExpression,
    isIdentifier,
    isMemberExpression,
    isCallExpression,
    isBinaryExpression,
    isUnaryExpression,
    isLogicalExpression,
    isConditionalExpression,
    isObjectExpression,
    isArrayExpression,
    isLiteral
} from '@babel/types';
import { ExpressionMetadata, EvaluationStep } from './types.js';
import {
    addStep,
    generateId,
    createMetadata,
    transformSubexpression
} from './transform-utils.js';

/**
 * Transforms an expression into atomic evaluation steps
 */
export function transformExpression(
    path: NodePath<Expression>,
    scope = new Map<string, string>(),
    withContext?: {
        definedNames: string[];
        evaluationOrder: string[];
    }
): ExpressionMetadata {
    const metadata = createMetadata(path);
    const node = path.node;

    // Add with context if provided
    if (withContext) {
        metadata.withContext = withContext;
    }

    // Transform based on expression type
    if (isLiteral(node)) {
        transformLiteral(path, metadata, scope);
    } else if (isIdentifier(node)) {
        transformIdentifier(path as NodePath<Identifier>, metadata, scope);
    } else if (isMemberExpression(node)) {
        transformMemberExpression(path as NodePath<MemberExpression>, metadata, scope);
    } else if (isCallExpression(node)) {
        transformCallExpression(path as NodePath<CallExpression>, metadata, scope);
    } else if (isBinaryExpression(node)) {
        transformBinaryExpression(path as NodePath<BinaryExpression>, metadata, scope);
    } else if (isUnaryExpression(node)) {
        transformUnaryExpression(path as NodePath<UnaryExpression>, metadata, scope);
    } else if (isLogicalExpression(node)) {
        transformLogicalExpression(path as NodePath<LogicalExpression>, metadata, scope);
    } else if (isConditionalExpression(node)) {
        transformConditionalExpression(path as NodePath<ConditionalExpression>, metadata, scope);
    } else if (isObjectExpression(node)) {
        transformObjectExpression(path as NodePath<ObjectExpression>, metadata, scope);
    } else if (isArrayExpression(node)) {
        transformArrayExpression(path as NodePath<ArrayExpression>, metadata, scope);
    } else {
        // Unknown expression type
        const step: EvaluationStep = {
            type: node.type,
            code: metadata.code,
            resultId: generateId(node.type.toLowerCase())
        };
        addStep(metadata, step);
    }

    return metadata;
}

function transformLiteral(
    path: NodePath<Expression>,
    metadata: ExpressionMetadata,
    scope: Map<string, string>
) {
    const node = path.node as any;
    const step: EvaluationStep = {
        type: 'Literal',
        code: metadata.code,
        resultId: generateId('lit'),
        metadata: {
            literalType: node.type,
            literalValue: node.value
        }
    };
    addStep(metadata, step);
}

function transformIdentifier(
    path: NodePath<Identifier>,
    metadata: ExpressionMetadata,
    scope: Map<string, string>
) {
    const node = path.node;
    const binding = path.scope.getBinding(node.name);

    // Check if this is a reference to a previous step
    if (scope.has(node.name)) {
        const step: EvaluationStep = {
            type: 'Reference',
            code: node.name,
            resultId: scope.get(node.name)!,
            dependencies: [scope.get(node.name)!]
        };
        addStep(metadata, step);
        return;
    }

    // Check if this identifier is defined in with context
    const resolvesFromContext = metadata.withContext?.definedNames.includes(node.name);

    // Add to context refs if not bound locally and not in with context
    if (!binding && !resolvesFromContext) {
        metadata.contextRefs.push(node.name);
    }

    const step: EvaluationStep = {
        type: 'Identifier',
        code: node.name,
        resultId: generateId('id'),
        metadata: {
            name: node.name,
            resolvesFromContext,
            contextName: resolvesFromContext ? node.name : undefined
        }
    };
    addStep(metadata, step);
}

function transformMemberExpression(
    path: NodePath<MemberExpression>,
    metadata: ExpressionMetadata,
    scope: Map<string, string>
) {
    const objectId = transformSubexpression(
        path.get('object') as NodePath<Expression>,
        metadata,
        scope,
        transformExpression
    );

    if (path.node.computed) {
        const propertyId = transformSubexpression(
            path.get('property') as NodePath<Expression>,
            metadata,
            scope,
            transformExpression
        );

        const step: EvaluationStep = {
            type: 'ComputedProperty',
            code: `${objectId}[${propertyId}]`,
            resultId: generateId('prop'),
            dependencies: [objectId, propertyId],
            metadata: {
                objectId,
                propertyName: propertyId,
                isComputed: true
            }
        };
        addStep(metadata, step);
    } else {
        const property = (path.node.property as Identifier).name;
        const step: EvaluationStep = {
            type: 'StaticProperty',
            code: `${objectId}.${property}`,
            resultId: generateId('prop'),
            dependencies: [objectId],
            metadata: {
                objectId,
                propertyName: property,
                isComputed: false
            }
        };
        addStep(metadata, step);
    }
}

function transformCallExpression(
    path: NodePath<CallExpression>,
    metadata: ExpressionMetadata,
    scope: Map<string, string>
) {
    const calleeId = transformSubexpression(
        path.get('callee') as NodePath<Expression>,
        metadata,
        scope,
        transformExpression
    );

    const argIds: string[] = [];
    for (const argPath of path.get('arguments')) {
        if (argPath.isExpression()) {
            const argId = transformSubexpression(
                argPath,
                metadata,
                scope,
                transformExpression
            );
            argIds.push(argId);
        }
    }

    const step: EvaluationStep = {
        type: 'Call',
        code: `${calleeId}(${argIds.join(', ')})`,
        resultId: generateId('call'),
        dependencies: [calleeId, ...argIds],
        metadata: {
            calleeId,
            argumentIds: argIds
        }
    };
    addStep(metadata, step);
}

function transformBinaryExpression(
    path: NodePath<BinaryExpression>,
    metadata: ExpressionMetadata,
    scope: Map<string, string>
) {
    const leftId = transformSubexpression(
        path.get('left') as NodePath<Expression>,
        metadata,
        scope,
        transformExpression
    );

    const rightId = transformSubexpression(
        path.get('right') as NodePath<Expression>,
        metadata,
        scope,
        transformExpression
    );

    // Get metadata about operands
    const leftStep = metadata.steps.find(s => s.resultId === leftId);
    const rightStep = metadata.steps.find(s => s.resultId === rightId);

    const step: EvaluationStep = {
        type: 'BinaryOperation',
        code: `${leftId} ${path.node.operator} ${rightId}`,
        resultId: generateId('bin'),
        dependencies: [leftId, rightId],
        metadata: {
            operator: path.node.operator,
            leftId,
            rightId,
            leftOperand: {
                type: leftStep?.type || 'unknown',
                resolvesFromContext: leftStep?.metadata?.resolvesFromContext,
                contextName: leftStep?.metadata?.contextName
            },
            rightOperand: {
                type: rightStep?.type || 'unknown',
                resolvesFromContext: rightStep?.metadata?.resolvesFromContext,
                contextName: rightStep?.metadata?.contextName,
                value: rightStep?.metadata?.literalValue
            }
        }
    };
    addStep(metadata, step);
}

function transformUnaryExpression(
    path: NodePath<UnaryExpression>,
    metadata: ExpressionMetadata,
    scope: Map<string, string>
) {
    const argId = transformSubexpression(
        path.get('argument') as NodePath<Expression>,
        metadata,
        scope,
        transformExpression
    );

    const step: EvaluationStep = {
        type: 'UnaryOperation',
        code: `${path.node.operator}${argId}`,
        resultId: generateId('unary'),
        dependencies: [argId],
        metadata: {
            operatorType: path.node.operator,
            argumentId: argId
        }
    };
    addStep(metadata, step);
}

function transformLogicalExpression(
    path: NodePath<LogicalExpression>,
    metadata: ExpressionMetadata,
    scope: Map<string, string>
) {
    const leftId = transformSubexpression(
        path.get('left') as NodePath<Expression>,
        metadata,
        scope,
        transformExpression
    );

    const rightId = transformSubexpression(
        path.get('right') as NodePath<Expression>,
        metadata,
        scope,
        transformExpression
    );

    const step: EvaluationStep = {
        type: 'LogicalOperation',
        code: `${leftId} ${path.node.operator} ${rightId}`,
        resultId: generateId('logic'),
        dependencies: [leftId, rightId],
        metadata: {
            operator: path.node.operator,
            leftId,
            rightId
        }
    };
    addStep(metadata, step);
}

function transformConditionalExpression(
    path: NodePath<ConditionalExpression>,
    metadata: ExpressionMetadata,
    scope: Map<string, string>
) {
    const testId = transformSubexpression(
        path.get('test') as NodePath<Expression>,
        metadata,
        scope,
        transformExpression
    );

    const consId = transformSubexpression(
        path.get('consequent') as NodePath<Expression>,
        metadata,
        scope,
        transformExpression
    );

    const altId = transformSubexpression(
        path.get('alternate') as NodePath<Expression>,
        metadata,
        scope,
        transformExpression
    );

    const step: EvaluationStep = {
        type: 'Conditional',
        code: `${testId} ? ${consId} : ${altId}`,
        resultId: generateId('cond'),
        dependencies: [testId, consId, altId],
        metadata: {
            testId,
            consequentId: consId,
            alternateId: altId
        }
    };
    addStep(metadata, step);
}

function transformObjectExpression(
    path: NodePath<ObjectExpression>,
    metadata: ExpressionMetadata,
    scope: Map<string, string>
) {
    const properties: Array<{ key: string; valueId: string }> = [];
    const dependencies: string[] = [];

    for (const propPath of path.get('properties')) {
        if (!propPath.isObjectProperty()) continue;

        const key = propPath.node.computed
            ? (propPath.node.key as Expression).type
            : (propPath.node.key as Identifier).name;

        const valueId = transformSubexpression(
            propPath.get('value') as NodePath<Expression>,
            metadata,
            scope,
            transformExpression
        );
        properties.push({ key, valueId });
        dependencies.push(valueId);
    }

    const step: EvaluationStep = {
        type: 'ObjectLiteral',
        code: `{ ${properties.map(p => `${p.key}: ${p.valueId}`).join(', ')} }`,
        resultId: generateId('obj'),
        dependencies
    };
    addStep(metadata, step);
}

function transformArrayExpression(
    path: NodePath<ArrayExpression>,
    metadata: ExpressionMetadata,
    scope: Map<string, string>
) {
    const elementIds: string[] = [];

    for (const elemPath of path.get('elements')) {
        if (!elemPath.isExpression()) continue;

        const elemId = transformSubexpression(
            elemPath,
            metadata,
            scope,
            transformExpression
        );
        elementIds.push(elemId);
    }

    const step: EvaluationStep = {
        type: 'ArrayLiteral',
        code: `[${elementIds.join(', ')}]`,
        resultId: generateId('arr'),
        dependencies: elementIds
    };
    addStep(metadata, step);
}
