import { NodePath } from '@babel/traverse';
import * as t from '@babel/types';
import { transformSync } from '@babel/core';
import type { VerifyInput } from '@cmdr-dev/testy-core';
import { createLogger } from '@cmdr-dev/testy-shared';

const logger = createLogger('babel-plugin');

function logAstStructure(path: NodePath) {
    const result = [];
    let current: NodePath | null = path;
    while (current) {
        const node = current.node;
        if (!node) continue;

        const info: any = {
            type: current.type,
            nodeType: node.type
        };

        if (t.isCallExpression(node)) {
            info.calleeType = node.callee.type;
            if (t.isMemberExpression(node.callee) && t.isIdentifier(node.callee.property)) {
                info.propertyName = node.callee.property.name;
            }
        }

        result.push(info);
        current = current.parentPath;
    }
    logger.debug('Full AST path', { structure: result });
}

/**
 * Transform chain code into VerifyInput structure.
 */
export function transformChainCode(code: string): VerifyInput {
    logger.debug('Transforming chain code', { code });
    let capturedInput: VerifyInput | undefined;

    const result = transformSync(code, {
        plugins: [babelPlugin],
        parserOpts: {
            sourceType: 'module'
        }
    });

    if (!result?.code) {
        logger.error('Failed to transform code');
        throw new Error('Failed to transform code');
    }

    logger.debug('Transformed code', { code: result.code });

    // Execute the transformed code to get the VerifyInput
    const fn = new Function('_testy_verify', `
        const verify = (...args) => {
            const chain = ${result.code};
            return chain;
        };
        return verify();
    `);

    capturedInput = fn((input: VerifyInput) => {
        logger.debug('Captured verify input', { input });
        return input;
    });

    if (!capturedInput) {
        logger.error('Failed to capture VerifyInput');
        throw new Error('Failed to capture VerifyInput');
    }

    return capturedInput;
}

/**
 * Check if a node is a verify() call
 */
function isVerifyCall(path: NodePath<t.CallExpression>): boolean {
    const callee = path.node.callee;
    return t.isIdentifier(callee) && callee.name === 'verify';
}

/**
 * Collect all chained method calls
 */
function collectChainedCalls(initialPath: NodePath<t.CallExpression>) {
    const calls: t.CallExpression[] = [];
    let current: NodePath | null = initialPath;

    // Log initial path structure
    logger.debug('Inspecting initial path', {
        node: initialPath.node,
        parentType: initialPath.parentPath?.type,
        grandparentType: initialPath.parentPath?.parentPath?.type
    });

    // Log full AST structure
    logAstStructure(initialPath);

    // First, traverse up to find the top-most call in the chain
    while (current?.parentPath) {
        const parent: NodePath<t.Node> = current.parentPath;
        if (t.isCallExpression(parent.node) && t.isMemberExpression(parent.node.callee)) {
            current = parent;
        } else {
            break;
        }
    }

    // Now traverse down the chain collecting calls
    while (current && t.isCallExpression(current.node)) {
        logger.debug('Found call expression', {
            callee: current.node.callee,
            type: current.node.type,
            parentType: current.parentPath?.type
        });
        calls.push(current.node);

        // Move to the next call in the chain
        if (t.isMemberExpression(current.node.callee)) {
            const calleePath: NodePath<t.Node> = current.get('callee') as NodePath<t.Node>;
            const objectPath: NodePath<t.Node> | Array<NodePath<t.Node>> = Array.isArray(calleePath)
                ? calleePath[0].get('object')
                : calleePath.get('object');
            current = Array.isArray(objectPath) ? objectPath[0] : objectPath;
        } else {
            break;
        }
    }

    logger.debug('Collected chain calls', {
        calls: calls.map(c => {
            if (t.isMemberExpression(c.callee)) {
                return {
                    type: 'method',
                    name: t.isIdentifier(c.callee.property) ? c.callee.property.name : 'unknown',
                    args: c.arguments.map(arg => arg.type)
                };
            }
            return {
                type: 'function',
                name: 'verify',
                args: c.arguments.map(arg => arg.type)
            };
        })
    });
    return calls;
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
            logger.error('Unsupported expression type', { type: expression.type });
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
            logger.error('Unsupported expression type', { type: expression.type });
            throw new Error(`Unsupported expression type: ${expression.type}`);
    }
}

/**
 * Process a with() call in the chain
 */
function processWithCall(call: t.CallExpression, path: NodePath<t.CallExpression>): { name: string; expression: t.Expression } {
    if (call.arguments.length !== 2) {
        logger.error('Invalid with() call', { args: call.arguments.length });
        throw new Error('with() requires two arguments');
    }

    const nameArg = call.arguments[0];
    const exprArg = call.arguments[1];

    if (!t.isStringLiteral(nameArg)) {
        logger.error('Invalid with() name argument', { type: nameArg.type });
        throw new Error('First argument to with() must be a string literal');
    }

    if (!t.isExpression(exprArg)) {
        logger.error('Invalid with() expression argument', { type: exprArg.type });
        throw new Error('Second argument to with() must be an expression');
    }

    return {
        name: nameArg.value,
        expression: exprArg
    };
}

