/**
 * Layer 4: TestyScript Generator
 *
 * This module is responsible for converting TestyTarget structures into
 * Babel AST nodes representing __testy_validate() function calls.
 */

import * as t from '@babel/types';
import { TestyTarget } from '@cmdr-dev/testy-core';

/**
 * Create the final __testy_validate() call with the given testy target.
 *
 * @param testyTarget Testy Target to convert to BabelAST.
 * @param testyTestyId Identifier for the __testy_validate function
 * @returns Babel-AST node for the complete Javascript representation.
 */
export function generateTestyScript(
    testyTarget: TestyTarget,
    testyTestyId: t.Identifier | null
): t.CallExpression {
    // Create a object expression representing the testy expression
    const verifyArg = targetToBabelAST(testyTarget);

    // Create the function call
    const callExpr = t.callExpression(
        testyTestyId || t.identifier('__testy_validate'),
        [verifyArg]
    );

    // Add a comment to mark this as processed to prevent chain methods from being added
    (callExpr as any).skipProcessing = true;

    return callExpr;
}

/**
 * Convert an instance of TestyTarget to Babel-AST (Javascript representation).
 *
 * @param testyTarget Testy Target to transform
 * @returns Babel-AST (Javascript representation) of TestyTarget.
 */
export function targetToBabelAST(testyTarget: TestyTarget): t.ObjectExpression {
    const properties: t.ObjectProperty[] = [];

    // Testy Target
    properties.push(target_verify_toBabelAST(testyTarget.validation));

    // With expressions
    properties.push(target_with_toBabelAST(testyTarget.with));

    // Optional msg
    if (testyTarget.msg) {
        properties.push(target_msg_toBabelAST(testyTarget.msg));
    }

    // Optional throws
    if (testyTarget.throws) {
        properties.push(target_throws_toBabelAST(testyTarget.throws));
    }

    // Optional enabled
    if (testyTarget.enabled !== undefined) {
        properties.push(target_enabled_toBabelAST(testyTarget.enabled));
    }

    return t.objectExpression(properties);
}

/**
 * transform target.validation to Babel AST.
 *
 * @param verify Testy object to transform
 * @returns Babel AST property for testy expression
 */
function target_verify_toBabelAST(validation: any): t.ObjectProperty {
    return t.objectProperty(
        t.identifier('testy'),
        t.objectExpression([
            t.objectProperty(
                t.identifier('code'),
                t.stringLiteral(validation.code)
            ),
            t.objectProperty(
                t.identifier('loc'),
                target_location_toBabelAST(validation.loc)
            ),
            t.objectProperty(
                t.identifier('nodes'),
                target_expr_nodes_toBabelAST(validation.nodes)
            )
        ])
    );
}


/**
 * transform target.with to Babel AST.
 *
 * @param withExpressions The with expressions to transform
 * @returns Babel AST property for with expressions
 */
function target_with_toBabelAST(withExpressions: any[]): t.ObjectProperty {
    return t.objectProperty(
        t.identifier('with'),
        t.arrayExpression(
            withExpressions.map((w: any) => target_with_item_toBabelAST(w))
        )
    );
}

/**
  * transform target.msg to Babel AST.
 *
 * @param msg Message object to transform
 * @returns Babel AST property for message
 */
function target_msg_toBabelAST(msg: any): t.ObjectProperty {
    return t.objectProperty(
        t.identifier('msg'),
        t.objectExpression([
            t.objectProperty(
                t.identifier('template'),
                t.stringLiteral(msg.template)
            ),
            t.objectProperty(
                t.identifier('loc'),
                target_location_toBabelAST(msg.loc)
            )
        ])
    );
}

/**
  * transform target.enabed flag to Babel AST.
 *
 * @param enabled Enabled flag to transform
 * @returns Babel AST property for enabled flag
 */
function target_enabled_toBabelAST(enabled: boolean): t.ObjectProperty {
    return t.objectProperty(
        t.identifier('enabled'),
        t.booleanLiteral(enabled)
    );
}

/**
 * transform target.throws to Babel AST.
 *
 * @param throws Throws object to transform
 * @returns Babel AST property for throws
 */
function target_throws_toBabelAST(throws: any): t.ObjectProperty {
    return t.objectProperty(
        t.identifier('throws'),
        t.objectExpression([
            t.objectProperty(
                t.identifier('errorType'),
                t.stringLiteral(String(throws.errorType))
            ),
            t.objectProperty(
                t.identifier('loc'),
                target_location_toBabelAST(throws.loc)
            )
        ])
    );
}

