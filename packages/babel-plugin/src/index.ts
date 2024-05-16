/**
 * Babel plugin for Testy verification DSL.
 *
 * This plugin transforms verification DSL into optimized runtime calls.
 */

import { declare } from '@babel/helper-plugin-utils';
import * as t from '@babel/types';
import { parseVerifyDSL } from './dsl-parser.js';
import { buildVerifyTarget } from './target-builder.js';
import { getLogger } from '@cmdr-dev/testy-shared';
import { buildExpressionNodes } from './expr-generator.js';

// Module logger
const logger = getLogger('babel-plugin:transform');

// Type declaration for Babel plugin API
interface BabelAPI {
    assertVersion(version: number): void;
}

/**
 * Plugin configuration options.
 */
interface PluginOptions {
    /**
     * Whether to enable the plugin.
     */
    enabled?: boolean;

    /**
     * Import path for the runtime functions.
     */
    importPath?: string;
}

/**
 * Default plugin options.
 */
const DEFAULT_OPTIONS: PluginOptions = {
    enabled: true,
    importPath: '@cmdr-dev/testy-core'
};

/**
 * Babel plugin for Testy verification DSL.
 */
export default declare((api: BabelAPI, opts: PluginOptions) => {
    api.assertVersion(7);

    // Merge options with defaults
    const options = {
        ...DEFAULT_OPTIONS,
        ...opts
    };

    // Skip if disabled
    if (options.enabled === false) {
        return {
            name: 'babel-plugin-testy',
            visitor: {}
        };
    }

    // Imported runtime identifier reference
    let testyVerifyIdentifier: t.Identifier | null = null;

    return {
        name: 'babel-plugin-testy',
        visitor: {
            // Add import for the runtime function
            Program: {
                enter(path: any) {
                    // Create import for _testy_verify if it doesn't exist
                    const importPath = options.importPath || DEFAULT_OPTIONS.importPath;

                    if (!importPath) {
                        throw new Error('Import path is required for testy-babel-plugin');
                    }

                    const importDeclaration = t.importDeclaration(
                        [t.importSpecifier(
                            t.identifier('_testy_verify'),
                            t.identifier('_testy_verify')
                        )],
                        t.stringLiteral(importPath)
                    );

                    // Add import to the top of the file
                    path.unshiftContainer('body', importDeclaration);

                    // Save the imported identifier for later use
                    testyVerifyIdentifier = t.identifier('_testy_verify');
                }
            },

            // Process call expressions (potential verify DSLs)
            CallExpression(path: any) {
                try {
                    // Skip if already processed
                    if ((path.node as any).skipProcessing) {
                        return;
                    }

                    // Parse the verification DSL
                    const verifyAST = parseVerifyDSL(path);

                    // Skip if not a verify DSL
                    if (!verifyAST) {
                        return;
                    }

                    const { nodes: verifyExprNodes } = buildExpressionNodes(verifyAST.verify.expression)

                    // Generate the with expression nodes
                    const withExprNodes = verifyAST.with.map(w => {
                        const { nodes } = buildExpressionNodes(w.expression);
                        return nodes;
                    });

                    // Generate the verify target
                    const verifyTarget = buildVerifyTarget(
                        verifyAST,
                        verifyExprNodes,
                        withExprNodes,
                        true // suppress errors in production
                    );

                    // Transform to _testy_verify call
                    const verifyCall = generateVerifyScript(verifyTarget, testyVerifyIdentifier);

                    // Mark as processed to avoid re-processing
                    (verifyCall as any).skipProcessing = true;

                    // Replace the chain with the verify call
                    path.replaceWith(verifyCall);
                } catch (err: unknown) {
                    const error = err instanceof Error ? err : new Error(String(err));
                    logger.error(`Error transforming verify DSL: ${error.message}`);
                    // Continue with the next chain to avoid breaking the build
                }
            }
        }
    };
});

/**
 * Create the final _testy_verify() call with the given verify target.
 *
 * @param verifyTarget Verify Target to convert to BabelAST.
 * @param testyVerifyId Identifier for the _testy_verify function
 * @returns Babel-AST node for the complete Javascript representation.
 */
function generateVerifyScript(
    verifyTarget: any,
    testyVerifyId: t.Identifier | null
): t.CallExpression {
    // Create a object expression representing the verify expression
    const verifyArg = targetToBabelAST(verifyTarget);

    // Create the function call
    return t.callExpression(
        testyVerifyId || t.identifier('_testy_verify'),
        [verifyArg]
    );
}

/**
 * Convert an instance of VerifyTarget to Babel-AST (Javascript representation).
 *
 * @param verifyTarget Verify Target to transform
 * @returns Babel-AST (Javascript representation) of VerifyTarget.
 */
function targetToBabelAST(verifyTarget: any): t.ObjectExpression {
    const properties: t.ObjectProperty[] = [];

    // Verify Target
    properties.push(target_verify_toBabelAST(verifyTarget.verify));

    // With expressions
    properties.push(target_with_toBabelAST(verifyTarget.with));

    // Optional msg
    if (verifyTarget.msg) {
        properties.push(target_msg_toBabelAST(verifyTarget.msg));
    }

    // Optional throws
    if (verifyTarget.throws) {
        properties.push(target_throws_toBabelAST(verifyTarget.throws));
    }

    // Optional enabled
    if (verifyTarget.enabled !== undefined) {
        properties.push(target_enabled_toBabelAST(verifyTarget.enabled));
    }

    return t.objectExpression(properties);
}

/**
 * transform target.verify to Babel AST.
 *
 * @param verify Verify object to transform
 * @returns Babel AST property for verify expression
 */
function target_verify_toBabelAST(verify: any): t.ObjectProperty {
    return t.objectProperty(
        t.identifier('verify'),
        t.objectExpression([
            t.objectProperty(
                t.identifier('code'),
                t.stringLiteral(verify.code)
            ),
            t.objectProperty(
                t.identifier('loc'),
                target_location_toBabelAST(verify.loc)
            ),
            t.objectProperty(
                t.identifier('nodes'),
                target_expr_nodes_toBabelAST(verify.nodes)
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
