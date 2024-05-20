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

        // Store the original source code for location calculations
        this.originalSource = this.nodeToString(ast);

        // Process the AST
        this.processNode(ast, null);

        return {
            nodes: this.nodes,
            rootId: this.rootId
        };
    }

    /**
     * Original source code of the expression being processed.
     * Used for location calculations.
     */
    private originalSource: string = '';

    /**
     * Process an Babel-AST node.
     *
     * @param node Babel-AST node
     * @param parentId Parent node ID or null for root
     * @returns Node ID
     */
    private processNode(
        node: t.Node,
        parentId: number | null
    ): number {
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
            const exprNode: ExprNode = {
                code,
                parent: parentId,
                eval: () => null, // Placeholder, will be replaced later
                nodeType: node.type, // Store the Babel AST node type
                meta: this.extractNodeMetadata(node) // Extract node-specific metadata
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

                    logger.debug(`Node location: [${startOffset}, ${length}] for "${code}"`);
                }
            }

            this.nodes[nodeId] = exprNode;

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
                // We'll store argument IDs later in processChildren
                meta.arguments = [];
                break;
            }

            case 'ConditionalExpression': {
                // We'll store test, consequent, and alternate IDs later in processChildren
                break;
            }

            case 'ArrayExpression': {
                // We'll store element IDs later in processChildren
                break;
            }

            case 'ObjectExpression': {
                // We'll store property IDs later in processChildren
                break;
            }

            case 'Identifier': {
                // No additional metadata needed for identifiers
                break;
            }

            case 'StringLiteral':
            case 'NumericLiteral':
            case 'BooleanLiteral':
            case 'NullLiteral': {
                // No additional metadata needed for literals
                break;
            }
        }

        return meta;
    }

    /**
     * Process child nodes of an Babel-AST node.
     *
     * @param node Babel-AST node
     * @param parentId Parent node ID
     */
    private processChildren(node: t.Node, parentId: number): void {
        try {
            logger.debug(`Processing children of node type: ${node.type}`);

            // Process different node types directly without using traverse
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

                    // Store argument IDs in metadata
                    const argumentIds: number[] = [];
                    callNode.arguments.forEach((arg, index) => {
                        const argId = this.processNode(arg, parentId);
                        argumentIds.push(argId);
                        logger.debug(`  Argument ${index} (${argId}): ${this.nodeToString(arg)}`);
                    });

                    // Update the node's metadata with argument IDs
                    if (this.nodes[parentId] && this.nodes[parentId].meta) {
                        this.nodes[parentId].meta.arguments = argumentIds;
                    }
                    break;
                }

                case 'ConditionalExpression': {
                    const condNode = node as t.ConditionalExpression;
                    const testId = this.processNode(condNode.test, parentId);
                    const consequentId = this.processNode(condNode.consequent, parentId);
                    const alternateId = this.processNode(condNode.alternate, parentId);

                    // Update the node's metadata with test, consequent, and alternate IDs
                    if (this.nodes[parentId] && this.nodes[parentId].meta) {
                        this.nodes[parentId].meta.test = testId;
                        this.nodes[parentId].meta.consequent = consequentId;
                        this.nodes[parentId].meta.alternate = alternateId;
                    }

                    logger.debug(`Conditional expression: ${this.nodeToString(node)}`);
                    logger.debug(`  Test (${testId}): ${this.nodeToString(condNode.test)}`);
                    logger.debug(`  Consequent (${consequentId}): ${this.nodeToString(condNode.consequent)}`);
                    logger.debug(`  Alternate (${alternateId}): ${this.nodeToString(condNode.alternate)}`);
                    break;
                }

                case 'ArrayExpression': {
                    const arrayNode = node as t.ArrayExpression;
                    logger.debug(`Array expression: ${this.nodeToString(node)}`);

                    // Store element IDs in metadata
                    const elementIds: number[] = [];
                    arrayNode.elements.forEach((element, index) => {
                        if (element) {
                            const elementId = this.processNode(element, parentId);
                            elementIds.push(elementId);
                            logger.debug(`  Element ${index} (${elementId}): ${this.nodeToString(element)}`);
                        }
                    });

                    // Update the node's metadata with element IDs
                    if (this.nodes[parentId] && this.nodes[parentId].meta) {
                        this.nodes[parentId].meta.elements = elementIds;
                    }
                    break;
                }

                case 'ObjectExpression': {
                    const objNode = node as t.ObjectExpression;
                    logger.debug(`Object expression: ${this.nodeToString(node)}`);

                    // Store property IDs in metadata
                    const propertyIds: Record<string, number> = {};
                    objNode.properties.forEach((prop, index) => {
                        if (t.isObjectProperty(prop)) {
                            let keyId: number | undefined;
                            if (!t.isIdentifier(prop.key) || prop.computed) {
                                keyId = this.processNode(prop.key, parentId);
                                logger.debug(`  Key ${index} (${keyId}): ${this.nodeToString(prop.key)}`);
                            }

                            const valueId = this.processNode(prop.value, parentId);
                            logger.debug(`  Value ${index} (${valueId}): ${this.nodeToString(prop.value)}`);

                            // Store property ID with key name if available
                            if (t.isIdentifier(prop.key) && !prop.computed) {
                                propertyIds[prop.key.name] = valueId;
                            }
                        } else if (t.isSpreadElement(prop)) {
                            const argId = this.processNode(prop.argument, parentId);
                            logger.debug(`  Spread ${index} (${argId}): ${this.nodeToString(prop.argument)}`);
                        }
                    });

                    // Update the node's metadata with property IDs
                    if (this.nodes[parentId] && this.nodes[parentId].meta) {
                        this.nodes[parentId].meta.properties = propertyIds;
                    }
                    break;
                }

                case 'SequenceExpression': {
                    const seqNode = node as t.SequenceExpression;
                    logger.debug(`Sequence expression: ${this.nodeToString(node)}`);

                    // Store expression IDs in metadata
                    const expressionIds: number[] = [];
                    seqNode.expressions.forEach((expr, index) => {
                        const exprId = this.processNode(expr, parentId);
                        expressionIds.push(exprId);
                        logger.debug(`  Expression ${index} (${exprId}): ${this.nodeToString(expr)}`);
                    });

                    // Update the node's metadata with expression IDs
                    if (this.nodes[parentId] && this.nodes[parentId].meta) {
                        this.nodes[parentId].meta.expressions = expressionIds;
                    }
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
