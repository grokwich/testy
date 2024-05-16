/**
 * Babel-related test utilities
 */

import { parse } from '@babel/parser';
import traverse, { NodePath } from '@babel/traverse';

// Add type declaration to make traverse callable
type TraverseFn = (ast: any, visitors: any) => void;

/**
 * Parse JavaScript source code into a Babel AST
 *
 * @param js_source JavaScript source code to parse
 * @returns Parsed Babel AST
 */
export function parseJavascript(js_source: string): any {
    return parse(js_source, {
        sourceType: 'module',
        plugins: ['typescript'],
    });
}

/**
 * Find the first verify call expression in parsed code
 * This specifically looks for functions named "verify"
 *
 * @param source Source code to parse
 * @returns NodePath of the first verify call expression
 */
export function findFirstCallExpression(source: string): NodePath | null {
    // Parse the source code
    const ast = parseJavascript(source);

    let callExprPath: NodePath | null = null;

    // Find the first verify call expression
    (traverse as unknown as TraverseFn)(ast, {
        CallExpression(path: NodePath) {
            const callee = path.get('callee');
            if (
                !callExprPath &&
                callee.isIdentifier() &&
                callee.node.name === 'verify'
            ) {
                callExprPath = path;
                console.debug(`Found verify call: ${path.toString()}`);
                path.stop();
            }
        }
    });

    return callExprPath;
}

/**
 * Find a specific call expression in parsed code
 *
 * @param source Source code to parse
 * @param predicate Function to determine if the call expression matches
 * @returns NodePath of the first matching call expression
 */
export function findCallExpression(
    source: string,
    predicate: (path: NodePath) => boolean
): NodePath | null {
    // Parse the source code
    const ast = parseJavascript(source);

    let callExprPath: NodePath | null = null;

    // Find the first call expression that matches the predicate
    (traverse as unknown as TraverseFn)(ast, {
        CallExpression(path: NodePath) {
            if (!callExprPath && predicate(path)) {
                callExprPath = path;
                path.stop();
            }
        }
    });

    return callExprPath;
}
