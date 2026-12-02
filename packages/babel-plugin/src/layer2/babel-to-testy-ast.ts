/**
 * Babel to TestyAST Transformer.
 *
 * This module is responsible for transforming a Babel AST node representing a testy() call
 * into a TestyAST structure.
 */

import * as t from '@babel/types';
import { NodePath } from '@babel/traverse';
import { getLogger } from '@cmdr-dev/testy-shared';
import { TestyAST, TestyError, DslSyntaxError } from '@cmdr-dev/testy-core';

// Module logger
const logger = getLogger('babel-plugin:babel-to-testy-ast');

/**
 * Transform a Babel AST node representing a testy() call into a TestyAST structure.
 *
 * @param path The NodePath of the testy() call (already identified as a Testy call)
 * @returns The TestyAST structure
 * @throws DslSyntaxError if the call or its chain is malformed
 */
export function babelToTestyAST(path: NodePath<t.CallExpression>): TestyAST {
    try {
        // A Testy call takes exactly one argument: the validation expression
        if (path.node.arguments.length !== 1) {
            throw new Error(`expected exactly one argument (the validation expression), got ${path.node.arguments.length}`);
        }

        // Get the testy(<expression_nodes>)
        const args = path.get('arguments');
        if (!args.length) {
            throw new Error('Missing validation expression');
        }

        const testyTarget = args[0];

        if (!testyTarget) {
            throw new Error('Missing validation expression');
        }

        // Check if the validation expression is a context arrow function
        let isContextArrow = false;
        let expression = '';

        assertContextArrowShape(testyTarget.node);
        if (t.isArrowFunctionExpression(testyTarget.node) &&
            testyTarget.node.params.length === 1 &&
            t.isIdentifier(testyTarget.node.params[0]) &&
            testyTarget.node.params[0].name === 'ctx') {

            // It's a context arrow function
            isContextArrow = true;

            // Get the body of the arrow function
            if (t.isExpression(testyTarget.node.body)) {
                // If the body is an expression, use it directly
                expression = testyTarget.get('body').toString();
            } else {
                // If it's a block statement, we can't handle it yet
                throw new Error('Arrow function with block body not supported');
            }
        } else {
            // Regular expression
            expression = testyTarget.toString();
        }

        // Create basic TestyAST instance with the testy expression
        const testyAST: TestyAST = {
            validation: {
                expression: expression,
                loc: getLocation(testyTarget),
                isContextArrow: isContextArrow
            },
            with: []
        };

        // Find and process all DSL methods in the chain
        processChainMethods(path, testyAST);

        // Debug logging
        logger.debug('TestyAST Result:', { testyAST });

        return testyAST;
    } catch (err: unknown) {
        if (err instanceof TestyError) {
            throw err;
        }
        const error = err instanceof Error ? err : new Error(String(err));
        throw new DslSyntaxError(`Invalid Testy call: ${error.message}`, {
            cause: error,
            details: { location: getLocation(path) }
        });
    }
}

/**
 * Process all method calls in the testy() chain.
 *
 * @param rootPath The root path of the testy() call
 * @param testyAST The TestyAST to update with chain method information
 */
function processChainMethods(rootPath: NodePath, testyAST: TestyAST): void {
    traverseCallChain(rootPath, (node: NodePath) => {
        if (isDslMethod(node)) {
            processChainMethod(node, testyAST);
        }
    });
}

/**
 * Traverse up a call-chain from the testy() call, looking at each call expression
 * in the call-chain. This handles the structure testy().method1().method2()
 *
 * @param startPath Starting path (usually the testy call)
 * @param visitor Function to call on each chain node
 */
function traverseCallChain(startPath: NodePath, visitor: (path: NodePath) => void): void {
    let current: NodePath = startPath;
    let next = getNextChainCall(current);
    while (next) {
        visitor(next);
        current = next;
        next = getNextChainCall(current);
    }
}

/**
 * Given a call in a testy chain, return the directly chained DSL call
 * (`<call>.msg(...)`, `.with(...)`, `.throws(...)`), or null at the end of the chain.
 * Only follows `call.method(...)` links, so it never leaves the chain itself
 * (e.g. never climbs out of an enclosing callback or unrelated outer call chain).
 */
function getNextChainCall(callPath: NodePath): NodePath | null {
    const member = callPath.parentPath;
    if (!member || !member.isMemberExpression() || member.node.object !== callPath.node) {
        return null;
    }
    const call = member.parentPath;
    if (!call || !call.isCallExpression() || call.node.callee !== member.node || !isDslMethod(call)) {
        return null;
    }
    return call;
}