/**
 * transform a single target.with*.item to Babel AST.
 *
 * @param withItem With element to transform.
 * @returns the Babel-AST for a single with item.
 */
function target_with_item_toBabelAST(withItem: any): t.ObjectExpression {
    return t.objectExpression([
        t.objectProperty(
            t.identifier('name'),
            t.stringLiteral(withItem.name)
        ),
        t.objectProperty(
            t.identifier('code'),
            t.stringLiteral(withItem.code)
        ),
        t.objectProperty(
            t.identifier('loc'),
            target_location_toBabelAST(withItem.loc)
        ),
        t.objectProperty(
            t.identifier('nodes'),
            target_expr_nodes_toBabelAST(withItem.nodes)
        )
    ]);
}

/**
 * transform a single Location to Babel AST.
 *
 * @param loc Location tuple [line, column]
 * @returns a Babel-AST location array.
 */
function target_location_toBabelAST(loc: [number, number]): t.ArrayExpression {
    return t.arrayExpression([
        t.numericLiteral(loc[0]),
        t.numericLiteral(loc[1])
    ]);
}

/**
 * transform the full set of Expression Nodes (ExprNodes) to Babel AST.
 *
 * @param nodes set of Expression Nodes
 * @returns Babel-AST (javascript) representation of ExprNodes.
 */
function target_expr_nodes_toBabelAST(nodes: Record<number, any>): t.ObjectExpression {
    const properties: t.ObjectProperty[] = [];

    // First pass: collect all nodes and their relationships
    const nodeRelationships = new Map<number, number[]>();

    for (const [id, node] of Object.entries(nodes)) {
        const nodeId = parseInt(id, 10);

        // Find child nodes (nodes that have this node as parent)
        const childIds = Object.entries(nodes)
            .filter(([_, childNode]) => childNode.parent === nodeId)
            .map(([childId]) => parseInt(childId, 10));

        nodeRelationships.set(nodeId, childIds);
    }

    // Second pass: create the node objects with access to child information
    for (const [id, node] of Object.entries(nodes)) {
        const nodeId = parseInt(id, 10);
        const childIds = nodeRelationships.get(nodeId) || [];

        properties.push(
            t.objectProperty(
                t.numericLiteral(nodeId),
                target_expr_node_toBabelAST({
                    ...node,
                    _childIds: childIds // Add child IDs for the evaluator generator
                })
            )
        );
    }

    return t.objectExpression(properties);
}

/**
 * transform a single Expression Node to Babel AST.
 *
 * @param node Expression node
 * @returns AST object expression
 */
function target_expr_node_toBabelAST(node: any): t.ObjectExpression {
    const properties: t.ObjectProperty[] = [];

    // Code
    properties.push(
        t.objectProperty(
            t.identifier('code'),
            t.stringLiteral(node.code)
        )
    );

    // Parent
    properties.push(
        t.objectProperty(
            t.identifier('parent'),
            node.parent === null
                ? t.nullLiteral()
                : t.numericLiteral(node.parent)
        )
    );

    // Evaluator function - create a proper evaluator that uses cached results
    properties.push(
        t.objectProperty(
            t.identifier('eval'),
            generateEvaluatorFunction(node)
        )
    );

    return t.objectExpression(properties);
}

/**
 * Generate an appropriate evaluator function for a node based on its type.
 * Optimized for bottom-up evaluation where child nodes are already evaluated.
 *
 * @param node The expression node
 * @returns A Babel AST arrow function expression
 */