/**
 * Process a msg() call in the chain
 */
function processMsgCall(call: t.CallExpression): string {
    if (call.arguments.length !== 1) {
        logger.error('Invalid msg() call', { args: call.arguments.length });
        throw new Error('msg() requires one argument');
    }

    const msgArg = call.arguments[0];
    if (!t.isStringLiteral(msgArg)) {
        logger.error('Invalid msg() argument', { type: msgArg.type });
        throw new Error('Argument to msg() must be a string literal');
    }

    return msgArg.value;
}

/**
 * Build VerifyInput from a verify() call
 */
function buildVerifyInput(path: NodePath<t.CallExpression>): VerifyInput {
    logger.debug('Building verify input', { path: path.toString() });

    const verifyExpression = path.node.arguments[0] as t.Expression;
    const nodes = buildNodes(verifyExpression, 1, path);
    const evalCode = buildEvaluator(verifyExpression);

    logger.debug('Built expression nodes', { nodes });

    // Collect all chained calls
    const chainCalls = collectChainedCalls(path);
    logger.debug('Collected chain calls', { chainCalls: chainCalls.map(c => c.type) });

    // Process chain calls
    const withValues: Array<{ name: string; code: string; location: { line: number; column: number; } }> = [];
    const withExpressions: Array<{ name: string; evaluate: (context: Record<string, any>) => any }> = [];
    let messageTemplate: string | undefined;

    for (const call of chainCalls) {
        if (t.isMemberExpression(call.callee)) {
            const methodName = t.isIdentifier(call.callee.property) ? call.callee.property.name : '';

            switch (methodName) {
                case 'with': {
                    const { name, expression } = processWithCall(call, path);
                    const exprEvalCode = buildEvaluator(expression);
                    withValues.push({
                        name,
                        code: path.getSource(),
                        location: {
                            line: call.loc?.start.line ?? 0,
                            column: call.loc?.start.column ?? 0
                        }
                    });
                    withExpressions.push({
                        name,
                        evaluate: new Function('context', `return ${exprEvalCode};`) as (context: Record<string, any>) => any
                    });
                    break;
                }
                case 'msg': {
                    messageTemplate = processMsgCall(call);
                    break;
                }
            }
        }
    }

    // Get chain steps
    const chainSteps = {
        expression: {
            code: path.toString(),
            location: {
                line: path.node.loc?.start.line ?? 0,
                column: path.node.loc?.start.column ?? 0
            }
        },
        message: messageTemplate ? {
            template: messageTemplate,
            location: {
                line: path.node.loc?.start.line ?? 0,
                column: path.node.loc?.start.column ?? 0
            }
        } : undefined,
        withValues
    };

    // Build evaluators
    const evaluators = {
        main: new Function('context', `return ${evalCode};`) as (context: Record<string, any>) => any,
        withExpressions
    };

    // Build AST
    const ast = {
        code: path.toString(),
        nodes,
        rootNode: Object.keys(nodes)[Object.keys(nodes).length - 1],
        evalOrder: Object.keys(nodes)
    };

    const verifyInput = {
        chain: chainSteps,
        evaluators,
        ast
    };

    logger.debug('Built verify input', { verifyInput });
    return verifyInput;
}

/**
 * Build _testy_verify() call
 */
function buildTestyVerifyCall(verifyInput: VerifyInput) {
    logger.debug('Building _testy_verify call', { verifyInput });

    // Create function expressions for evaluators
    const mainFn = t.stringLiteral(verifyInput.evaluators.main.toString());

    const withExpressions = verifyInput.evaluators.withExpressions.map((w: { name: string; evaluate: Function }) => ({
        name: w.name,
        evaluate: t.stringLiteral(w.evaluate.toString())
    }));

    const evaluatorsObj = t.objectExpression([
        t.objectProperty(t.identifier('main'), mainFn),
        t.objectProperty(
            t.identifier('withExpressions'),
            t.arrayExpression(
                withExpressions.map(w =>
                    t.objectExpression([
                        t.objectProperty(t.identifier('name'), t.stringLiteral(w.name)),
                        t.objectProperty(t.identifier('evaluate'), w.evaluate)
                    ])
                )
            )
        )
    ]);

    const verifyInputObj = t.objectExpression([
        t.objectProperty(t.identifier('chain'), t.valueToNode(verifyInput.chain)),
        t.objectProperty(t.identifier('evaluators'), evaluatorsObj),
        t.objectProperty(t.identifier('ast'), t.valueToNode(verifyInput.ast))
    ]);

    const call = t.callExpression(
        t.identifier('_testy_verify'),
        [verifyInputObj]
    );

    logger.debug('Built _testy_verify call', { call: call.type });
    return call;
}

/**
 * Babel plugin
 */
const babelPlugin = function() {
    return {
        visitor: {
            CallExpression(path: NodePath<t.CallExpression>) {
                if (isVerifyCall(path)) {
                    logger.debug('Found verify() call', { path: path.toString() });
                    const verifyInput = buildVerifyInput(path);
                    path.replaceWith(buildTestyVerifyCall(verifyInput));
                }
            }
        }
    };
};

export default babelPlugin;