/**
 * Return the outermost call of the DSL chain that starts at the testy() call,
 * e.g. the `.with(...)` call in `testy(x).msg("m").with("a", a)`.
 */
export function getChainEndPath(testyCallPath: NodePath): NodePath {
    let current: NodePath = testyCallPath;
    let next = getNextChainCall(current);
    while (next) {
        current = next;
        next = getNextChainCall(current);
    }
    return current;
}

/**
 * Check if a path is a testy DSL method (.msg(), .with(), .throws()).
 *
 * @param path Path to check
 * @returns Whether it's a DSL method
 */
function isDslMethod(path: NodePath): boolean {
    if (!path.isCallExpression()) {
        return false;
    }

    const callee = path.get('callee');

    if (!callee.isMemberExpression()) {
        return false;
    }

    const property = callee.get('property');

    if (!property.isIdentifier()) {
        return false;
    }

    // Check for known chain methods
    const methodName = property.node.name;
    return ['msg', 'with', 'throws'].includes(methodName);
}

/**
 * Process a chain method call and update the TestyAST.
 *
 * @param path Method call path
 * @param testyAST TestyAST to update
 */
function processChainMethod(path: NodePath, testyAST: TestyAST): void {
    if (!path.isCallExpression()) {
        return;
    }

    const callee = path.get('callee');

    if (!callee.isMemberExpression()) {
        return;
    }

    const property = callee.get('property');

    if (!property.isIdentifier()) {
        return;
    }

    const methodName = property.node.name;
    const args = path.get('arguments');

    switch (methodName) {
        case 'msg':
            if (args.length < 1 || !t.isStringLiteral(args[0].node)) {
                throw new Error('msg() requires a string literal argument');
            }

            testyAST.msg = {
                template: args[0].node.value,
                loc: getLocation(args[0])
            };
            break;

        case 'with': {
                if (args.length < 2 || !t.isStringLiteral(args[0].node)) {
                    throw new Error('with() requires a string name and value');
                }

                // Check if the with expression is a context arrow function
                let withIsContextArrow = false;
                let withExpression: string;
                const withValueArg = args[1];

                assertContextArrowShape(withValueArg.node);
                if (t.isArrowFunctionExpression(withValueArg.node) &&
                    withValueArg.node.params.length === 1 &&
                    t.isIdentifier(withValueArg.node.params[0]) &&
                    withValueArg.node.params[0].name === 'ctx') {

                    // It's a context arrow function
                    withIsContextArrow = true;

                    // Get the body of the arrow function
                    if (t.isExpression(withValueArg.node.body)) {
                        // If the body is an expression, use it directly
                        withExpression = withValueArg.get('body').toString();
                    } else {
                        // If it's a block statement, we can't handle it yet
                        throw new Error('Arrow function with block body not supported');
                    }
                } else {
                    // Regular expression
                    withExpression = withValueArg.toString();
                }

                testyAST.with.push({
                    name: args[0].node.value,
                    expression: withExpression,
                    loc: getLocation(args[1]),
                    isContextArrow: withIsContextArrow
                });
                break;
        }

        case 'throws':
            if (args.length < 1) {
                throw new Error('throws() requires an error type argument');
            }

            testyAST.throws = {
                errorType: args[0].toString(),
                loc: getLocation(args[0])
            };
            break;
    }
}

/**
 * Get source location from a node path.
 *
 * @param path Node path
 * @returns [line, column] tuple
 */
function getLocation(path: NodePath): [number, number] {
    const loc = path.node.loc;

    if (!loc || !loc.start) {
        return [0, 0];
    }

    return [loc.start.line, loc.start.column];
}

/**
 * Arrows are only meaningful as context arrows (`ctx => ...`). Any other arrow would compile
 * but fail at runtime, so reject it at build time with a clear message.
 */
function assertContextArrowShape(node: t.Node): void {
    if (!t.isArrowFunctionExpression(node)) return;
    const [param] = node.params;
    if (node.params.length !== 1 || !t.isIdentifier(param) || param.name !== 'ctx') {
        const got = node.params.length === 1 && t.isIdentifier(param) ? `"${param.name}"` : `${node.params.length} parameter(s)`;
        throw new Error(`Context arrows must take a single parameter named ctx (ctx => ...), got ${got}`);
    }
}
