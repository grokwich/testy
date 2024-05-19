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

    for (const [id, node] of Object.entries(nodes)) {
        properties.push(
            t.objectProperty(
                t.numericLiteral(parseInt(id, 10)),
                target_expr_node_toBabelAST(node)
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

    // Evaluator function - create a simple evaluator
    properties.push(
        t.objectProperty(
            t.identifier('eval'),
            t.arrowFunctionExpression(
                [
                    t.identifier('ctx'),
                    t.identifier('res')
                ],
                t.blockStatement([
                    t.returnStatement(
                        t.identifier(node.code)
                    )
                ])
            )
        )
    );

    return t.objectExpression(properties);
}
