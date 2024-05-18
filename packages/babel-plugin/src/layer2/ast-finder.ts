/**
 * AST Finder for Testy DSL.
 *
 * This module is responsible for finding testy() DSL call sites in a Babel AST.
 */

import * as t from '@babel/types';
import { NodePath } from '@babel/traverse';
import traverse from '@babel/traverse';
import { getLogger } from '@cmdr-dev/testy-shared';

// Module logger
const logger = getLogger('babel-plugin:ast-finder');

/**
 * Find all testy() DSL call sites in a Babel AST.
 *
 * @param ast The Babel AST to search
 * @returns Array of NodePaths for each testy() call found
 */
export function findTestyCalls(ast: t.File): NodePath<t.CallExpression>[] {
    const testyCalls: NodePath<t.CallExpression>[] = [];

    // Use traverse to find all testy() calls
    (traverse as unknown as (ast: any, visitors: any) => void)(ast, {
        CallExpression(path: NodePath<t.CallExpression>) {
            if (isTestyCall(path)) {
                testyCalls.push(path);
            }
        }
    });

    logger.debug(`Found ${testyCalls.length} testy() calls`);
    return testyCalls;
}

/**
 * Check if a NodePath represents a testy() call.
 *
 * @param path The NodePath to check
 * @returns Whether the path is a testy() call
 */
export function isTestyCall(path: NodePath): boolean {
    if (!path.isCallExpression()) {
        return false;
    }

    const callee = path.get('callee');

    // Direct testy() call
    if (callee.isIdentifier() && callee.node.name === 'testy') {
        return true;
    }

    // Handle aliases (assert, expect, etc.)
    if (callee.isIdentifier()) {
        const name = callee.node.name;
        return ['assert', 'testy', 'expect'].includes(name);
    }

    return false;
}
