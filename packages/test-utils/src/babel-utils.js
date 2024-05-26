/**
 * Babel-related test utilities
 */
import { parse } from '@babel/parser';
import traverse from '@babel/traverse';
/**
 * Parse JavaScript source code into a Babel AST
 *
 * @param js_source JavaScript source code to parse
 * @returns Parsed Babel AST
 */
export function parseJavascript(js_source) {
    return parse(js_source, {
        sourceType: 'module',
        plugins: ['typescript'],
    });
}
/**
 * Predicate for finding any function call with a single argument
 * Useful for simple test cases where we just need any function call
 */
export const singleArgCallPredicate = (path) => {
    return path.node.arguments.length === 1;
};
/**
 * Predicate for finding testy function calls specifically
 */
export const testyCallPredicate = (path) => {
    const callee = path.get('callee');
    return callee.isIdentifier() && callee.node.name === 'testy';
};
/**
 * Find the first testy call expression in parsed code
 * This is a convenience wrapper around findCallExpression with the testyCallPredicate
 *
 * @param source Source code to parse
 * @returns NodePath of the first testy call expression
 */
export function findFirstCallExpression(source) {
    return findCallExpression(source, testyCallPredicate);
}
/**
 * Find a specific call expression in parsed code
 *
 * @param source Source code to parse
 * @param predicate Function to determine if the call expression matches
 * @returns NodePath of the first matching call expression
 */
export function findCallExpression(source, predicate) {
    // Parse the source code
    const ast = parseJavascript(source);
    let callExprPath = null;
    // Find the first call expression that matches the predicate
    traverse(ast, {
        CallExpression(path) {
            const typedPath = path;
            if (!callExprPath && predicate(typedPath)) {
                callExprPath = typedPath;
                path.stop();
            }
        }
    });
    return callExprPath;
}
