/**
 * Expression node generator for Testy validation system.
 *
 * This module is responsible for generating optimized expression nodes
 * from source expressions, with parent references and evaluator functions.
 */

import * as t from '@babel/types';
import { parse } from '@babel/parser';
import traverse, { NodePath } from '@babel/traverse';
import { getLogger } from '@cmdr-dev/testy-shared';
import {
    TestyError,
    UserError,
    InternalError,
    ExpressionSyntaxError as CoreExpressionSyntaxError,
    NodeEvaluationError as CoreNodeEvaluationError,
    ErrorCodes,
    ExprNode,
    ExprNodes
} from '@cmdr-dev/testy-core';
import { generateEvaluatorFunctions } from './evaluator-factory.js';

// Module logger
const logger = getLogger('babel-plugin:expr-generator');

// Re-export core types and error types for external use
export { TestyError, UserError, InternalError, ExprNode, ExprNodes };
export const ExpressionSyntaxError = CoreExpressionSyntaxError;
export const NodeEvaluationError = CoreNodeEvaluationError;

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

        // Special handling for string literals
        if (source.startsWith('"') && source.endsWith('"') && source.length >= 2) {
            // Extract the string value without the quotes
            const value = source.slice(1, -1);
            logger.debug(`Handling string literal: ${value}`);
            return t.stringLiteral(value);
        }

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

                    // Create nodes for left and right operands with the binary expression as parent
                    const leftId = this.processNode(binaryNode.left, parentId);
                    const rightId = this.processNode(binaryNode.right, parentId);

                    // Log the relationship for debugging
                    logger.debug(`Binary/Logical expression: ${this.nodeToString(node)}`);
                    logger.debug(`  Left operand (${leftId}): ${this.nodeToString(binaryNode.left)}`);
                    logger.debug(`  Right operand (${rightId}): ${this.nodeToString(binaryNode.right)}`);
                    break;
                }

                case 'UnaryExpression': {
                    const unaryNode = node as t.UnaryExpression;
                    const argId = this.processNode(unaryNode.argument, parentId);
                    logger.debug(`Unary expression: ${this.nodeToString(node)}`);
                    logger.debug(`  Argument (${argId}): ${this.nodeToString(unaryNode.argument)}`);
                    break;
                }

                case 'MemberExpression': {
                    const memberNode = node as t.MemberExpression;
                    const objectId = this.processNode(memberNode.object, parentId);
                    logger.debug(`Member expression: ${this.nodeToString(node)}`);
                    logger.debug(`  Object (${objectId}): ${this.nodeToString(memberNode.object)}`);

                    if (memberNode.computed) {
                        const propId = this.processNode(memberNode.property, parentId);
                        logger.debug(`  Computed property (${propId}): ${this.nodeToString(memberNode.property)}`);
                    }
                    break;
                }

                case 'CallExpression': {
                    const callNode = node as t.CallExpression;
                    const calleeId = this.processNode(callNode.callee, parentId);
                    logger.debug(`Call expression: ${this.nodeToString(node)}`);
                    logger.debug(`  Callee (${calleeId}): ${this.nodeToString(callNode.callee)}`);

                    callNode.arguments.forEach((arg, index) => {
                        const argId = this.processNode(arg, parentId);
                        logger.debug(`  Argument ${index} (${argId}): ${this.nodeToString(arg)}`);
                    });
                    break;
                }

                case 'ConditionalExpression': {
                    const condNode = node as t.ConditionalExpression;
                    const testId = this.processNode(condNode.test, parentId);
                    const consequentId = this.processNode(condNode.consequent, parentId);
                    const alternateId = this.processNode(condNode.alternate, parentId);

                    logger.debug(`Conditional expression: ${this.nodeToString(node)}`);
                    logger.debug(`  Test (${testId}): ${this.nodeToString(condNode.test)}`);
                    logger.debug(`  Consequent (${consequentId}): ${this.nodeToString(condNode.consequent)}`);
                    logger.debug(`  Alternate (${alternateId}): ${this.nodeToString(condNode.alternate)}`);
                    break;
                }

                case 'ArrayExpression': {
                    const arrayNode = node as t.ArrayExpression;
                    logger.debug(`Array expression: ${this.nodeToString(node)}`);

                    arrayNode.elements.forEach((element, index) => {
                        if (element) {
                            const elementId = this.processNode(element, parentId);
                            logger.debug(`  Element ${index} (${elementId}): ${this.nodeToString(element)}`);
                        }
                    });
                    break;
                }

                case 'ObjectExpression': {
                    const objNode = node as t.ObjectExpression;
                    logger.debug(`Object expression: ${this.nodeToString(node)}`);

                    objNode.properties.forEach((prop, index) => {
                        if (t.isObjectProperty(prop)) {
                            if (!t.isIdentifier(prop.key) || prop.computed) {
                                const keyId = this.processNode(prop.key, parentId);
                                logger.debug(`  Key ${index} (${keyId}): ${this.nodeToString(prop.key)}`);
                            }
                            const valueId = this.processNode(prop.value, parentId);
                            logger.debug(`  Value ${index} (${valueId}): ${this.nodeToString(prop.value)}`);
                        } else if (t.isSpreadElement(prop)) {
                            const argId = this.processNode(prop.argument, parentId);
                            logger.debug(`  Spread ${index} (${argId}): ${this.nodeToString(prop.argument)}`);
                        }
                    });
                    break;
                }

                case 'SequenceExpression': {
                    const seqNode = node as t.SequenceExpression;
                    logger.debug(`Sequence expression: ${this.nodeToString(node)}`);

                    seqNode.expressions.forEach((expr, index) => {
                        const exprId = this.processNode(expr, parentId);
                        logger.debug(`  Expression ${index} (${exprId}): ${this.nodeToString(expr)}`);
                    });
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
