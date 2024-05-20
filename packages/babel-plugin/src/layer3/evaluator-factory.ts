/**
 * Evaluator Factory for Testy validation system.
 *
 * This module is responsible for creating evaluator functions for expression nodes.
 */

import { getLogger } from '@cmdr-dev/testy-shared';
import {
    NodeEvaluationError,
    TestyError
} from '@cmdr-dev/testy-core';
import { ExprNode, ExprNodes, NodeGenerationError } from './expr-generator.js';

// Module logger
const logger = getLogger('babel-plugin:evaluator-factory');

/**
 * Generate evaluator functions for expression nodes.
 *
 * @param nodes Expression nodes
 */
export function generateEvaluatorFunctions(nodes: ExprNodes): void {
    try {
        Object.entries(nodes).forEach(([id, node]) => {
            (node as ExprNode).eval = createEvaluatorFunction((node as ExprNode).code, parseInt(id, 10), nodes);
        });
    } catch (err: unknown) {
        // Handle errors based on their type
        if (err instanceof TestyError) {
            throw err;
        }

        // Wrap other errors
        const error = err instanceof Error ? err : new Error(String(err));
        throw new NodeGenerationError(
            `Failed to generate evaluator functions: ${error.message}`,
            {
                cause: error,
                details: {
                    nodes,
                    originalError: error
                }
            }
        );
    }
}

/**
 * Create an evaluator function for an expression node.
 *
 * @param code Source code
 * @param nodeId Node ID
 * @param nodes All expression nodes
 * @returns Evaluator function
 */
