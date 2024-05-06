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
    isArrayExpression
} from '@babel/types';
import { ExpressionMetadata } from './types.js';

/**
 * Transforms an expression into atomic evaluation steps
 */
export function transformExpression(
    path: NodePath<Expression>,
    scope = new Map<string, string>()
): ExpressionMetadata {
    const node = path.node;
    const code = path.hub.getCode?.() || '';
    const start = node.loc?.start;
    const end = node.loc?.end;

    const metadata: ExpressionMetadata = {
        code: node.start != null && node.end != null
            ? code.slice(node.start, node.end)
            : path.toString(),
        location: {
            start: start ? { line: start.line, column: start.column } : { line: 0, column: 0 },
            end: end ? { line: end.line, column: end.column } : { line: 0, column: 0 }
        },
        steps: [],
        contextRefs: []
    };

    // Transform based on expression type
    if (isIdentifier(node)) {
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
        // Literal or other simple expression
        metadata.steps.push({
            type: node.type,
            code: metadata.code,
            resultId: generateId(node.type.toLowerCase())
        });
    }

    return metadata;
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
        metadata.steps.push({
            type: 'Reference',
            code: node.name,
            resultId: scope.get(node.name)!
        });
        return;
    }

    // Add to context refs if not bound locally
    if (!binding) {
        metadata.contextRefs.push(node.name);
    }

    metadata.steps.push({
        type: 'Identifier',
        code: node.name,
        resultId: generateId('id')
    });
}

function transformMemberExpression(
    path: NodePath<MemberExpression>,
    metadata: ExpressionMetadata,
    scope: Map<string, string>
) {
    // Transform object
    const objectMeta = transformExpression(path.get('object') as NodePath<Expression>, scope);
    metadata.steps.push(...objectMeta.steps);
    metadata.contextRefs.push(...objectMeta.contextRefs);

    const objectId = objectMeta.steps[objectMeta.steps.length - 1].resultId;

    // Transform property if computed
    if (path.node.computed) {
        const propertyMeta = transformExpression(path.get('property') as NodePath<Expression>, scope);
        metadata.steps.push(...propertyMeta.steps);
        metadata.contextRefs.push(...propertyMeta.contextRefs);
        const propertyId = propertyMeta.steps[propertyMeta.steps.length - 1].resultId;

        metadata.steps.push({
            type: 'ComputedProperty',
            code: `${objectId}[${propertyId}]`,
            resultId: generateId('prop')
        });
    } else {
        // Static property
        const property = (path.node.property as Identifier).name;
        metadata.steps.push({
            type: 'StaticProperty',
            code: `${objectId}.${property}`,
            resultId: generateId('prop')
        });
    }
}

function transformCallExpression(
    path: NodePath<CallExpression>,
    metadata: ExpressionMetadata,
    scope: Map<string, string>
) {
    // Transform callee
    const calleeMeta = transformExpression(path.get('callee') as NodePath<Expression>, scope);
    metadata.steps.push(...calleeMeta.steps);
    metadata.contextRefs.push(...calleeMeta.contextRefs);

    const calleeId = calleeMeta.steps[calleeMeta.steps.length - 1].resultId;

    // Transform arguments
    const argIds: string[] = [];
    for (const argPath of path.get('arguments')) {
        if (argPath.isExpression()) {
            const argMeta = transformExpression(argPath, scope);
            metadata.steps.push(...argMeta.steps);
            metadata.contextRefs.push(...argMeta.contextRefs);
            argIds.push(argMeta.steps[argMeta.steps.length - 1].resultId);
        }
    }

    metadata.steps.push({
        type: 'Call',
        code: `${calleeId}(${argIds.join(', ')})`,
        resultId: generateId('call')
    });
}

function transformBinaryExpression(
    path: NodePath<BinaryExpression>,
    metadata: ExpressionMetadata,
    scope: Map<string, string>
) {
    // Transform left operand
    const leftMeta = transformExpression(path.get('left') as NodePath<Expression>, scope);
    metadata.steps.push(...leftMeta.steps);
    metadata.contextRefs.push(...leftMeta.contextRefs);

    const leftId = leftMeta.steps[leftMeta.steps.length - 1].resultId;

    // Transform right operand
    const rightMeta = transformExpression(path.get('right') as NodePath<Expression>, scope);
    metadata.steps.push(...rightMeta.steps);
    metadata.contextRefs.push(...rightMeta.contextRefs);

    const rightId = rightMeta.steps[rightMeta.steps.length - 1].resultId;

    metadata.steps.push({
        type: 'BinaryOperation',
        code: `${leftId} ${path.node.operator} ${rightId}`,
        resultId: generateId('bin')
    });
}

