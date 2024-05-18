/**
 * Babel helpers for Testy validation system.
 *
 * This module provides utility functions for working with Babel AST.
 */

import * as t from '@babel/types';
import { NodePath } from '@babel/traverse';
import { parse } from '@babel/parser';
import traverse from '@babel/traverse';
import { getLogger } from '@cmdr-dev/testy-shared';

// Module logger
const logger = getLogger('babel-plugin:babel-helpers');

/**
 * Parse JavaScript code into a Babel AST.
 *
 * @param code JavaScript code to parse
 * @param options Parse options
 * @returns Babel AST
 */
export function parseCode(
    code: string,
    options: { sourceType?: 'module' | 'script', plugins?: string[] } = {}
): t.File {
    const defaultOptions = {
        sourceType: 'module' as const,
        plugins: ['typescript']
    };

    const mergedOptions = { ...defaultOptions, ...options };

    try {
        // Use type assertion to handle the type mismatch
        return parse(code, mergedOptions as any);
    } catch (error) {
        logger.error('Failed to parse code:', { error, code });
        throw error;
    }
}

/**
 * Create a NodePath adapter for a Babel AST node.
 * This adapts a raw AST node to the NodePath interface expected by the parser.
 *
 * @param node Babel AST node
 * @returns NodePath adapter
 */
export function createNodePathAdapter(node: t.Node): any {
    // Basic mock of NodePath properties used by the TestyDSL parser
    const mockPath: any = {
        node,
        isCallExpression: () => t.isCallExpression(node),
        get: (prop: string) => {
            if (prop === 'callee' && t.isCallExpression(node)) {
                return createNodePathAdapter(node.callee);
            }
            if (prop === 'arguments' && t.isCallExpression(node)) {
                return node.arguments.map(arg => createNodePathAdapter(arg));
            }
            if (prop === 'property' && t.isMemberExpression(node)) {
                return createNodePathAdapter(node.property);
            }
            if (prop === 'object' && t.isMemberExpression(node)) {
                return createNodePathAdapter(node.object);
            }
            return null;
        },
        toString: () => {
            if (t.isStringLiteral(node)) {
                return JSON.stringify(node.value);
            }
            if (t.isIdentifier(node)) {
                return node.name;
            }
            if (t.isBinaryExpression(node)) {
                const left = createNodePathAdapter(node.left).toString();
                const right = createNodePathAdapter(node.right).toString();
                return `${left} ${node.operator} ${right}`;
            }
            if (t.isNumericLiteral(node)) {
                return String(node.value);
            }
            return 'unknown';
        },
        isIdentifier: () => t.isIdentifier(node),
        isMemberExpression: () => t.isMemberExpression(node),
        isStringLiteral: () => t.isStringLiteral(node),
        isBinaryExpression: () => t.isBinaryExpression(node),
        isNumericLiteral: () => t.isNumericLiteral(node),
        parentPath: null,
        stop: () => {},
        parent: null
    };

    return mockPath;
}

/**
 * Find all nodes of a specific type in a Babel AST.
 *
 * @param ast Babel AST to search
 * @param nodeType Type of node to find
 * @returns Array of matching nodes
 */
export function findNodes<T extends t.Node>(
    ast: t.File,
    nodeType: T['type']
): T[] {
    const nodes: T[] = [];

    (traverse as unknown as (ast: any, visitors: any) => void)(ast, {
        [nodeType](path: NodePath) {
            nodes.push(path.node as T);
        }
    });

    return nodes;
}

/**
 * Get source location from a node path.
 *
 * @param path Node path
 * @returns [line, column] tuple
 */
export function getLocation(path: NodePath): [number, number] {
    const loc = path.node.loc;

    if (!loc || !loc.start) {
        return [0, 0];
    }

    return [loc.start.line, loc.start.column];
}
