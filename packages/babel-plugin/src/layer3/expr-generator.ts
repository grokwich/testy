/**
 * Expression node generator for Testy validation system.
 *
 * This module is responsible for generating optimized expression nodes
 * from source expressions, with parent references and evaluator functions.
 *
 * Builds evaluator expressions with res[id] references directly.
 */

import { parseExpression as babelParseExpression } from '@babel/parser';
import * as t from '@babel/types';
import {
    ExpressionSyntaxError as CoreExpressionSyntaxError,
    NodeEvaluationError as CoreNodeEvaluationError,
    ErrorCodes,
    ExprNode,
    ExprNodes,
    InternalError,
    TestyError,
    UserError
} from '@cmdr-dev/testy-core';
import { getLogger } from '@cmdr-dev/testy-shared';

const logger = getLogger('babel-plugin:expr-generator');

// Re-export core types and error types for external use
export { ExprNode, ExprNodes, InternalError, TestyError, UserError };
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
 * Expression Node Generator that builds evaluator expressions directly.
 * Uses global ID sequencing across multiple calls to ensure unique node IDs.
 */
export class ExprNodeGenerator {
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
        logger.debug(`Generating expression nodes for: "${source}" (starting from ID ${this.nextId})`);
        try {
            // Store the original source for location calculations
            this.originalSource = source;

            // Parse the expression into AST
            logger.debug(`Parsing expression...`);
            const ast = parseExpression(source);
            logger.debug(`AST parsed successfully`);

            // Reset nodes state but preserve nextId for global ID sequencing
            this.nodes = {};
            // DO NOT reset this.nextId - this preserves global ID sequencing

            // Process the AST recursively
            this.rootId = this.processNode(ast, null, options.isContextArrow || false);
            logger.debug(`Nodes created, root ID: ${this.rootId}, next available ID: ${this.nextId}`);

            // Second pass: link method call object references
            logger.debug(`About to call linkMethodCallReferences`);
            this.linkMethodCallReferences();
            logger.debug(`Finished calling linkMethodCallReferences`);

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
        // Generate a unique ID for this node
        const nodeId = this.nextId++;

    // Create the expression node
    const exprNode: ExprNode = {
        code: this.nodeToString(node),
        parent: parentId,
        nodeType: node.type,
        meta: this.extractNodeMetadata(node),
        babelExpr: node as t.Expression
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
        } else if (t.isTemplateLiteral(node)) {
            // Process the ${...} expressions
            node.expressions.forEach(expr => {
                this.processNode(expr, parentId, isContextArrow);
            });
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

                case 'RegExpLiteral': {
                    const regexNode = node as t.RegExpLiteral;
                    return `/${regexNode.pattern}/${regexNode.flags}`;
                }

                case 'BigIntLiteral':
                    return `${(node as t.BigIntLiteral).value}n`;

                case 'TemplateLiteral': {
                    const templateNode = node as t.TemplateLiteral;
                    let text = '`';
                    templateNode.quasis.forEach((quasi, i) => {
                        text += quasi.value.raw;
                        if (i < templateNode.expressions.length) {
                            text += '${' + this.nodeToString(templateNode.expressions[i]) + '}';
                        }
                    });
                    return text + '`';
                }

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

                case 'UnaryExpression': {
                    const unaryNode = node as t.UnaryExpression;
                    return `${unaryNode.operator}${this.nodeToString(unaryNode.argument)}`;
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
                const callNode = node as t.CallExpression;

                // Check if this is a method call (callee is a member expression)
                if (t.isMemberExpression(callNode.callee)) {
                    meta.isMethodCall = true;

                    // Extract method name for non-computed member expressions
                    if (!callNode.callee.computed && t.isIdentifier(callNode.callee.property)) {
                        meta.methodName = callNode.callee.property.name;
                    }
                }

                // We'll store argument IDs later
                meta.arguments = [];
                break;
            }

            case 'ConditionalExpression': {
                // We'll store test, consequent, and alternate IDs later
                break;
            }

            case 'RegExpLiteral': {
                const regexNode = node as t.RegExpLiteral;
                meta.pattern = regexNode.pattern;
                meta.flags = regexNode.flags;
                break;
            }

            case 'BigIntLiteral':
                meta.value = (node as t.BigIntLiteral).value;
                break;

            case 'TemplateLiteral':
                meta.quasis = (node as t.TemplateLiteral).quasis.map(q => ({ raw: q.value.raw, cooked: q.value.cooked }));
                break;
        }

        return meta;
    }

