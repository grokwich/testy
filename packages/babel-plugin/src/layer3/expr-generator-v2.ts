/**
 * Expression node generator V2 for Testy validation system.
 *
 * This module is responsible for generating optimized expression nodes
 * from source expressions, with parent references and evaluator functions.
 *
 * V2 builds evaluator expressions with res[id] references directly.
 */

import * as t from '@babel/types';
import { parse, parseExpression as babelParseExpression } from '@babel/parser';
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

// Module logger
const logger = getLogger('babel-plugin:expr-generator-v2');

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
 * V2 Expression Node Generator that builds evaluator expressions directly.
 */
export class ExprNodeGeneratorV2 {
    private nodes: Record<number, ExprNode> = {};
    private nextId = 1;
    private rootId = 0;
    private originalSource: string = '';

    /**
     * Generate expression nodes from a source expression.
     *
     * @param source Source expression string
     * @param options Options including isContextArrow flag
     * @returns Object with nodes, node IDs, and root node ID
     */
    generateNodes(source: string, options: { isContextArrow?: boolean } = {}): {
        nodes: Record<number, ExprNode>;
        rootId: number;
    } {
        logger.debug(`Generating expression nodes for: "${source}"`);
        try {
            // Store the original source for location calculations
            this.originalSource = source;

            // Parse the expression into AST
            logger.debug(`Parsing expression...`);
            const ast = parseExpression(source);
            logger.debug(`AST parsed successfully`);

            // Reset state
            this.nodes = {};
            this.nextId = 1;

            // Process the AST recursively
            this.rootId = this.processNode(ast, null, options.isContextArrow || false);
            logger.debug(`Nodes created, root ID: ${this.rootId}`);

            // Build evaluators bottom-up
            this.buildEvaluators();
            logger.debug(`Evaluator expressions built`);

            return {
                nodes: this.nodes,
                rootId: this.rootId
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
     * Process a node recursively.
     *
     * @param node The Babel AST node
     * @param parentId The parent node ID or null for root
     * @param isContextArrow Whether this is a context arrow function
     * @returns The node ID
     */
    private processNode(node: t.Node, parentId: number | null, isContextArrow: boolean): number {
        // Skip 'ctx' identifier in context arrow mode
        if (isContextArrow && t.isIdentifier(node) && node.name === 'ctx') {
            return -1; // Skip this node
        }

        // Generate a unique ID for this node
        const nodeId = this.nextId++;

        // Create the expression node
        const exprNode: ExprNode = {
            code: this.nodeToString(node),
            parent: parentId,
            nodeType: node.type,
            meta: this.extractNodeMetadata(node),
            babelExpr: node as t.Expression,
            eval: () => null // Placeholder, will be replaced
        };

        // Store absolute location from Babel AST
        if (node.loc) {
            exprNode.absLoc = {
                start: { line: node.loc.start.line, column: node.loc.start.column },
                end: { line: node.loc.end.line, column: node.loc.end.column }
            };
        }

        // Add location information for child nodes (not for root/parent nodes)
        if (parentId !== null && node.loc) {
            // Convert Babel's line/column location to offset-based location
            const startOffset = this.getOffsetFromLoc(node.loc.start);
            const endOffset = this.getOffsetFromLoc(node.loc.end);

            if (startOffset !== -1 && endOffset !== -1) {
                const length = endOffset - startOffset;
                exprNode.loc = [startOffset, length];
            }
        }

        // Store the node
        this.nodes[nodeId] = exprNode;

        // Process child nodes based on node type
        this.processChildren(node, nodeId, isContextArrow);

        return nodeId;
    }

    /**
     * Process child nodes based on node type.
     *
     * @param node The Babel AST node
     * @param parentId The parent node ID
     * @param isContextArrow Whether this is a context arrow function
     */
    private processChildren(node: t.Node, parentId: number, isContextArrow: boolean): void {
        if (t.isBinaryExpression(node) || t.isLogicalExpression(node)) {
            // Process left and right operands
            this.processNode(node.left, parentId, isContextArrow);
            this.processNode(node.right, parentId, isContextArrow);
        } else if (t.isUnaryExpression(node)) {
            // Process argument
            this.processNode(node.argument, parentId, isContextArrow);
        } else if (t.isMemberExpression(node)) {
            // Process object and property
            this.processNode(node.object, parentId, isContextArrow);
            if (node.computed) {
                this.processNode(node.property, parentId, isContextArrow);
            }
        } else if (t.isCallExpression(node)) {
            // Process callee and arguments
            this.processNode(node.callee, parentId, isContextArrow);
            node.arguments.forEach(arg => {
                this.processNode(arg, parentId, isContextArrow);
            });
        } else if (t.isConditionalExpression(node)) {
            // Process test, consequent, and alternate
            this.processNode(node.test, parentId, isContextArrow);
            this.processNode(node.consequent, parentId, isContextArrow);
            this.processNode(node.alternate, parentId, isContextArrow);
        } else if (t.isArrayExpression(node)) {
            // Process elements
            node.elements.forEach(element => {
                if (element) {
                    this.processNode(element, parentId, isContextArrow);
                }
            });
        } else if (t.isObjectExpression(node)) {
            // Process properties
            node.properties.forEach(prop => {
                if (t.isObjectProperty(prop)) {
                    if (prop.computed) {
                        this.processNode(prop.key, parentId, isContextArrow);
                    }
                    this.processNode(prop.value, parentId, isContextArrow);
                } else if (t.isSpreadElement(prop)) {
                    this.processNode(prop.argument, parentId, isContextArrow);
                }
            });
        }
    }

    /**
     * Build evaluator expressions for all nodes in bottom-up order.
     */
    private buildEvaluators(): void {
        // Process nodes in reverse ID order (bottom-up)
        const nodeIds = Object.keys(this.nodes)
            .map(Number)
            .sort((a, b) => b - a);

        for (const nodeId of nodeIds) {
            const node = this.nodes[nodeId];

            // Find child nodes
            const childIds = Object.entries(this.nodes)
                .filter(([_, n]) => n.parent === nodeId)
                .map(([id]) => Number(id));

            // Set the eval function
            node.eval = this.createEvalFunction(node, childIds);
        }
    }

    /**
     * Create an eval function for a node.
     *
     * @param node Node to create eval function for
     * @param childIds Child node IDs
     * @returns Eval function
     */
    private createEvalFunction(node: ExprNode, childIds: number[]): (ctx: any, res: Record<number, any>) => any {
        // This is a placeholder - in a real implementation, we would
        // compile a function based on the node type and structure
        return (ctx, res) => {
            // Just a placeholder that returns null
            return null;
        };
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

                // For unsupported types, return a placeholder
                default:
                    return `[${node.type}]`;
            }
        } catch (error: unknown) {
            const errorMsg = error instanceof Error ? error.message : String(error);
            logger.error(`Failed to generate string for node: ${errorMsg}`);
            return `[Error: ${errorMsg}]`;
        }
    }

    /**
     * Extract node-specific metadata based on node type.
     *
     * @param node Babel-AST node
     * @returns Node metadata object
     */
    private extractNodeMetadata(node: t.Node): ExprNode['meta'] {
        const meta: ExprNode['meta'] = {};

        switch (node.type) {
            case 'BinaryExpression':
            case 'LogicalExpression': {
                const binaryNode = node as t.BinaryExpression | t.LogicalExpression;
                meta.operator = binaryNode.operator;
                break;
            }

            case 'UnaryExpression': {
                const unaryNode = node as t.UnaryExpression;
                meta.operator = unaryNode.operator;
                break;
            }

            case 'MemberExpression': {
                const memberNode = node as t.MemberExpression;
                meta.computed = memberNode.computed;

                // For non-computed member expressions, we can extract the property name
                if (!memberNode.computed && t.isIdentifier(memberNode.property)) {
                    meta.property = memberNode.property.name;
                }
                break;
            }

            case 'CallExpression': {
                // We'll store argument IDs later
                meta.arguments = [];
                break;
            }

            case 'ConditionalExpression': {
                // We'll store test, consequent, and alternate IDs later
                break;
            }
        }

        return meta;
    }

    /**
     * Convert Babel's line/column position to a character offset in the original source.
     *
     * @param loc Babel location object with line and column
     * @returns Character offset or -1 if conversion failed
     */
    private getOffsetFromLoc(loc: { line: number; column: number }): number {
        try {
            // For simplicity in this implementation, we'll use a basic approach
            // that works for single-line expressions

            // Since we're dealing with expressions that are typically single line,
            // we can use a simplified approach
            if (loc.line === 1) {
                return loc.column;
            }

            // For multi-line expressions, we would need to count characters
            // in each line up to the specified line and column
            // This is a simplified implementation
            const lines = this.originalSource.split('\n');
            let offset = 0;

            // Add lengths of all previous lines (plus 1 for each newline character)
            for (let i = 0; i < loc.line - 1; i++) {
                if (i < lines.length) {
                    offset += lines[i].length + 1; // +1 for the newline
                }
            }

            // Add the column offset in the current line
            if (loc.line - 1 < lines.length) {
                offset += Math.min(loc.column, lines[loc.line - 1].length);
            }

            return offset;
        } catch (error) {
            logger.error(`Failed to convert location to offset: ${error}`);
            return -1;
        }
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

        // Parse directly as an expression using Babel's parseExpression
        const expr = babelParseExpression(source, {
            sourceType: 'module',
            plugins: ['typescript', 'jsx']
        });

        logger.debug(`Babel parsed successfully`);
        logger.debug(`Expression extracted, type: ${expr.type}`);

        return expr;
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