function transformUnaryExpression(
    path: NodePath<UnaryExpression>,
    metadata: ExpressionMetadata,
    scope: Map<string, string>
) {
    // Transform argument
    const argMeta = transformExpression(path.get('argument') as NodePath<Expression>, scope);
    metadata.steps.push(...argMeta.steps);
    metadata.contextRefs.push(...argMeta.contextRefs);

    const argId = argMeta.steps[argMeta.steps.length - 1].resultId;

    metadata.steps.push({
        type: 'UnaryOperation',
        code: `${path.node.operator}${argId}`,
        resultId: generateId('unary')
    });
}

function transformLogicalExpression(
    path: NodePath<LogicalExpression>,
    metadata: ExpressionMetadata,
    scope: Map<string, string>
) {
    // Transform left operand
    const leftMeta = transformExpression(path.get('left') as NodePath<Expression>, scope);
    metadata.steps.push(...leftMeta.steps);
    metadata.contextRefs.push(...leftMeta.contextRefs);

    const leftId = leftMeta.steps[leftMeta.steps.length - 1].resultId;

    // Transform right operand
    const rightMeta = transformExpression(path.get('right') as NodePath<Expression>, scope);
    metadata.steps.push(...rightMeta.steps);
    metadata.contextRefs.push(...rightMeta.contextRefs);

    const rightId = rightMeta.steps[rightMeta.steps.length - 1].resultId;

    metadata.steps.push({
        type: 'LogicalOperation',
        code: `${leftId} ${path.node.operator} ${rightId}`,
        resultId: generateId('logic')
    });
}

function transformConditionalExpression(
    path: NodePath<ConditionalExpression>,
    metadata: ExpressionMetadata,
    scope: Map<string, string>
) {
    // Transform test
    const testMeta = transformExpression(path.get('test') as NodePath<Expression>, scope);
    metadata.steps.push(...testMeta.steps);
    metadata.contextRefs.push(...testMeta.contextRefs);

    const testId = testMeta.steps[testMeta.steps.length - 1].resultId;

    // Transform consequent
    const consMeta = transformExpression(path.get('consequent') as NodePath<Expression>, scope);
    metadata.steps.push(...consMeta.steps);
    metadata.contextRefs.push(...consMeta.contextRefs);

    const consId = consMeta.steps[consMeta.steps.length - 1].resultId;

    // Transform alternate
    const altMeta = transformExpression(path.get('alternate') as NodePath<Expression>, scope);
    metadata.steps.push(...altMeta.steps);
    metadata.contextRefs.push(...altMeta.contextRefs);

    const altId = altMeta.steps[altMeta.steps.length - 1].resultId;

    metadata.steps.push({
        type: 'Conditional',
        code: `${testId} ? ${consId} : ${altId}`,
        resultId: generateId('cond')
    });
}

function transformObjectExpression(
    path: NodePath<ObjectExpression>,
    metadata: ExpressionMetadata,
    scope: Map<string, string>
) {
    const properties: Array<{ key: string; valueId: string }> = [];

    for (const propPath of path.get('properties')) {
        if (!propPath.isObjectProperty()) continue;

        const key = propPath.node.computed
            ? (propPath.node.key as Expression).type
            : (propPath.node.key as Identifier).name;

        const valueMeta = transformExpression(propPath.get('value') as NodePath<Expression>, scope);
        metadata.steps.push(...valueMeta.steps);
        metadata.contextRefs.push(...valueMeta.contextRefs);

        properties.push({
            key,
            valueId: valueMeta.steps[valueMeta.steps.length - 1].resultId
        });
    }

    metadata.steps.push({
        type: 'ObjectLiteral',
        code: `{ ${properties.map(p => `${p.key}: ${p.valueId}`).join(', ')} }`,
        resultId: generateId('obj')
    });
}

function transformArrayExpression(
    path: NodePath<ArrayExpression>,
    metadata: ExpressionMetadata,
    scope: Map<string, string>
) {
    const elementIds: string[] = [];

    for (const elemPath of path.get('elements')) {
        if (!elemPath.isExpression()) continue;

        const elemMeta = transformExpression(elemPath, scope);
        metadata.steps.push(...elemMeta.steps);
        metadata.contextRefs.push(...elemMeta.contextRefs);

        elementIds.push(elemMeta.steps[elemMeta.steps.length - 1].resultId);
    }

    metadata.steps.push({
        type: 'ArrayLiteral',
        code: `[${elementIds.join(', ')}]`,
        resultId: generateId('arr')
    });
}

// Counter for generating unique IDs
let idCounter = 0;

function generateId(prefix: string): string {
    return `_${prefix}_${++idCounter}`;
}
