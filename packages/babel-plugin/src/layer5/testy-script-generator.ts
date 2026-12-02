/**
 * Layer 5: Script Generator
 *
 * This module is responsible for converting TestyTarget structures into
 * Babel AST nodes representing __testy_validate() function calls.
 */

import * as t from '@babel/types';
import { TestyTarget } from '@cmdr-dev/testy-core';

/**
 * Create the final __testy_validate() call with the given testy target.
 *
 * @param testyTarget Testy Target to convert to TestyScript and then to BabelAST.
 * @param testyTestyId Identifier for the __testy_validate function
 * @returns Babel-AST node for the complete Javascript representation.
 */
export function generateValidateCall(
    testyTarget: TestyTarget,
    testyTestyId: t.Identifier | null
): t.CallExpression {
    // Create a object expression representing the TestyScript
    const scriptArg = targetToScriptAST(testyTarget);

    // Create the __testy_validate(<TestyScript>) call
    const callExpr = t.callExpression(
        testyTestyId || t.identifier('__testy_validate'),
        [scriptArg]
    );

    // Add a comment to mark this as processed to prevent chain methods from being added
    (callExpr as any).skipProcessing = true;

    return callExpr;
}

/**
 * Convert a TestyTarget to a TestyScript Babel AST representation.
 * This uses the tuple format for nodes to optimize runtime performance.
 *
 * @param testyTarget Testy Target to transform
 * @returns Babel-AST (Javascript representation) of TestyScript.
 */
export function targetToScriptAST(testyTarget: TestyTarget): t.ObjectExpression {
    const properties: t.ObjectProperty[] = [];

    // Testy Target - renamed to 'testy' in the script format
    properties.push(createTestyProperty(testyTarget.validation));

    // With expressions
    properties.push(createWithProperty(testyTarget.with));

    // Optional msg
    if (testyTarget.msg) {
        properties.push(createMsgProperty(testyTarget.msg));
    }

    // Optional throws
    if (testyTarget.throws) {
        properties.push(createThrowsProperty(testyTarget.throws));
    }

    // Optional enabled
    if (testyTarget.enabled !== undefined) {
        properties.push(createEnabledProperty(testyTarget.enabled));
    }

    return t.objectExpression(properties);
}

/**
 * Create testy property in TestyScript.
 *
 * @param validation Validation object to transform
 * @returns Babel AST property for testy expression
 */
function createTestyProperty(validation: any): t.ObjectProperty {
    return t.objectProperty(
        t.identifier('testy'),
        t.objectExpression([
            t.objectProperty(
                t.identifier('code'),
                t.stringLiteral(validation.code)
            ),
            t.objectProperty(
                t.identifier('loc'),
                createLocationArray(validation.loc)
            ),
            t.objectProperty(
                t.identifier('nodes'),
                createExprNodesObject(validation.nodes, validation.isContextArrow || false)
            )
        ])
    );
}

/**
 * Create with property in TestyScript.
 *
 * @param withExpressions The with expressions to transform
 * @returns Babel AST property for with expressions
 */
function createWithProperty(withExpressions: any[]): t.ObjectProperty {
    return t.objectProperty(
        t.identifier('with'),
        t.arrayExpression(
            withExpressions.map((w: any) => createWithItemObject(w))
        )
    );
}

/**
 * Create msg property in TestyScript.
 *
 * @param msg Message object to transform
 * @returns Babel AST property for message
 */
function createMsgProperty(msg: any): t.ObjectProperty {
    return t.objectProperty(
        t.identifier('msg'),
        t.objectExpression([
            t.objectProperty(
                t.identifier('template'),
                t.stringLiteral(msg.template)
            ),
            t.objectProperty(
                t.identifier('loc'),
                createLocationArray(msg.loc)
            )
        ])
    );
}

/**
 * Create enabled property in TestyScript.
 *
 * @param enabled Enabled flag to transform
 * @returns Babel AST property for enabled flag
 */
function createEnabledProperty(enabled: boolean): t.ObjectProperty {
    return t.objectProperty(
        t.identifier('enabled'),
        t.booleanLiteral(enabled)
    );
}

/**
 * Create throws property in TestyScript.
 *
 * @param throws Throws object to transform
 * @returns Babel AST property for throws
 */
function createThrowsProperty(throws: any): t.ObjectProperty {
    return t.objectProperty(
        t.identifier('throws'),
        t.objectExpression([
            t.objectProperty(
                t.identifier('errorType'),
                t.stringLiteral(String(throws.errorType))
            ),
            t.objectProperty(
                t.identifier('loc'),
                createLocationArray(throws.loc)
            )
        ])
    );
}

/**
 * Create a with item object in TestyScript.
 *
 * @param withItem With element to transform.
 * @returns the Babel-AST for a single with item.
 */
