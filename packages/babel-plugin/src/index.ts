import { NodePath } from '@babel/traverse';
import * as t from '@babel/types';
import { transformSync } from '@babel/core';
import type { VerifyInput } from '@cmdr-dev/testy-core';

/**
 * Transform chain code into VerifyInput structure.
 */
export function transformChainCode(code: string): VerifyInput {
    let capturedInput: VerifyInput | undefined;

    const result = transformSync(code, {
        plugins: [babelPlugin],
        parserOpts: {
            sourceType: 'module'
        }
    });

    if (!result?.code) {
        throw new Error('Failed to transform code');
    }

    // Execute the transformed code to get the VerifyInput
    const fn = new Function('_testy_verify', `
        const verify = (...args) => {
            ${result.code}
        };
        verify();
    `);

    fn((input: VerifyInput) => {
        capturedInput = input;
    });

    if (!capturedInput) {
        throw new Error('Failed to capture VerifyInput');
    }

    return capturedInput;
}

/**
 * Check if a node is a verify() call
 */
function isVerifyCall(path: NodePath<t.CallExpression>): boolean {
    const callee = path.node.callee;
    return callee.type === 'Identifier' && callee.name === 'verify';
}

/**
 * Build AST nodes for an expression
 */
function buildNodes(expression: t.Expression, nodeId: number, path: NodePath): Record<string, any> {
    const nodes: Record<string, any> = {};

    switch (expression.type) {
        case 'BinaryExpression':
            // Add nodes for left and right operands
            const leftNodes = buildNodes(expression.left as t.Expression, nodeId, path);
            const rightNodes = buildNodes(expression.right as t.Expression, nodeId + Object.keys(leftNodes).length, path);
            const currentId = `n${nodeId + Object.keys(leftNodes).length + Object.keys(rightNodes).length}`;

            return {
                ...leftNodes,
                ...rightNodes,
                [currentId]: {
                    code: path.toString(),
                    dependencies: [
                        Object.keys(leftNodes)[Object.keys(leftNodes).length - 1],
                        Object.keys(rightNodes)[Object.keys(rightNodes).length - 1]
                    ]
                }
            };

        case 'MemberExpression':
            const objNodes = buildNodes(expression.object as t.Expression, nodeId, path);
            const currentMemberId = `n${nodeId + Object.keys(objNodes).length}`;

            return {
                ...objNodes,
                [currentMemberId]: {
                    code: path.toString(),
                    dependencies: [Object.keys(objNodes)[Object.keys(objNodes).length - 1]]
                }
            };

        case 'Identifier':
            return {
                [`n${nodeId}`]: {
                    code: expression.name,
                    dependencies: []
                }
            };

        case 'NumericLiteral':
            return {
                [`n${nodeId}`]: {
                    code: String(expression.value),
                    dependencies: []
                }
            };

        default:
            throw new Error(`Unsupported expression type: ${expression.type}`);
    }
}

/**
 * Build evaluator function for an expression
 */
function buildEvaluator(expression: t.Expression): string {
    switch (expression.type) {
        case 'BinaryExpression':
            const left = buildEvaluator(expression.left as t.Expression);
            const right = buildEvaluator(expression.right as t.Expression);
            return `(${left} ${expression.operator} ${right})`;

        case 'MemberExpression':
            const object = buildEvaluator(expression.object as t.Expression);
            const property = expression.property.type === 'Identifier' ? expression.property.name : '';
            return `${object}?.${property}`;

        case 'Identifier':
            return `(context.${expression.name} !== undefined ? context.${expression.name} : ${expression.name})`;

        case 'NumericLiteral':
            return String(expression.value);

        default:
            throw new Error(`Unsupported expression type: ${expression.type}`);
    }
}

/**
 * Build VerifyInput from a verify() call
 */
function buildVerifyInput(path: NodePath<t.CallExpression>): VerifyInput {
    const verifyExpression = path.node.arguments[0] as t.Expression;
    const nodes = buildNodes(verifyExpression, 1, path);
    const evalCode = buildEvaluator(verifyExpression);

    // Get chain steps
    const chainSteps = {
        expression: {
            code: path.toString(),
            location: {
                line: path.node.loc?.start.line ?? 0,
                column: path.node.loc?.start.column ?? 0
            }
        },
        withValues: []
    };

    // Build evaluators
    const evaluators = {
        main: new Function('context', `return ${evalCode};`) as (context: Record<string, any>) => any,
        withExpressions: []
    };

    // Build AST
    const ast = {
        code: path.toString(),
        nodes,
        rootNode: Object.keys(nodes)[Object.keys(nodes).length - 1],
        evalOrder: Object.keys(nodes)
    };

    return {
        chain: chainSteps,
        evaluators,
        ast
    };
}

/**
 * Build _testy_verify() call
 */
function buildTestyVerifyCall(verifyInput: VerifyInput) {
    const verifyInputObj = t.objectExpression([
        t.objectProperty(t.identifier('chain'), t.valueToNode(verifyInput.chain)),
        t.objectProperty(t.identifier('evaluators'), t.valueToNode(verifyInput.evaluators)),
        t.objectProperty(t.identifier('ast'), t.valueToNode(verifyInput.ast))
    ]);

    return t.callExpression(
        t.identifier('_testy_verify'),
        [verifyInputObj]
    );
}

/**
 * Babel plugin
 */
const babelPlugin = function() {
    return {
        visitor: {
            CallExpression(path: NodePath<t.CallExpression>) {
                if (isVerifyCall(path)) {
                    const verifyInput = buildVerifyInput(path);
                    path.replaceWith(buildTestyVerifyCall(verifyInput));
                }
            }
        }
    };
};

export default babelPlugin;
