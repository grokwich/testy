/**
 * Babel-related test utilities
 */
import { NodePath } from '@babel/traverse';
import * as t from '@babel/types';
/**
 * Parse JavaScript source code into a Babel AST
 *
 * @param js_source JavaScript source code to parse
 * @returns Parsed Babel AST
 */
export declare function parseJavascript(js_source: string): any;
/**
 * Predicate for finding any function call with a single argument
 * Useful for simple test cases where we just need any function call
 */
export declare const singleArgCallPredicate: (path: NodePath<t.CallExpression>) => boolean;
/**
 * Predicate for finding testy function calls specifically
 */
export declare const testyCallPredicate: (path: NodePath<t.CallExpression>) => boolean;
/**
 * Find the first testy call expression in parsed code
 * This is a convenience wrapper around findCallExpression with the testyCallPredicate
 *
 * @param source Source code to parse
 * @returns NodePath of the first testy call expression
 */
export declare function findFirstCallExpression(source: string): NodePath<t.CallExpression> | null;
/**
 * Find a specific call expression in parsed code
 *
 * @param source Source code to parse
 * @param predicate Function to determine if the call expression matches
 * @returns NodePath of the first matching call expression
 */
export declare function findCallExpression(source: string, predicate: (path: NodePath<t.CallExpression>) => boolean): NodePath<t.CallExpression> | null;
