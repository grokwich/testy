/**
 * Expression node generator for Testy verification system.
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

/**
 * Generate expression nodes from a source expression.
 *
 * @param source Source expression string
 * @returns Object with nodes, node IDs, and root node ID
 */
export function generateExpressionNodes(source: string): {
    nodes: ExprNodes;
    rootId: number;
} {
    try {
        // Parse the expression into AST
        const ast = parseExpression(source);

        // Generate expression nodes
        const nodeGenerator = new ExprNodeGenerator();
        const { nodes, rootId } = nodeGenerator.generateNodes(ast);

        // Generate evaluator functions
        generateEvaluatorFunctions(nodes);

        return {
            nodes,
            rootId
        };
    } catch (err: unknown) {
        const error = err instanceof Error ? err : new Error(String(err));
        throw new Error(`Failed to generate expression nodes: ${error.message}`);
    }
}

/**
 * Parse a source expression into an AST.
 *
 * @param source Source expression string
 * @returns AST node
 */
function parseExpression(source: string): t.Expression {
    try {
        // Parse as an expression
        const wrappedCode = `(${source})`;
        const ast = parse(wrappedCode, {
            sourceType: 'module',
            plugins: ['typescript']
        });

        // Extract the expression from the wrapper
        if (
            ast.program.body.length === 1 &&
            t.isExpressionStatement(ast.program.body[0]) &&
            t.isParenthesizedExpression(ast.program.body[0].expression)
        ) {
            return ast.program.body[0].expression.expression;
        }

        throw new Error('Failed to parse expression');
    } catch (err: unknown) {
        const error = err instanceof Error ? err : new Error(String(err));
        throw new Error(`Expression parsing error: ${error.message}`);
    }
}

/**
 * Generate evaluator functions for expression nodes.
 *
 * @param nodes Expression nodes
 */
function generateEvaluatorFunctions(nodes: ExprNodes): void {
    Object.entries(nodes).forEach(([id, node]) => {
        (node as ExprNode).eval = createEvaluatorFunction((node as ExprNode).code, parseInt(id, 10), nodes);
    });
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
    // For the root node with no parent, we can directly evaluate the expression
    if (nodes[nodeId].parent === null) {
        return new Function('ctx', 'res', `return ${code}`) as any;
    }

    // For child nodes, we need to reference parent results
    const parentId = nodes[nodeId].parent;
    return new Function('ctx', 'res', `return ${code}`) as any;
}

/**
 * Class to generate expression nodes from an AST.
 */
class ExprNodeGenerator {
    private nodes: ExprNodes = {};
    private nextId = 1;
    private rootId = 0;

    /**
     * Generate expression nodes from an AST.
     *
     * @param ast AST node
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
     * Process an AST node.
     *
     * @param node AST node
     * @param parentId Parent node ID or null for root
     * @returns Node ID
     */
    private processNode(node: t.Node, parentId: number | null): number {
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
    }

    /**
     * Convert a node to its string representation.
     *
     * @param node AST node
     * @returns String representation
     */
    private nodeToString(node: t.Node): string {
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

            // For other types, we would return a placeholder or implement proper handling
            default:
                return node.type;
        }
    }

    /**
     * Process child nodes of an AST node.
     *
     * @param node AST node
     * @param parentId Parent node ID
     */
    private processChildren(node: t.Node, parentId: number): void {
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
        // Results cache
        const results: Record<number, any> = {};

        // Evaluate from root
        const evaluateNode = (nodeId: number): any => {
            // Return cached result if available
            if (nodeId in results) {
                return results[nodeId];
            }

            const node = nodes[nodeId];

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
        };

        // Start evaluation from root
        return evaluateNode(rootId);
    };
}