function generateEvaluatorFunction(node: any): t.ArrowFunctionExpression {
    const ctxParam = t.identifier('ctx');
    const resParam = t.identifier('res');

    // For simple identifiers, check context first
    if (isSimpleIdentifier(node.code)) {
        return t.arrowFunctionExpression(
            [ctxParam, resParam],
            t.blockStatement([
                t.returnStatement(
                    t.conditionalExpression(
                        t.binaryExpression(
                            '!==',
                            t.memberExpression(
                                ctxParam,
                                t.identifier(node.code),
                                false
                            ),
                            t.identifier('undefined')
                        ),
                        t.memberExpression(
                            ctxParam,
                            t.identifier(node.code),
                            false
                        ),
                        t.identifier(node.code)
                    )
                )
            ])
        );
    }

    // For literals, just return the value
    if (isLiteral(node.code)) {
        let literalValue;

        if (node.code === 'true') {
            literalValue = t.booleanLiteral(true);
        } else if (node.code === 'false') {
            literalValue = t.booleanLiteral(false);
        } else if (node.code === 'null') {
            literalValue = t.nullLiteral();
        } else if (node.code === 'undefined') {
            literalValue = t.identifier('undefined');
        } else if (/^\d+$/.test(node.code)) {
            literalValue = t.numericLiteral(parseInt(node.code, 10));
        } else if (/^".*"$/.test(node.code) || /^'.*'$/.test(node.code)) {
            // Handle string literals
            const stringValue = node.code.slice(1, -1); // Remove quotes
            literalValue = t.stringLiteral(stringValue);
        } else {
            // Default to using the node code directly
            literalValue = t.identifier(node.code);
        }

        return t.arrowFunctionExpression(
            [ctxParam, resParam],
            t.blockStatement([
                t.returnStatement(literalValue)
            ])
        );
    }

    // For binary expressions
    if (isBinaryExpression(node.code)) {
        // Find child nodes
        const childIds = findChildNodeIds(node);

        if (childIds.length === 2) {
            const [leftId, rightId] = childIds;
            const operator = extractOperator(node.code);

            // Create a simplified function that assumes child results are already in res
            return t.arrowFunctionExpression(
                [ctxParam, resParam],
                t.blockStatement([
                    // Return the binary operation result using cached values
                    t.returnStatement(
                        t.binaryExpression(
                            operator,
                            t.memberExpression(
                                resParam,
                                t.numericLiteral(leftId),
                                true
                            ),
                            t.memberExpression(
                                resParam,
                                t.numericLiteral(rightId),
                                true
                            )
                        )
                    )
                ])
            );
        }
    }

    // For member expressions
    if (isMemberExpression(node.code)) {
        // Find the object node
        const childIds = findChildNodeIds(node);

        if (childIds.length > 0) {
            const objectId = childIds[0];
            const property = extractProperty(node.code);

            if (property) {
                return t.arrowFunctionExpression(
                    [ctxParam, resParam],
                    t.blockStatement([
                        // Return the property value directly from the cached object
                        t.returnStatement(
                            t.memberExpression(
                                t.memberExpression(
                                    resParam,
                                    t.numericLiteral(objectId),
                                    true
                                ),
                                t.identifier(property),
                                false
                            )
                        )
                    ])
                );
            }
        }
    }

    // For logical expressions (&&, ||)
    if (node.code.includes('&&') || node.code.includes('||')) {
        const childIds = findChildNodeIds(node);

        if (childIds.length === 2) {
            const [leftId, rightId] = childIds;
            const operator = node.code.includes('&&') ? '&&' : '||';

            return t.arrowFunctionExpression(
                [ctxParam, resParam],
                t.blockStatement([
                    t.returnStatement(
                        t.logicalExpression(
                            operator as '&&' | '||',
                            t.memberExpression(
                                resParam,
                                t.numericLiteral(leftId),
                                true
                            ),
                            t.memberExpression(
                                resParam,
                                t.numericLiteral(rightId),
                                true
                            )
                        )
                    )
                ])
            );
        }
    }

    // For all other cases, use the node code directly with eval
    // This is a fallback for complex expressions
    return t.arrowFunctionExpression(
        [ctxParam, resParam],
        t.blockStatement([
            t.returnStatement(
                t.callExpression(
                    t.identifier('eval'),
                    [t.stringLiteral(node.code)]
                )
            )
        ])
    );
}

/**
 * Find child node IDs for a given node.
 */
function findChildNodeIds(node: any): number[] {
    if (!node) {
        return [];
    }

    // Use the _childIds property that we added in target_expr_nodes_toBabelAST
    return node._childIds || [];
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
 * Extract the operator from a binary expression.
 * Returns a valid Babel binary operator.
 */
function extractOperator(code: string): t.BinaryExpression['operator'] {
    const match = code.match(/[+\-*/%<>!=&|^]+/);
    const operator = match ? match[0] : '+';

    // Map the operator to a valid Babel binary operator
    switch (operator) {
        case '+': return '+';
        case '-': return '-';
        case '*': return '*';
        case '/': return '/';
        case '%': return '%';
        case '<': return '<';
        case '<=': return '<=';
        case '>': return '>';
        case '>=': return '>=';
        case '==': return '==';
        case '===': return '===';
        case '!=': return '!=';
        case '!==': return '!==';
        case '&': return '&';
        case '|': return '|';
        case '^': return '^';
        case '<<': return '<<';
        case '>>': return '>>';
        case '>>>': return '>>>';
        case 'in': return 'in';
        case 'instanceof': return 'instanceof';
        default: return '+'; // Default to + for unknown operators
    }
}

/**
 * Extract the property name from a member expression.
 */
function extractProperty(code: string): string {
    const match = code.match(/\.([a-zA-Z_$][a-zA-Z0-9_$]*)$/);
    return match ? match[1] : '';
}