    /**
     * Second pass: link method call object references.
     * For method calls, find the object node ID and store it in the metadata.
     */
    private linkMethodCallReferences(): void {
        logger.debug(`Starting linkMethodCallReferences with ${Object.keys(this.nodes).length} nodes`);

        for (const [nodeId, node] of Object.entries(this.nodes)) {
            logger.debug(`Checking node ${nodeId}: type=${node.nodeType}, isMethodCall=${node.meta.isMethodCall}, code=${node.code}`);

            if (node.nodeType === 'CallExpression' && node.meta.isMethodCall) {
                logger.debug(`Processing method call node ${nodeId}: ${node.code}`);
                // Find the object node for this method call
                const objectNodeId = this.findObjectNodeForMethodCall(parseInt(nodeId, 10));
                if (objectNodeId !== null) {
                    node.meta.objectNodeId = objectNodeId;
                    logger.debug(`Linked method call node ${nodeId} to object node ${objectNodeId}`);
                } else {
                    logger.debug(`Could not find object node for method call ${nodeId}: ${node.code}`);
                }
            }
        }

        logger.debug(`Finished linkMethodCallReferences`);
    }

    /**
     * Find the object node ID for a method call.
     * For method calls like obj.method(args), we need to find the object node.
     *
     * @param callNodeId The ID of the call expression node
     * @returns The object node ID or null if not found
     */
    private findObjectNodeForMethodCall(callNodeId: number): number | null {
        const callNode = this.nodes[callNodeId];
        if (!callNode || !callNode.meta.isMethodCall) {
            return null;
        }

        // For method calls, we need to find the object that owns the method
        // The structure is: CallExpression -> MemberExpression -> Object
        // We need to find all children of the call node and identify the object

        // Find all child nodes of the call expression
        const childNodes: { id: number; node: ExprNode }[] = [];
        for (const [nodeId, node] of Object.entries(this.nodes)) {
            if (node.parent === callNodeId) {
                childNodes.push({ id: parseInt(nodeId, 10), node });
            }
        }

        // Sort by ID to get them in processing order
        childNodes.sort((a, b) => a.id - b.id);

        // The first child should be the callee (MemberExpression)
        // The remaining children are arguments
        if (childNodes.length >= 1) {
            const calleeNodeInfo = childNodes[0];

            // Now find the object node - it should be a child of the callee
            const objectCandidates: { id: number; node: ExprNode }[] = [];
            for (const [nodeId, node] of Object.entries(this.nodes)) {
                if (node.parent === calleeNodeInfo.id) {
                    objectCandidates.push({ id: parseInt(nodeId, 10), node });
                }
            }

            // Sort by ID and take the first one (the object comes before the property)
            objectCandidates.sort((a, b) => a.id - b.id);

            if (objectCandidates.length > 0) {
                logger.debug(`Found object node ${objectCandidates[0].id} for method call ${callNodeId}`);
                return objectCandidates[0].id;
            }
        }

        logger.debug(`Could not find object node for method call ${callNodeId}`);
        return null;
    }

    /**
     * Find a child node of a specific type.
     *
     * @param parentId The parent node ID
     * @param nodeType The node type to find
     * @returns The found node with its ID, or null if not found
     */
    private findChildNodeByType(parentId: number, nodeType: string): { id: number; node: ExprNode } | null {
        for (const [nodeId, node] of Object.entries(this.nodes)) {
            if (node.parent === parentId && node.nodeType === nodeType) {
                return { id: parseInt(nodeId, 10), node };
            }
        }
        return null;
    }

    /**
     * Find the first child node of a parent.
     *
     * @param parentId The parent node ID
     * @returns The found node with its ID, or null if not found
     */
    private findChildNodeByParent(parentId: number): { id: number; node: ExprNode } | null {
        // Find all children and return the first one (typically the object in a member expression)
        const children: { id: number; node: ExprNode }[] = [];

        for (const [nodeId, node] of Object.entries(this.nodes)) {
            if (node.parent === parentId) {
                children.push({ id: parseInt(nodeId, 10), node });
            }
        }

        // Sort by ID to get the first child (object comes before property in processing order)
        children.sort((a, b) => a.id - b.id);

        return children.length > 0 ? children[0] : null;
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
