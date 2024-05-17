/**
 * Expression node generator for Testy validation system.
 *
 * This module is responsible for generating optimized expression nodes
 * from source expressions, with parent references and evaluator functions.
 */

import * as t from '@babel/types';
import { parse } from '@babel/parser';
import traverse, { NodePath } from '@babel/traverse';

// Define types locally to avoid module resolution issues
export interface ExprNode {
    code: string;
    parent: number | null;
    eval: (ctx: any, res: Record<number, any>) => any;
}

export type ExprNodes = Record<number, ExprNode>;

import {
    TestyError,
    UserError,
    InternalError,
    ExpressionSyntaxError as CoreExpressionSyntaxError,
    NodeEvaluationError as CoreNodeEvaluationError,
    ErrorCodes
} from '@cmdr-dev/testy-core';
import { getLogger, LogLevel } from '@cmdr-dev/testy-shared';

// Re-export core error types for external use
export { TestyError, UserError, InternalError };
export const ExpressionSyntaxError = CoreExpressionSyntaxError;
export const NodeEvaluationError = CoreNodeEvaluationError;

// Module logger
const logger = getLogger('babel-plugin:expr-generator');

/**
 * Error for expression node generation failures.
 * This is a module-specific internal error type.
 */
export class NodeGenerationError extends InternalError {
    constructor(message: string, options: { cause?: unknown, details?: Record<string, any> } = {}) {
        super(message, ErrorCodes.TRANSFORMATION_INTERNAL_ERROR, options);
        this.name = 'NodeGenerationError';
    }
}

/**
 * Generate expression nodes from a source expression.
 *
 * @param source Source expression string
 * @returns Object with nodes, node IDs, and root node ID
 */
export function buildExpressionNodes(source: string): {
    nodes: ExprNodes;
    rootId: number;
} {
    logger.debug(`Generating expression nodes for: "${source}"`);
    try {
        // Parse the expression into AST
        logger.debug(`Parsing expression...`);
        const ast = parseExpression(source);
        logger.debug(`AST parsed successfully`);

        // Generate expression nodes
        logger.debug(`Creating node generator...`);
        const nodeGenerator = new ExprNodeGenerator();
        const { nodes, rootId } = nodeGenerator.generateNodes(ast);
        logger.debug(`Expression nodes generated, root ID: ${rootId}`);
        logger.debug(`Node count: ${Object.keys(nodes).length}`);

        // Generate evaluator functions
        logger.debug(`Generating evaluator functions...`);
        generateEvaluatorFunctions(nodes);
        logger.debug(`Evaluator functions attached to nodes`);

        return {
            nodes,
            rootId
        };
    } catch (err: unknown) {
        // Handle errors based on their type
        if (err instanceof TestyError) {
            throw err;
        }

        // Wrap other errors
        const error = err instanceof Error ? err : new Error(String(err));
        throw new NodeGenerationError(
            `Failed to generate expression nodes: ${error.message}`,
            {
                cause: error,
                details: {
                    source,
                    originalError: error
                }
            }
        );
    }
}

/**
 * Parse a source javascript expression into an Babel-AST.
 *
 * @param source Source expression string
 * @returns Babel-AST node
 */
function parseExpression(source: string): t.Expression {
    try {
        logger.debug(`Parse expression: "${source}"`);

        // Parse directly as an expression
        const ast = parse(source, {
            sourceType: 'script',
            plugins: ['typescript', 'jsx']
        }) as t.File;

        logger.debug(`Babel parsed successfully`);

        // Simple expression parsing
        if (ast.program.body.length === 1 &&
            t.isExpressionStatement(ast.program.body[0])) {
            const expr = ast.program.body[0].expression;
            logger.debug(`Expression extracted, type: ${expr.type}`);
            return expr;
        }

        logger.debug(`ERROR: Could not extract expression`);
        throw new ExpressionSyntaxError(
            'Failed to parse expression',
            { details: { source } }
        );
    } catch (err: unknown) {
        // Check if it's already a TestyError
        if (err instanceof TestyError) {
            throw err;
        }

        // Otherwise, wrap as ExpressionSyntaxError
        const error = err instanceof Error ? err : new Error(String(err));
        throw new ExpressionSyntaxError(
            `Expression parsing error: ${error.message}`,
            {
                cause: error,
                details: {
                    source,
                    originalError: error
                }
            }
        );
    }
}

/**
 * Generate evaluator functions for expression nodes.
 *
 * @param nodes Expression nodes
 */