function createEvaluatorFunction(
    code: string,
    nodeId: number,
    nodes: ExprNodes
): (ctx: any, res: Record<number, any>) => any {
    try {
        // Find child nodes for this node
        const childIds = Object.entries(nodes)
            .filter(([_, entry]) => (entry as ExprNode).parent === nodeId)
            .map(([id]) => Number(id));

        logger.debug(`Creating evaluator for node ${nodeId} (${code}), children: ${childIds.join(', ')}`);

        // For leaf nodes (simple identifiers and literals)
        if (isSimpleIdentifier(code)) {
            return (ctx, res) => {
                try {
                    return ctx[code] !== undefined ? ctx[code] : eval(code);
                } catch (error) {
                    throw new NodeEvaluationError(
                        `Failed to evaluate identifier: ${code}`,
                        {
                            cause: error,
                            details: { nodeId, code, error }
                        }
                    );
                }
            };
        }

        // For literals
        if (isLiteral(code)) {
            return (ctx, res) => {
                try {
                    return eval(code);
                } catch (error) {
                    throw new NodeEvaluationError(
                        `Failed to evaluate literal: ${code}`,
                        {
                            cause: error,
                            details: { nodeId, code, error }
                        }
                    );
                }
            };
        }

        // For binary expressions
        if (isBinaryExpression(code) && !code.includes('&&') && !code.includes('||')) {
            if (childIds.length === 2) {
                const [leftId, rightId] = childIds;
                const operator = extractOperator(code);

                logger.debug(`Binary expression: ${code}, operator: ${operator}`);
                logger.debug(`  Left operand (${leftId}): ${nodes[leftId].code}`);
                logger.debug(`  Right operand (${rightId}): ${nodes[rightId].code}`);

                return (ctx, res) => {
                    try {
                        // Ensure children are evaluated
                        if (!(leftId in res)) {
                            res[leftId] = nodes[leftId].eval(ctx, res);
                        }
                        if (!(rightId in res)) {
                            res[rightId] = nodes[rightId].eval(ctx, res);
                        }

                        // Use the cached results
                        return evaluateBinaryOperation(res[leftId], operator, res[rightId]);
                    } catch (error) {
                        throw new NodeEvaluationError(
                            `Failed to evaluate binary expression: ${code}`,
                            {
                                cause: error,
                                details: { nodeId, code, error, leftId, rightId }
                            }
                        );
                    }
                };
            }
        }

        // For logical expressions (&&, ||)
        if (code.includes('&&') || code.includes('||')) {
            if (childIds.length === 2) {
                const [leftId, rightId] = childIds;
                const operator = code.includes('&&') ? '&&' : '||';

                logger.debug(`Logical expression: ${code}, operator: ${operator}`);
                logger.debug(`  Left operand (${leftId}): ${nodes[leftId].code}`);
                logger.debug(`  Right operand (${rightId}): ${nodes[rightId].code}`);

                return (ctx, res) => {
                    try {
                        // Evaluate left operand first
                        if (!(leftId in res)) {
                            res[leftId] = nodes[leftId].eval(ctx, res);
                        }

                        // Short-circuit evaluation
                        if (operator === '&&' && !res[leftId]) {
                            return false;
                        }
                        if (operator === '||' && res[leftId]) {
                            return true;
                        }

                        // Evaluate right operand if needed
                        if (!(rightId in res)) {
                            res[rightId] = nodes[rightId].eval(ctx, res);
                        }

                        // Return final result
                        return operator === '&&' ?
                            Boolean(res[leftId]) && Boolean(res[rightId]) :
                            Boolean(res[leftId]) || Boolean(res[rightId]);
                    } catch (error) {
                        throw new NodeEvaluationError(
                            `Failed to evaluate logical expression: ${code}`,
                            {
                                cause: error,
                                details: { nodeId, code, error, leftId, rightId }
                            }
                        );
                    }
                };
            }
        }

        // For member expressions
        if (isMemberExpression(code)) {
            if (childIds.length > 0) {
                const objectId = childIds[0];
                const property = extractProperty(code);

                logger.debug(`Member expression: ${code}, property: ${property}`);
                logger.debug(`  Object (${objectId}): ${nodes[objectId].code}`);

                return (ctx, res) => {
                    try {
                        // Ensure object is evaluated
                        if (!(objectId in res)) {
                            res[objectId] = nodes[objectId].eval(ctx, res);
                        }

                        const object = res[objectId];

                        // Check for null/undefined
                        if (object === null || object === undefined) {
                            throw new NodeEvaluationError(
                                `Cannot access property '${property}' of ${object}`,
                                {
                                    details: { nodeId, code, object, property }
                                }
                            );
                        }

                        return object[property];
                    } catch (error) {
                        throw new NodeEvaluationError(
                            `Failed to evaluate member expression: ${code}`,
                            {
                                cause: error,
                                details: { nodeId, code, error, objectId, property }
                            }
                        );
                    }
                };
            }
        }

        // For function calls
        if (isFunctionCall(code)) {
            if (childIds.length > 0) {
                const calleeId = childIds[0];
                const argIds = childIds.slice(1);

                logger.debug(`Function call: ${code}`);
                logger.debug(`  Callee (${calleeId}): ${nodes[calleeId].code}`);
                argIds.forEach((argId, i) => {
                    logger.debug(`  Arg ${i} (${argId}): ${nodes[argId].code}`);
                });

                return (ctx, res) => {
                    try {
                        // Ensure callee is evaluated
                        if (!(calleeId in res)) {
                            res[calleeId] = nodes[calleeId].eval(ctx, res);
                        }

                        const func = res[calleeId];

                        // Check if the function exists
                        if (typeof func !== 'function') {
                            throw new NodeEvaluationError(
                                `${func} is not a function`,
                                {
                                    details: { nodeId, code, func }
                                }
                            );
                        }

                        // Evaluate arguments
                        const args = argIds.map(argId => {
                            if (!(argId in res)) {
                                res[argId] = nodes[argId].eval(ctx, res);
                            }
                            return res[argId];
                        });

                        return func(...args);
                    } catch (error) {
                        throw new NodeEvaluationError(
                            `Failed to call function: ${code}`,
                            {
                                cause: error,
                                details: { nodeId, code, error, calleeId, argIds }
                            }
                        );
                    }
                };
            }
        }

        // For the root node with no parent
        if (nodes[nodeId].parent === null && childIds.length > 0) {
            logger.debug(`Root node with children: ${code}`);

            // For binary expressions at the root
            if (isBinaryExpression(code) && childIds.length === 2) {
                const [leftId, rightId] = childIds;
                const operator = extractOperator(code);

                return (ctx, res) => {
                    try {
                        // Ensure children are evaluated
                        if (!(leftId in res)) {
                            res[leftId] = nodes[leftId].eval(ctx, res);
                        }
                        if (!(rightId in res)) {
                            res[rightId] = nodes[rightId].eval(ctx, res);
                        }

                        // Use the cached results
                        return evaluateBinaryOperation(res[leftId], operator, res[rightId]);
                    } catch (error) {
                        throw new NodeEvaluationError(
                            `Failed to evaluate root binary expression: ${code}`,
                            {
                                cause: error,
                                details: { nodeId, code, error, leftId, rightId }
                            }
                        );
                    }
                };
            }
        }

        // Generic fallback evaluator
        logger.debug(`Using fallback evaluator for: ${code}`);
        return (ctx, res) => {
            try {
                // For simple cases, try direct evaluation
                if (isSimpleIdentifier(code)) {
                    return ctx[code] !== undefined ? ctx[code] : eval(code);
                }
                if (isLiteral(code)) {
                    return eval(code);
                }

                // Last resort: evaluate the full expression
                return evaluateExpression(code, ctx, res);
            } catch (error) {
                throw new NodeEvaluationError(
                    `Failed to evaluate expression: ${code}`,
                    {
                        cause: error,
                        details: { nodeId, code, error }
                    }
                );
            }
        };
    } catch (err: unknown) {
        // Handle errors based on their type
        if (err instanceof TestyError) {
            throw err;
        }

        // Wrap other errors
        const error = err instanceof Error ? err : new Error(String(err));
        throw new NodeGenerationError(
            `Failed to create evaluator for node ${nodeId}: ${error.message}`,
            {
                cause: error,
                details: {
                    nodeId,
                    code,
                    originalError: error
                }
            }
        );
    }
}

