/**
 * Layer 4: TestyScript Generator
 *
 * This module is responsible for converting TestyTarget structures into
 * Babel AST nodes representing __testy_validate() function calls.
 */

import * as t from '@babel/types';
import { TestyTarget, resolve } from '@cmdr-dev/testy-core';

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

    // Essential properties

    // Parent
    properties.push(
        t.objectProperty(
            t.identifier('parent'),
            node.parent === null
                ? t.nullLiteral()
                : t.numericLiteral(node.parent)
        )
    );

    // Node type
    properties.push(
        t.objectProperty(
            t.identifier('nodeType'),
            t.stringLiteral(node.nodeType)
        )
    );

    // Metadata
    if (node.meta) {
        const metaProperties: t.ObjectProperty[] = [];

        // Add operator if present
        if (node.meta.operator) {
            metaProperties.push(
                t.objectProperty(
                    t.identifier('operator'),
                    t.stringLiteral(node.meta.operator)
                )
            );
        }

        // Add property if present
        if (node.meta.property) {
            metaProperties.push(
                t.objectProperty(
                    t.identifier('property'),
                    t.stringLiteral(node.meta.property)
                )
            );
        }

        // Add computed flag if present
        if (node.meta.computed !== undefined) {
            metaProperties.push(
                t.objectProperty(
                    t.identifier('computed'),
                    t.booleanLiteral(node.meta.computed)
                )
            );
        }

        // Add arguments if present
        if (node.meta.arguments) {
            metaProperties.push(
                t.objectProperty(
                    t.identifier('arguments'),
                    t.arrayExpression(
                        node.meta.arguments.map((id: number) => t.numericLiteral(id))
                    )
                )
            );
        }

        // Add test, consequent, alternate if present
        if (node.meta.test !== undefined) {
            metaProperties.push(
                t.objectProperty(
                    t.identifier('test'),
                    t.numericLiteral(node.meta.test)
                )
            );
        }

        if (node.meta.consequent !== undefined) {
            metaProperties.push(
                t.objectProperty(
                    t.identifier('consequent'),
                    t.numericLiteral(node.meta.consequent)
                )
            );
        }

        if (node.meta.alternate !== undefined) {
            metaProperties.push(
                t.objectProperty(
                    t.identifier('alternate'),
                    t.numericLiteral(node.meta.alternate)
                )
            );
        }

        // Add elements if present
        if (node.meta.elements) {
            metaProperties.push(
                t.objectProperty(
                    t.identifier('elements'),
                    t.arrayExpression(
                        node.meta.elements.map((id: number) => t.numericLiteral(id))
                    )
                )
            );
        }

        // Add properties if present
        if (node.meta.properties) {
            const propEntries = Object.entries(node.meta.properties);
            if (propEntries.length > 0) {
                const propProperties = propEntries.map(([key, value]) =>
                    t.objectProperty(
                        t.identifier(key),
                        t.numericLiteral(value as number)
                    )
                );

                metaProperties.push(
                    t.objectProperty(
                        t.identifier('properties'),
                        t.objectExpression(propProperties)
                    )
                );
            }
        }

        // Add expressions if present
        if (node.meta.expressions) {
            metaProperties.push(
                t.objectProperty(
                    t.identifier('expressions'),
                    t.arrayExpression(
                        node.meta.expressions.map((id: number) => t.numericLiteral(id))
                    )
                )
            );
        }

        // Add meta object if we have any properties
        if (metaProperties.length > 0) {
            properties.push(
                t.objectProperty(
                    t.identifier('meta'),
                    t.objectExpression(metaProperties)
                )
            );
        }
    }

    // Location (only for child nodes)
    if (node.loc) {
        properties.push(
            t.objectProperty(
                t.identifier('loc'),
                t.arrayExpression([
                    t.numericLiteral(node.loc[0]),
                    t.numericLiteral(node.loc[1])
                ])
            )
        );
    }

    // Include code for debugging purposes
    properties.push(
        t.objectProperty(
            t.identifier('code'),
            t.stringLiteral(node.code)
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
 * Create a concise arrow function expression.
 *
 * @param params Function parameters
 * @param body Function body
 * @param expressionBody Whether to use expression body (true) or block statement (false)
 * @returns Arrow function expression
 */
function createArrowFunction(
    params: t.Identifier[],
    body: t.Expression | t.BlockStatement,
    expressionBody: boolean = true
): t.ArrowFunctionExpression {
    // Create the arrow function
    const arrowFunction = t.arrowFunctionExpression(
        params,
        body,
        expressionBody
    );

    // Ensure the generated code doesn't include 'async'
    arrowFunction.async = false;

    return arrowFunction;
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
    const { nodeType, meta, code } = node;

    // For simple identifiers, use resolve() utility
    if (nodeType === 'Identifier') {
        return createArrowFunction(
            [ctxParam, resParam],
            t.callExpression(
                t.identifier('resolve'),
                [
                    ctxParam,
                    t.stringLiteral(code)
                ]
            )
        );
    }

    // For literals, just return the value
    if (nodeType.includes('Literal')) {
        let literalValue;

        if (nodeType === 'BooleanLiteral') {
            literalValue = t.booleanLiteral(code === 'true');
        } else if (nodeType === 'NullLiteral') {
            literalValue = t.nullLiteral();
        } else if (code === 'undefined') {
            literalValue = t.identifier('undefined');
        } else if (nodeType === 'NumericLiteral') {
            literalValue = t.numericLiteral(parseInt(code, 10));
        } else if (nodeType === 'StringLiteral') {
            // Handle string literals
            const stringValue = code.slice(1, -1); // Remove quotes
            literalValue = t.stringLiteral(stringValue);
        } else {
            // Default to using the node code directly
            literalValue = t.identifier(code);
        }

        return createArrowFunction(
            [ctxParam, resParam],
            literalValue
        );
    }

    // For binary expressions
    if (nodeType === 'BinaryExpression') {
        // Find child nodes
        const childIds = findChildNodeIds(node);

        if (childIds.length === 2) {
            const [leftId, rightId] = childIds;
            const operator = meta.operator || extractOperator(code);

            // Create a simplified function that assumes child results are already in res
            return createArrowFunction(
                [ctxParam, resParam],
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
            );
        }
    }

    // For member expressions
    if (nodeType === 'MemberExpression') {
        // Find the object node
        const childIds = findChildNodeIds(node);

        if (childIds.length > 0) {
            const objectId = childIds[0];
            const property = meta.property || extractProperty(code);

            if (property) {
                return createArrowFunction(
                    [ctxParam, resParam],
                    t.memberExpression(
                        t.memberExpression(
                            resParam,
                            t.numericLiteral(objectId),
                            true
                        ),
                        t.identifier(property),
                        false
                    )
                );
            }
        }
    }

    // For logical expressions (&&, ||)
    if (nodeType === 'LogicalExpression') {
        const childIds = findChildNodeIds(node);

        if (childIds.length === 2) {
            const [leftId, rightId] = childIds;
            const operator = meta.operator || (code.includes('&&') ? '&&' : '||');

            return createArrowFunction(
                [ctxParam, resParam],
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
            );
        }
    }

    // For all other cases, use the node code directly with eval
    // This is a fallback for complex expressions
    return createArrowFunction(
        [ctxParam, resParam],
        t.callExpression(
            t.identifier('eval'),
            [t.stringLiteral(code)]
        )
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