function generateEvaluatorFunctions(nodes: ExprNodes): void {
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
 * Class to generate expression nodes from a Babel-AST.
 */
class ExprNodeGenerator {
    private nodes: ExprNodes = {};
    private nextId = 1;
    private rootId = 0;

    /**
     * Generate expression nodes from an Babel-AST.
     *
     * @param ast Babel-AST node
     * @returns Object with nodes and root node ID
     */
    generateNodes(ast: t.Expression): { nodes: ExprNodes; rootId: number } {
        // Reset state
        this.nodes = {};
        this.nextId = 1;
        this.rootId = 0;

        // Process the AST
        this.processNode(ast, null);

        return {
            nodes: this.nodes,
            rootId: this.rootId
        };
    }

    /**
     * Process an Babel-AST node.
     *
     * @param node Babel-AST node
     * @param parentId Parent node ID or null for root
     * @returns Node ID
     */
    private processNode(node: t.Node, parentId: number | null): number {
        try {
            // Generate a unique ID for this node
            const nodeId = this.nextId++;

            // If this is the root node, save its ID
            if (parentId === null) {
                this.rootId = nodeId;
            }

            // Generate code for this node
            const code = this.nodeToString(node);

            // Create the expression node
            this.nodes[nodeId] = {
                code,
                parent: parentId,
                eval: () => null // Placeholder, will be replaced later
            };

            // Process child nodes based on node type
            this.processChildren(node, nodeId);

            return nodeId;
        } catch (err: unknown) {
            // Handle errors based on their type
            if (err instanceof TestyError) {
                throw err;
            }

            // Wrap other errors
            const error = err instanceof Error ? err : new Error(String(err));
            throw new NodeGenerationError(
                `Failed to process node: ${error.message}`,
                {
                    cause: error,
                    details: {
                        nodeType: node.type,
                        parentId,
                        originalError: error
                    }
                }
            );
        }
    }

    /**
     * Convert a Babel-AST node to its string representation.
     *
     * @param node Babel-AST node
     * @returns String representation
     */
    private nodeToString(node: t.Node): string {
        try {
            // Simplistic implementation - for complex cases, we would use a proper code generator
            switch (node.type) {
                case 'Identifier':
                    return (node as t.Identifier).name;

                case 'StringLiteral':
                    return `"${(node as t.StringLiteral).value}"`;

                case 'NumericLiteral':
                    return String((node as t.NumericLiteral).value);

                case 'BooleanLiteral':
                    return String((node as t.BooleanLiteral).value);

                case 'NullLiteral':
                    return 'null';

                case 'BinaryExpression': {
                    const binaryNode = node as t.BinaryExpression;
                    return `${this.nodeToString(binaryNode.left)} ${binaryNode.operator} ${this.nodeToString(binaryNode.right)}`;
                }

                case 'LogicalExpression': {
                    const logicalNode = node as t.LogicalExpression;
                    return `${this.nodeToString(logicalNode.left)} ${logicalNode.operator} ${this.nodeToString(logicalNode.right)}`;
                }

                case 'MemberExpression': {
                    const memberNode = node as t.MemberExpression;
                    if (memberNode.computed) {
                        return `${this.nodeToString(memberNode.object)}[${this.nodeToString(memberNode.property)}]`;
                    }
                    return `${this.nodeToString(memberNode.object)}.${this.nodeToString(memberNode.property)}`;
                }

                case 'CallExpression': {
                    const callNode = node as t.CallExpression;
                    const args = callNode.arguments.map(arg => this.nodeToString(arg)).join(', ');
                    return `${this.nodeToString(callNode.callee)}(${args})`;
                }

                case 'ConditionalExpression': {
                    const condNode = node as t.ConditionalExpression;
                    return `${this.nodeToString(condNode.test)} ? ${this.nodeToString(condNode.consequent)} : ${this.nodeToString(condNode.alternate)}`;
                }

                // For unsupported types, throw an error
                default:
                    throw new ExpressionSyntaxError(
                        `Unsupported node type: ${node.type}`,
                        {
                            details: { nodeType: node.type }
                        }
                    );
            }
        } catch (err: unknown) {
            // Handle errors based on their type
            if (err instanceof TestyError) {
                throw err;
            }

            // Wrap other errors
            const error = err instanceof Error ? err : new Error(String(err));
            throw new NodeGenerationError(
                `Failed to generate string for node: ${error.message}`,
                {
                    cause: error,
                    details: {
                        nodeType: node.type,
                        originalError: error
                    }
                }
            );
        }
    }

    /**
     * Process child nodes of an Babel-AST node.
     *
     * @param node Babel-AST node
     * @param parentId Parent node ID
     */
    private processChildren(node: t.Node, parentId: number): void {
        try {
            // Process different node types
            switch (node.type) {
                case 'BinaryExpression':
                case 'LogicalExpression': {
                    const binaryNode = node as t.BinaryExpression | t.LogicalExpression;
                    this.processNode(binaryNode.left, parentId);
                    this.processNode(binaryNode.right, parentId);
                    break;
                }

                case 'UnaryExpression': {
                    const unaryNode = node as t.UnaryExpression;
                    this.processNode(unaryNode.argument, parentId);
                    break;
                }

                case 'MemberExpression': {
                    const memberNode = node as t.MemberExpression;
                    this.processNode(memberNode.object, parentId);
                    if (memberNode.computed) {
                        this.processNode(memberNode.property, parentId);
                    }
                    break;
                }

                case 'CallExpression': {
                    const callNode = node as t.CallExpression;
                    this.processNode(callNode.callee, parentId);
                    callNode.arguments.forEach(arg => this.processNode(arg, parentId));
                    break;
                }

                case 'ConditionalExpression': {
                    const condNode = node as t.ConditionalExpression;
                    this.processNode(condNode.test, parentId);
                    this.processNode(condNode.consequent, parentId);
                    this.processNode(condNode.alternate, parentId);
                    break;
                }

                case 'ArrayExpression': {
                    const arrayNode = node as t.ArrayExpression;
                    arrayNode.elements.forEach(element => {
                        if (element) {
                            this.processNode(element, parentId);
                        }
                    });
                    break;
                }

                case 'ObjectExpression': {
                    const objNode = node as t.ObjectExpression;
                    objNode.properties.forEach(prop => {
                        if (t.isObjectProperty(prop)) {
                            if (!t.isIdentifier(prop.key) || prop.computed) {
                                this.processNode(prop.key, parentId);
                            }
                            this.processNode(prop.value, parentId);
                        } else if (t.isSpreadElement(prop)) {
                            this.processNode(prop.argument, parentId);
                        }
                    });
                    break;
                }

                case 'SequenceExpression': {
                    const seqNode = node as t.SequenceExpression;
                    seqNode.expressions.forEach(expr => this.processNode(expr, parentId));
                    break;
                }

                // Add more cases as needed for other node types
            }
        } catch (err: unknown) {
            // Handle errors based on their type
            if (err instanceof TestyError) {
                throw err;
            }

            // Wrap other errors
            const error = err instanceof Error ? err : new Error(String(err));
            throw new NodeGenerationError(
                `Failed to process child nodes: ${error.message}`,
                {
                    cause: error,
                    details: {
                        nodeType: node.type,
                        parentId,
                        originalError: error
                    }
                }
            );
        }
    }
}

/**
 * Generate a full expression evaluator.
 *
 * @param nodes Expression nodes
 * @param rootId Root node ID
 * @returns Evaluator function
 */
export function generateExpressionEvaluator(
    nodes: ExprNodes,
    rootId: number
): (ctx: any) => any {
    return (ctx: any) => {
        try {
            // Results cache
            const results: Record<number, any> = {};

            // Evaluate from root
            const evaluateNode = (nodeId: number): any => {
                try {
                    // Return cached result if available
                    if (nodeId in results) {
                        return results[nodeId];
                    }

                    const node = nodes[nodeId];
                    if (!node) {
                        throw new NodeEvaluationError(
                            `Missing node: ${nodeId}`,
                            {
                                details: { nodeId, availableNodes: Object.keys(nodes) }
                            }
                        );
                    }

                    // First evaluate child nodes (any node that has this node as parent)
                    const children = Object.entries(nodes)
                        .filter(([_, entry]) => (entry as ExprNode).parent === nodeId)
                        .map(([id]) => Number(id));

                    for (const childId of children) {
                        results[childId] = evaluateNode(childId);
                    }

                    // Evaluate this node
                    results[nodeId] = node.eval(ctx, results);
                    return results[nodeId];
                } catch (err: unknown) {
                    // Handle errors based on their type
                    if (err instanceof TestyError) {
                        throw err;
                    }

                    // Wrap other errors
                    const error = err instanceof Error ? err : new Error(String(err));
                    throw new NodeEvaluationError(
                        `Failed to evaluate node ${nodeId}: ${error.message}`,
                        {
                            cause: error,
                            details: {
                                nodeId,
                                code: nodes[nodeId]?.code,
                                results,
                                originalError: error
                            }
                        }
                    );
                }
            };

            // Start evaluation from root
            return evaluateNode(rootId);
        } catch (err: unknown) {
            // Handle errors based on their type
            if (err instanceof TestyError) {
                throw err;
            }

            // Wrap other errors
            const error = err instanceof Error ? err : new Error(String(err));
            throw new NodeEvaluationError(
                `Failed to evaluate expression: ${error.message}`,
                {
                    cause: error,
                    details: {
                        rootId,
                        context: ctx,
                        originalError: error
                    }
                }
            );
        }
    };
}