/**
 * Check if a code string is a simple identifier.
 */
function isSimpleIdentifier(code: string): boolean {
    return /^[a-zA-Z_$][a-zA-Z0-9_$]*$/.test(code);
}

/**
 * Check if a code string is a literal value.
 */
function isLiteral(code: string): boolean {
    return /^(true|false|null|undefined|\d+|".*"|'.*'|`.*`)$/.test(code);
}

/**
 * Check if a code string is a binary expression.
 */
function isBinaryExpression(code: string): boolean {
    return /[+\-*/%<>!=&|^]/.test(code);
}

/**
 * Check if a code string is a member expression.
 */
function isMemberExpression(code: string): boolean {
    return /\.|\[.*\]/.test(code);
}

/**
 * Check if a code string is a function call.
 */
function isFunctionCall(code: string): boolean {
    return /\(.*\)$/.test(code);
}

/**
 * Create an evaluator for binary expressions.
 */
function createBinaryEvaluator(
    code: string,
    nodeId: number,
    nodes: ExprNodes
): (ctx: any, res: Record<number, any>) => any {
    return (ctx, res) => {
        try {
            // Find child nodes that are operands
            const childIds = Object.entries(nodes)
                .filter(([_, entry]) => (entry as ExprNode).parent === nodeId)
                .map(([id]) => Number(id));

            // If we have the child results, use them
            if (childIds.length === 2 && childIds.every(id => id in res)) {
                const [leftId, rightId] = childIds;
                const operator = extractOperator(code);

                return evaluateBinaryOperation(res[leftId], operator, res[rightId]);
            }

            // Otherwise, evaluate the full expression
            return evaluateExpression(code, ctx, res);
        } catch (error) {
            throw new NodeEvaluationError(
                `Failed to evaluate binary expression: ${code}`,
                {
                    cause: error,
                    details: { nodeId, code, error }
                }
            );
        }
    };
}

/**
 * Extract the operator from a binary expression.
 */
function extractOperator(code: string): string {
    const match = code.match(/[+\-*/%<>!=&|^]+/);
    return match ? match[0] : '';
}

/**
 * Evaluate a binary operation.
 */
function evaluateBinaryOperation(left: any, operator: string, right: any): any {
    switch (operator) {
        case '+': return left + right;
        case '-': return left - right;
        case '*': return left * right;
        case '/': return left / right;
        case '%': return left % right;
        case '<': return left < right;
        case '<=': return left <= right;
        case '>': return left > right;
        case '>=': return left >= right;
        case '==': return left == right;
        case '===': return left === right;
        case '!=': return left != right;
        case '!==': return left !== right;
        case '&&': return left && right;
        case '||': return left || right;
        default:
            throw new NodeEvaluationError(
                `Unsupported operator: ${operator}`,
                {
                    details: { left, operator, right }
                }
            );
    }
}

/**
 * Create an evaluator for member expressions.
 */
