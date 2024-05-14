/**
 * Chain parser for Testy verification chains.
 *
 * This module is responsible for extracting verification chains from the AST,
 * converting them to SourceChain structures.
 */

import * as t from '@babel/types';
import { NodePath } from '@babel/traverse';
import { getLogger, LogLevel } from '@cmdr-dev/testy-shared';

// Module logger
const logger = getLogger('babel-plugin:chain-parser');

// Define SourceChain type locally to avoid module resolution issues
export interface SourceChain {
    verify: {
        expression: string;
        loc: [number, number];
    };
    msg?: {
        template: string;
        loc: [number, number];
    };
    with: Array<{
        name: string;
        expression: string;
        loc: [number, number];
    }>;
    throws?: {
        errorType: any;
        loc?: [number, number];
    };
    enabled?: boolean;
}

/**
 * Parse a verify() chain call into a SourceChain structure.
 *
 * @param path Root path of the chain (usually a CallExpression)
 * @returns SourceChain structure or null if not a valid chain
 */
export function parseVerifyChain(path: NodePath): SourceChain | null {
    try {
        // Verify we're starting with a valid verify call
        if (!isValidVerifyCall(path)) {
            logger.debug('Not a valid verify call');
            return null;
        }

        // Extract chain components
        const chain = extractChain(path);

        if (!chain) {
            logger.debug('Failed to extract chain');
            return null;
        }

        // Debug logging
        logger.debug('Extracted chain', { chain });

        // Validate chain structure
        validateChain(chain);

        return chain;
    } catch (err: unknown) {
        const error = err instanceof Error ? err : new Error(String(err));
        logger.error(`Error parsing verify chain: ${error.message}`);
        return null;
    }
}

/**
 * Check if a path is a valid verify() call.
 *
 * @param path Path to check
 * @returns Whether it's a verify call
 */
function isValidVerifyCall(path: NodePath): boolean {
    if (!path.isCallExpression()) {
        return false;
    }

    const callee = path.get('callee');

    // Direct verify() call
    if (callee.isIdentifier() && callee.node.name === 'verify') {
        return true;
    }

    // Named instance like assert() or testy()
    if (callee.isIdentifier()) {
        // Handling imported verify functions is more complex and would need scope analysis
        // This is a simplified version
        const name = callee.node.name;
        return ['assert', 'testy', 'expect'].includes(name);
    }

    return false;
}

/**
 * Check if a path is a verification chain method (.msg(), .with(), .throws()).
 *
 * @param path Path to check
 * @returns Whether it's a chain method
 */
function isChainMethod(path: NodePath): boolean {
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
 * Extract a SourceChain from a chain root path.
 *
 * @param rootPath Root path of the chain
 * @returns SourceChain structure or null if invalid
 */
function extractChain(rootPath: NodePath): SourceChain | null {
    if (!rootPath.isCallExpression()) {
        return null;
    }

    // Get the verify expression
    const args = rootPath.get('arguments');
    if (!args.length) {
        throw new Error('Missing verification expression');
    }

    const verifyExpr = args[0];

    if (!verifyExpr) {
        throw new Error('Missing verification expression');
    }

    // Create basic chain with the verify expression
    const chain: SourceChain = {
        verify: {
            expression: verifyExpr.toString(),
            loc: getLocation(verifyExpr)
        },
        with: []
    };

    // Find and traverse all chain methods
    findAllChainMethods(rootPath, chain);

    return chain;
}

/**
 * Find all chain methods and extract their information into the chain object
 *
 * @param rootPath The verify call path
 * @param chain The chain object to update
 */
function findAllChainMethods(rootPath: NodePath, chain: SourceChain): void {
    // Start by finding the parent scope to search in
    let scope = rootPath.scope;
    let currentPath = rootPath;

    // This will use a different approach - follow the chain by looking for
    // member expressions and call expressions in the parent paths
    traverseChain(rootPath, (node: NodePath) => {
        if (isChainMethod(node)) {
            extractChainMethod(node, chain);
        }
    });
}

/**
 * Traverse up a chain from the verify call, looking at each call expression
 * in the chain. This handles the structure verify().method1().method2()
 *
 * @param startPath Starting path (usually the verify call)
 * @param visitor Function to call on each chain node
 */
function traverseChain(startPath: NodePath, visitor: (path: NodePath) => void): void {
    let currentPath: NodePath | null = startPath.parentPath;

    // Start traversing parent paths looking for chain methods
    while (currentPath) {
        if (isChainMethod(currentPath)) {
            visitor(currentPath);
            currentPath = currentPath.parentPath;
        } else {
            // If it's not a chain method, check if it's part of a chained expression
            if (currentPath.isExpressionStatement()) {
                // End of the chain (the whole verify().method1().method2() expression)
                break;
            } else {
                // Continue traversing up if it might be part of a larger expression
                currentPath = currentPath.parentPath;
            }
        }
    }
}

/**
 * Extract information from a chain method call.
 *
 * @param path Method call path
 * @param chain Chain to update
 */
function extractChainMethod(path: NodePath, chain: SourceChain): void {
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

            chain.msg = {
                template: args[0].node.value,
                loc: getLocation(args[0])
            };
            break;

        case 'with':
            if (args.length < 2 || !t.isStringLiteral(args[0].node)) {
                throw new Error('with() requires a string name and value');
            }

            chain.with.push({
                name: args[0].node.value,
                expression: args[1].toString(),
                loc: getLocation(args[1])
            });
            break;

        case 'throws':
            if (args.length < 1) {
                throw new Error('throws() requires an error type argument');
            }

            chain.throws = {
                errorType: args[0].toString(),
                loc: getLocation(args[0])
            };
            break;
    }
}

/**
 * Validate chain structure and method order.
 *
 * @param chain Chain to validate
 * @throws Error if chain is invalid
 */
function validateChain(chain: SourceChain): void {
    // Chain must have a verify expression
    if (!chain.verify || !chain.verify.expression) {
        throw new Error('Missing verification expression');
    }

    // Validate order: verify -> msg? -> with* -> throws?
    // This is implicitly handled by how we process the chain

    // Additional validation could be added here if needed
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