function createWithItemObject(withItem: any): t.ObjectExpression {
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
            createLocationArray(withItem.loc)
        ),
        t.objectProperty(
            t.identifier('nodes'),
            createExprNodesObject(withItem.nodes, withItem.isContextArrow || false)
        )
    ]);
}

/**
 * Create a location array in TestyScript.
 *
 * @param loc Location tuple [line, column]
 * @returns a Babel-AST location array.
 */
function createLocationArray(loc: [number, number]): t.ArrayExpression {
    return t.arrayExpression([
        t.numericLiteral(loc[0]),
        t.numericLiteral(loc[1])
    ]);
}

/**
 * Create expression nodes object in TestyScript using tuple representation.
 *
 * @param nodes set of Expression Nodes
 * @param isContextArrow Whether this is a context arrow function
 * @returns Babel-AST (javascript) representation of TestyScriptNodes.
 */
function createExprNodesObject(nodes: Record<number, any>, isContextArrow: boolean = false): t.ObjectExpression {
    const properties: t.ObjectProperty[] = [];

    // First pass: collect all nodes and their relationships
    const nodeRelationships = new Map<number, number[]>();

    for (const id of Object.keys(nodes)) {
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
                createExprNodeTuple({
                    ...node,
                    _childIds: childIds, // Add child IDs for the evaluator generator
                    _isContextArrow: isContextArrow // Add context arrow flag
                })
            )
        );
    }

    return t.objectExpression(properties);
}

/**
 * Create a tuple representation of an Expression Node.
 *
 * @param node Expression node
 * @returns AST array expression representing the tuple [parent, loc, eval]
 */
