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
            return createBinaryEvaluator(code, nodeId, nodes);
        }

        // For logical expressions (&&, ||)
        if (code.includes('&&') || code.includes('||')) {
            return createLogicalEvaluator(code, nodeId, nodes);
        }

        // For member expressions
        if (isMemberExpression(code)) {
            return createMemberEvaluator(code, nodeId, nodes);
        }

        // For function calls
        if (isFunctionCall(code)) {
            return createFunctionCallEvaluator(code, nodeId, nodes);
        }

        // For the root node with no parent
        if (nodes[nodeId].parent === null) {
            const childNodes = Object.entries(nodes)
                .filter(([_, entry]) => (entry as ExprNode).parent === nodeId)
                .map(([id]) => Number(id));

            if (childNodes.length > 0) {
                return (ctx, res) => {
                    try {
                        // Use child results if available
                        return evaluateExpression(code, ctx, res);
                    } catch (error) {
                        throw new NodeEvaluationError(
                            `Failed to evaluate root node: ${code}`,
                            {
                                cause: error,
                                details: { nodeId, code, error, results: res }
                            }
                        );
                    }
                };
            }
        }

        // Generic fallback evaluator
        return (ctx, res) => {
            try {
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