function createMemberEvaluator(
    code: string,
    nodeId: number,
    nodes: ExprNodes
): (ctx: any, res: Record<number, any>) => any {
    return (ctx, res) => {
        try {
            // Find the child node that is the object
            const objectId = Object.entries(nodes)
                .filter(([_, entry]) => (entry as ExprNode).parent === nodeId)
                .map(([id]) => Number(id))[0];

            if (objectId !== undefined && objectId in res) {
                const object = res[objectId];
                const property = extractProperty(code);

                // Check for null/undefined
                if (object === null || object === undefined) {
                    throw new NodeEvaluationError(
                        `Cannot access property '${property}' of ${object}`,
                        {
                            details: { nodeId, code, object, property }
                        }
                    );
                }

                return object[property];
            }

            // Otherwise, evaluate the full expression
            return evaluateExpression(code, ctx, res);
        } catch (error) {
            throw new NodeEvaluationError(
                `Failed to evaluate member expression: ${code}`,
                {
                    cause: error,
                    details: { nodeId, code, error }
                }
            );
        }
    };
}

/**
 * Extract the property name from a member expression.
 */
function extractProperty(code: string): string {
    const match = code.match(/\.([a-zA-Z_$][a-zA-Z0-9_$]*)$/);
    return match ? match[1] : '';
}

/**
 * Create an evaluator for function calls.
 */
function createFunctionCallEvaluator(
    code: string,
    nodeId: number,
    nodes: ExprNodes
): (ctx: any, res: Record<number, any>) => any {
    return (ctx, res) => {
        try {
            // Find child nodes
            const childIds = Object.entries(nodes)
                .filter(([_, entry]) => (entry as ExprNode).parent === nodeId)
                .map(([id]) => Number(id));

            // If we have the child results, use them
            if (childIds.length > 0 && childIds.every(id => id in res)) {
                const func = res[childIds[0]];
                const args = childIds.slice(1).map(id => res[id]);

                // Check if the function exists
                if (typeof func !== 'function') {
                    throw new NodeEvaluationError(
                        `${func} is not a function`,
                        {
                            details: { nodeId, code, func }
                        }
                    );
                }

                return func(...args);
            }

            // Otherwise, evaluate the full expression
            return evaluateExpression(code, ctx, res);
        } catch (error) {
            throw new NodeEvaluationError(
                `Failed to call function: ${code}`,
                {
                    cause: error,
                    details: { nodeId, code, error }
                }
            );
        }
    };
}

/**
 * Create an evaluator for logical expressions (&&, ||).
 */
function createLogicalEvaluator(
    code: string,
    nodeId: number,
    nodes: ExprNodes
): (ctx: any, res: Record<number, any>) => any {
    return (ctx, res) => {
        try {
            // Find child nodes that are operands
            const childIds = Object.entries(nodes)
                .filter(([_, entry]) => (entry as ExprNode).parent === nodeId)
                .map(([id]) => Number(id));

            if (childIds.length === 2 && childIds.every(id => id in res)) {
                const [leftId, rightId] = childIds;
                const operator = code.includes('&&') ? '&&' : '||';

                // Debug output
                logger.debug(`Evaluating logical expression: ${code}`);
                logger.debug(`Left operand result: ${res[leftId]}`);
                logger.debug(`Right operand result: ${res[rightId]}`);

                if (operator === '&&') {
                    return Boolean(res[leftId]) && Boolean(res[rightId]);
                } else {
                    return Boolean(res[leftId]) || Boolean(res[rightId]);
                }
            }

            return evaluateExpression(code, ctx, res);
        } catch (error) {
            throw new NodeEvaluationError(
                `Failed to evaluate logical expression: ${code}`,
                {
                    cause: error,
                    details: { nodeId, code, error }
                }
            );
        }
    };
}

/**
 * Evaluate an expression with the provided context and results.
 * This is a fallback method when specialized evaluators aren't available.
 */
function evaluateExpression(code: string, ctx: any, res: Record<number, any>): any {
    try {
        // Create a function that can access context and results
        const evalFunc = new Function('ctx', 'res', `
            try {
                with (ctx) {
                    return ${code};
                }
            } catch (error) {
                throw new Error(\`Evaluation error: \${error.message}\`);
            }
        `);

        return evalFunc(ctx, res);
    } catch (error) {
        throw new NodeEvaluationError(
            `Failed to evaluate expression: ${code}`,
            {
                cause: error,
                details: { code, error, context: ctx }
            }
        );
    }
}
