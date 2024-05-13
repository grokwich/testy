/**
 * Babel plugin for Testy verification chains.
 *
 * This plugin transforms verification chains into optimized runtime calls.
 */

import { declare } from '@babel/helper-plugin-utils';
import * as t from '@babel/types';
import { NodePath } from '@babel/traverse';
import { parseVerifyChain } from './chain-parser.js';
import { generateVerifyExpression } from './verify-builder.js';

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
 * Babel plugin for Testy verification chains.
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

            // Process call expressions (potential verify chains)
            CallExpression(path: any) {
                try {
                    // Skip if already processed
                    if ((path.node as any).skipProcessing) {
                        return;
                    }

                    // Parse the verification chain
                    const chain = parseVerifyChain(path);

                    // Skip if not a verify chain
                    if (!chain) {
                        return;
                    }

                    // Import the expression generator directly
                    const { generateExpressionNodes } = require('./expr-generator.js');

                    // Generate the verify expression nodes
                    const { nodes: verifyNodes } = generateExpressionNodes(chain.verify.expression);

                    // Generate the with expression nodes
                    const withNodes = chain.with.map(w => {
                        const { nodes } = generateExpressionNodes(w.expression);
                        return nodes;
                    });

                    // Generate the verify expression
                    const verifyExpr = generateVerifyExpression(
                        chain,
                        verifyNodes,
                        withNodes,
                        true // suppress errors in production
                    );

                    // Transform to _testy_verify call
                    const verifyCall = createVerifyCall(verifyExpr, testyVerifyIdentifier);

                    // Mark as processed to avoid re-processing
                    (verifyCall as any).skipProcessing = true;

                    // Replace the chain with the verify call
                    path.replaceWith(verifyCall);
                } catch (err: unknown) {
                    const error = err instanceof Error ? err : new Error(String(err));
                    console.error(`Error transforming verify chain: ${error.message}`);
                    // Continue with the next chain to avoid breaking the build
                }
            }
        }
    };
});

/**
 * Create a _testy_verify call with the given verify expression.
 *
 * @param verifyExpr Verify expression to serialize
 * @param testyVerifyId Identifier for the _testy_verify function
 * @returns AST node for the function call
 */
function createVerifyCall(
    verifyExpr: any,
    testyVerifyId: t.Identifier | null
): t.CallExpression {
    // Create a object expression representing the verify expression
    const verifyArg = serializeVerifyExpression(verifyExpr);

    // Create the function call
    return t.callExpression(
        testyVerifyId || t.identifier('_testy_verify'),
        [verifyArg]
    );
}

/**
 * Serialize a verify expression to an AST object expression.
 *
 * @param verifyExpr Verify expression to serialize
 * @returns AST object expression
 */
function serializeVerifyExpression(verifyExpr: any): t.ObjectExpression {
    const properties: t.ObjectProperty[] = [];

    // Verify expression
    properties.push(
        t.objectProperty(
            t.identifier('verify'),
            serializeVerify(verifyExpr.verify)
        )
    );

    // With expressions
    properties.push(
        t.objectProperty(
            t.identifier('with'),
            t.arrayExpression(
                verifyExpr.with.map((w: any) => serializeWith(w))
            )
        )
    );

    // Optional msg
    if (verifyExpr.msg) {
        properties.push(
            t.objectProperty(
                t.identifier('msg'),
                t.objectExpression([
                    t.objectProperty(
                        t.identifier('template'),
                        t.stringLiteral(verifyExpr.msg.template)
                    ),
                    t.objectProperty(
                        t.identifier('loc'),
                        serializeLocation(verifyExpr.msg.loc)
                    )
                ])
            )
        );
    }

    // Optional throws
    if (verifyExpr.throws) {
        properties.push(
            t.objectProperty(
                t.identifier('throws'),
                t.objectExpression([
                    t.objectProperty(
                        t.identifier('errorType'),
                        t.stringLiteral(String(verifyExpr.throws.errorType))
                    ),
                    t.objectProperty(
                        t.identifier('loc'),
                        serializeLocation(verifyExpr.throws.loc)
                    )
                ])
            )
        );
    }

    // Optional enabled
    if (verifyExpr.enabled !== undefined) {
        properties.push(
            t.objectProperty(
                t.identifier('enabled'),
                t.booleanLiteral(verifyExpr.enabled)
            )
        );
    }

    return t.objectExpression(properties);
}

/**
 * Serialize the verify part of a verify expression.
 *
 * @param verify Verify object to serialize
 * @returns AST object expression
 */
function serializeVerify(verify: any): t.ObjectExpression {
    return t.objectExpression([
        t.objectProperty(
            t.identifier('code'),
            t.stringLiteral(verify.code)
        ),
        t.objectProperty(
            t.identifier('loc'),
            serializeLocation(verify.loc)
        ),
        t.objectProperty(
            t.identifier('nodes'),
            serializeNodes(verify.nodes)
        )
    ]);
}

/**
 * Serialize a with expression.
 *
 * @param withExpr With expression to serialize
 * @returns AST object expression
 */
function serializeWith(withExpr: any): t.ObjectExpression {
    return t.objectExpression([
        t.objectProperty(
            t.identifier('name'),
            t.stringLiteral(withExpr.name)
        ),
        t.objectProperty(
            t.identifier('code'),
            t.stringLiteral(withExpr.code)
        ),
        t.objectProperty(
            t.identifier('loc'),
            serializeLocation(withExpr.loc)
        ),
        t.objectProperty(
            t.identifier('nodes'),
            serializeNodes(withExpr.nodes)
        )
    ]);
}

/**
 * Serialize a location tuple.
 *
 * @param loc Location tuple [line, column]
 * @returns AST array expression
 */
function serializeLocation(loc: [number, number]): t.ArrayExpression {
    return t.arrayExpression([
        t.numericLiteral(loc[0]),
        t.numericLiteral(loc[1])
    ]);
}

/**
 * Serialize expression nodes.
 *
 * @param nodes Expression nodes
 * @returns AST object expression
 */
function serializeNodes(nodes: Record<number, any>): t.ObjectExpression {
    const properties: t.ObjectProperty[] = [];

    for (const [id, node] of Object.entries(nodes)) {
        properties.push(
            t.objectProperty(
                t.numericLiteral(parseInt(id, 10)),
                serializeNode(node)
            )
        );
    }

    return t.objectExpression(properties);
}

/**
 * Serialize an expression node.
 *
 * @param node Expression node
 * @returns AST object expression
 */
function serializeNode(node: any): t.ObjectExpression {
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