function createExprNodeTuple(node: any): t.ArrayExpression {
    // Element 0: parent
    const parentElement = node.parent === null
        ? t.nullLiteral()
        : t.numericLiteral(node.parent);

    // Element 1: loc (optional)
    const locElement = node.loc
        ? t.arrayExpression([
            t.numericLiteral(node.loc[0]),
            t.numericLiteral(node.loc[1])
          ])
        : t.nullLiteral();

    // Element 2: eval function
    const evalElement = generateEvaluatorFunction(node);

    // Return the tuple array [parent, loc, eval]
    return t.arrayExpression([
        parentElement,
        locElement,
        evalElement
    ]);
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
    const { nodeType, meta, code, _isContextArrow } = node;

    // For simple identifiers
    if (nodeType === 'Identifier') {
        if (_isContextArrow && code === 'ctx') {
            // The context parameter itself (ctx.a, ctx[k], ctx.has(x) and a bare ctx all read it from here)
            return createArrowFunction([ctxParam, resParam], ctxParam);
        } else {
            // Any other identifier (also inside ctx arrows, e.g. `limit` in ctx => ctx.a > limit)
            // refers to the lexical scope: generate a direct reference to capture the closure
            return createArrowFunction(
                [ctxParam, resParam],
                t.identifier(code)
            );
        }
    }

    // Template literals: rebuild with each ${...} read from its (lazily evaluated) child node
    if (nodeType === 'TemplateLiteral' && meta.quasis) {
        const childIds = findChildNodeIds(node);
        if (childIds.length === meta.quasis.length - 1) {
            const quasis = meta.quasis.map((q: { raw: string; cooked?: string | null }, i: number) =>
                t.templateElement({ raw: q.raw, cooked: q.cooked ?? undefined }, i === meta.quasis.length - 1));
            return createArrowFunction(
                [ctxParam, resParam],
                t.templateLiteral(quasis, childIds.map(id => t.memberExpression(resParam, t.numericLiteral(id), true)))
            );
        }
    }

    // For literals, just return the value
    if (nodeType !== 'TemplateLiteral' && nodeType.includes('Literal')) {
        let literalValue;

        if (nodeType === 'BooleanLiteral') {
            literalValue = t.booleanLiteral(code === 'true');
        } else if (nodeType === 'NullLiteral') {
            literalValue = t.nullLiteral();
        } else if (code === 'undefined') {
            literalValue = t.identifier('undefined');
        } else if (nodeType === 'NumericLiteral') {
            literalValue = t.numericLiteral(Number(code.replace(/_/g, '')));
        } else if (nodeType === 'StringLiteral') {
            // Handle string literals
            const stringValue = code.slice(1, -1); // Remove quotes
            literalValue = t.stringLiteral(stringValue);
        } else if (nodeType === 'RegExpLiteral' && meta.pattern !== undefined) {
            literalValue = t.regExpLiteral(meta.pattern, meta.flags || '');
        } else if (nodeType === 'BigIntLiteral' && meta.value !== undefined) {
            literalValue = t.bigIntLiteral(meta.value);
        }

        // Unknown literal types fall through to the "Unsupported expression" evaluator below
        if (literalValue) {
            return createArrowFunction(
                [ctxParam, resParam],
                literalValue
            );
        }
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

            // Check if it's computed (array access) or not
            if (meta.computed) {
                // For computed member expressions like obj[key]
                if (childIds.length === 2) {
                    const propertyId = childIds[1];
                    return createArrowFunction(
                        [ctxParam, resParam],
                        t.memberExpression(
                            t.memberExpression(
                                resParam,
                                t.numericLiteral(objectId),
                                true
                            ),
                            t.memberExpression(
                                resParam,
                                t.numericLiteral(propertyId),
                                true
                            ),
                            true // computed = true
                        )
                    );
                }
            } else {
                // For non-computed member expressions like obj.prop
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
    }

    // For logical expressions (&&, ||)
    if (nodeType === 'LogicalExpression') {
        const childIds = findChildNodeIds(node);

        if (childIds.length === 2) {
            const [leftId, rightId] = childIds;
            // res[...] is evaluated lazily at runtime, so the native operator short-circuits
            return createArrowFunction(
                [ctxParam, resParam],
                t.logicalExpression(
                    meta.operator as '&&' | '||' | '??',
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

    // For conditional expressions (a ? b : c): only the taken branch is evaluated
    if (nodeType === 'ConditionalExpression') {
        const childIds = findChildNodeIds(node);

        if (childIds.length === 3) {
            const [testId, consequentId, alternateId] = childIds;
            return createArrowFunction(
                [ctxParam, resParam],
                t.conditionalExpression(
                    t.memberExpression(resParam, t.numericLiteral(testId), true),
                    t.memberExpression(resParam, t.numericLiteral(consequentId), true),
                    t.memberExpression(resParam, t.numericLiteral(alternateId), true)
                )
            );
        }
    }

    // For unary expressions (!, -, +, etc.)
    if (nodeType === 'UnaryExpression') {
        const childIds = findChildNodeIds(node);

        if (childIds.length === 1) {
            const argumentId = childIds[0];
            const operator = meta.operator || extractUnaryOperator(code);

            return createArrowFunction(
                [ctxParam, resParam],
                t.unaryExpression(
                    operator,
                    t.memberExpression(
                        resParam,
                        t.numericLiteral(argumentId),
                        true
                    )
                )
            );
        }
    }

    // For call expressions (method calls, function calls)
    if (nodeType === 'CallExpression') {
        const childIds = findChildNodeIds(node);

        if (childIds.length >= 1) {
            const calleeId = childIds[0];
            const argumentIds = childIds.slice(1);

            // Check if this is a method call using the metadata we set during AST processing
            if (meta.isMethodCall && meta.objectNodeId) {
                // This is a method call like obj.method(args)

                const argumentExpressions = argumentIds.map(argId =>
                    t.memberExpression(
                        resParam,
                        t.numericLiteral(argId),
                        true
                    )
                );

                // Generate: res[calleeId].call(res[objectId], args)
                // Reading the callee node (obj.method) keeps it in the evaluated results,
                // and .call() preserves `this` for the method
                return createArrowFunction(
                    [ctxParam, resParam],
                    t.callExpression(
                        t.memberExpression(
                            t.memberExpression(resParam, t.numericLiteral(calleeId), true),
                            t.identifier('call')
                        ),
                        [
                            t.memberExpression(resParam, t.numericLiteral(meta.objectNodeId), true),
                            ...argumentExpressions
                        ]
                    )
                );
            }

            // For regular function calls (not method calls)
            const calleeExpression = t.memberExpression(
                resParam,
                t.numericLiteral(calleeId),
                true
            );

            const argumentExpressions = argumentIds.map(argId =>
                t.memberExpression(
                    resParam,
                    t.numericLiteral(argId),
                    true
                )
            );

            return createArrowFunction(
                [ctxParam, resParam],
                t.callExpression(
                    calleeExpression,
                    argumentExpressions
                )
            );
        }
    }

    // For all other cases, fall back to throwing an error instead of using eval
    // This should rarely happen with proper expression parsing
    return createArrowFunction(
        [ctxParam, resParam],
        t.callExpression(
            t.arrowFunctionExpression(
                [],
                t.blockStatement([
                    t.throwStatement(
                        t.newExpression(
                            t.identifier('Error'),
                            [t.stringLiteral(`Unsupported expression: ${code}`)]
                        )
                    )
                ])
            ),
            []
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
 * Extract the unary operator from a unary expression.
 */
function extractUnaryOperator(code: string): t.UnaryExpression['operator'] {
    const match = code.match(/^([!\-+~])/);
    const operator = match ? match[1] : '!';

    // Map the operator to a valid Babel unary operator
    switch (operator) {
        case '!': return '!';
        case '-': return '-';
        case '+': return '+';
        case '~': return '~';
        case 'typeof': return 'typeof';
        case 'void': return 'void';
        case 'delete': return 'delete';
        default: return '!'; // Default to ! for unknown operators
    }
}

/**
 * Extract the property name from a member expression.
 */
function extractProperty(code: string): string {
    const match = code.match(/\.([a-zA-Z_$][a-zA-Z0-9_$]*)$/);
    return match ? match[1] : '';
}
