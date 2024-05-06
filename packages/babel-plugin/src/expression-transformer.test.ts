import { describe, test, expect } from 'vitest';
import { parse } from '@babel/parser';
import { NodePath } from '@babel/traverse';
import { Expression } from '@babel/types';
import { transformExpression } from './expression-transformer.js';

function createNodePath(node: any, parent: any = null): NodePath<Expression> {
    const path = {
        node,
        toString: () => node.type,
        type: node.type,
        get: (key: string) => {
            if (key === 'arguments' || key === 'elements' || key === 'properties') {
                const items = node[key] || [];
                return items.map((item: any) => createNodePath(item, node));
            }
            const parts = key.split('.');
            let current = node;
            for (const part of parts) {
                if (current && current[part]) {
                    current = current[part];
                } else {
                    return null;
                }
            }
            return createNodePath(current, node);
        },
        hub: { getCode: () => node.type },
        scope: {
            getBinding: () => null
        },
        parentPath: parent ? createNodePath(parent) : null,
        isExpression: () => true,
        isObjectProperty: () => node.type === 'ObjectProperty',
        isCallExpression: () => node.type === 'CallExpression',
        isMemberExpression: () => node.type === 'MemberExpression'
    } as any;

    // Add array-like behavior for arguments/elements
    if (node.arguments) {
        path[Symbol.iterator] = function* () {
            for (const arg of node.arguments) {
                yield createNodePath(arg, node);
            }
        };
    }
    if (node.elements) {
        path[Symbol.iterator] = function* () {
            for (const elem of node.elements) {
                yield createNodePath(elem, node);
            }
        };
    }
    if (node.properties) {
        path[Symbol.iterator] = function* () {
            for (const prop of node.properties) {
                yield createNodePath(prop, node);
            }
        };
    }

    return path;
}

function parseExpression(code: string): NodePath<Expression> {
    const ast = parse(code, {
        sourceType: 'module',
        plugins: ['typescript']
    });
    const expression = (ast.program.body[0] as any).expression;
    return createNodePath(expression);
}

describe('expression transformer', () => {
    test('transforms literal', () => {
        const path = parseExpression('42');
        const result = transformExpression(path);

        expect(result.steps).toHaveLength(1);
        expect(result.steps[0]).toMatchObject({
            type: 'Literal',
            metadata: {
                literalType: 'NumericLiteral',
                literalValue: 42
            }
        });
    });

    test('transforms identifier', () => {
        const path = parseExpression('x');
        const result = transformExpression(path);

        expect(result.steps).toHaveLength(1);
        expect(result.steps[0]).toMatchObject({
            type: 'Identifier'
        });
        expect(result.contextRefs).toContain('x');
    });

    test('transforms binary expression', () => {
        const path = parseExpression('x + y');
        const result = transformExpression(path);

        expect(result.steps).toHaveLength(3);
        expect(result.steps[2]).toMatchObject({
            type: 'BinaryOperation',
            metadata: {
                operator: '+'
            }
        });
        expect(result.contextRefs).toContain('x');
        expect(result.contextRefs).toContain('y');
    });

    test('transforms member expression', () => {
        const path = parseExpression('obj.prop');
        const result = transformExpression(path);

        expect(result.steps).toHaveLength(2);
        expect(result.steps[1]).toMatchObject({
            type: 'StaticProperty',
            metadata: {
                propertyName: 'prop',
                isComputed: false
            }
        });
        expect(result.contextRefs).toContain('obj');
    });

    test('transforms computed member expression', () => {
        const path = parseExpression('arr[idx]');
        const result = transformExpression(path);

        expect(result.steps).toHaveLength(3);
        expect(result.steps[2]).toMatchObject({
            type: 'ComputedProperty',
            metadata: {
                isComputed: true
            }
        });
        expect(result.contextRefs).toContain('arr');
        expect(result.contextRefs).toContain('idx');
    });

    test('transforms call expression', () => {
        const path = parseExpression('fn(x, y)');
        const result = transformExpression(path);

        expect(result.steps).toHaveLength(4);
        expect(result.steps[3]).toMatchObject({
            type: 'Call'
        });
        expect(result.contextRefs).toContain('fn');
        expect(result.contextRefs).toContain('x');
        expect(result.contextRefs).toContain('y');
    });

    test('transforms unary expression', () => {
        const path = parseExpression('!x');
        const result = transformExpression(path);

        expect(result.steps).toHaveLength(2);
        expect(result.steps[1]).toMatchObject({
            type: 'UnaryOperation',
            metadata: {
                operatorType: '!'
            }
        });
        expect(result.contextRefs).toContain('x');
    });

    test('transforms logical expression', () => {
        const path = parseExpression('x && y');
        const result = transformExpression(path);

        expect(result.steps).toHaveLength(3);
        expect(result.steps[2]).toMatchObject({
            type: 'LogicalOperation',
            metadata: {
                operator: '&&'
            }
        });
        expect(result.contextRefs).toContain('x');
        expect(result.contextRefs).toContain('y');
    });

    test('transforms conditional expression', () => {
        const path = parseExpression('test ? cons : alt');
        const result = transformExpression(path);

        expect(result.steps).toHaveLength(4);
        expect(result.steps[3]).toMatchObject({
            type: 'Conditional'
        });
        expect(result.contextRefs).toContain('test');
        expect(result.contextRefs).toContain('cons');
        expect(result.contextRefs).toContain('alt');
    });

    test('transforms object expression', () => {
        const path = parseExpression('({ a: x, b: y })');
        const result = transformExpression(path);

        expect(result.steps).toHaveLength(3);
        expect(result.steps[2]).toMatchObject({
            type: 'ObjectLiteral'
        });
        expect(result.contextRefs).toContain('x');
        expect(result.contextRefs).toContain('y');
    });

    test('transforms array expression', () => {
        const path = parseExpression('[x, y]');
        const result = transformExpression(path);

        expect(result.steps).toHaveLength(3);
        expect(result.steps[2]).toMatchObject({
            type: 'ArrayLiteral'
        });
        expect(result.contextRefs).toContain('x');
        expect(result.contextRefs).toContain('y');
    });

    test('tracks dependencies correctly', () => {
        const path = parseExpression('a + b * (c - d)');
        const result = transformExpression(path);

        // Should have steps for: a, b, c, d, (c-d), b*(c-d), a+b*(c-d)
        expect(result.steps).toHaveLength(7);

        // Check evaluation order
        expect(result.evaluationOrder?.sequence).toHaveLength(7);

        // Check dependencies
        const deps = result.evaluationOrder?.dependencies;
        expect(deps).toBeDefined();

        // Final operation should depend on 'a' and the result of b*(c-d)
        const finalStep = result.steps[6];
        expect(deps![finalStep.resultId]).toContain(result.steps[0].resultId); // a
        expect(deps![finalStep.resultId]).toContain(result.steps[5].resultId); // b*(c-d)

        // b*(c-d) should depend on 'b' and (c-d)
        const mulStep = result.steps[5];
        expect(deps![mulStep.resultId]).toContain(result.steps[1].resultId); // b
        expect(deps![mulStep.resultId]).toContain(result.steps[4].resultId); // (c-d)

        // (c-d) should depend on 'c' and 'd'
        const subStep = result.steps[4];
        expect(deps![subStep.resultId]).toContain(result.steps[2].resultId); // c
        expect(deps![subStep.resultId]).toContain(result.steps[3].resultId); // d
    });
});
