/**
 * VerifyDLS parser for Testy verification DSL.
 *
 * This module is responsible for parsing/transforming the Babel AST to build the VerifyAST.
 */

import * as t from '@babel/types';
import { NodePath } from '@babel/traverse';
import { getLogger, LogLevel } from '@cmdr-dev/testy-shared';

// Module logger
const logger = getLogger('babel-plugin:dsl-parser');

// Define VerifyAST type locally to avoid module resolution issues
export interface VerifyAST {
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
 * Parse a verify() DSL call-chain into a VerifyAST structure.
 *
 * @param path Root path of the DSL call-chain (usually a CallExpression)
 * @returns VerifyAST structure or null if not a valid DSL expression
 */
export function parseVerifyDSL(path: NodePath): VerifyAST | null {
    try {
        // Verify we're starting with a valid verify call
        if (!isValidVerifyCall(path)) {
            logger.debug('Not a valid verify call');
            return null;
        }

        // Extract verifyAST
        const verifyAST = parseDSL(path);

        if (!verifyAST) {
            logger.debug('Failed to extract VerifyAST');
            return null;
        }

        // Debug logging
        logger.debug('Extracted verifyChain', { verifyAST });

        // Validate AST structure
        validateVerifyAST(verifyAST);

        return verifyAST;
    } catch (err: unknown) {
        const error = err instanceof Error ? err : new Error(String(err));
        logger.error(`Error parsing verify DSL: ${error.message}`);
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

    // Does this function start the DSL?
    // Either the function must be (testy) verify(), or an alias of verify(), such as assert() or testy().
    // WARN: For now we are hardcoding the possible names to verify, assert, testy, expect.
    // WARN: But we must generalize this to handle any verify() alias name!!
    if (callee.isIdentifier()) {
        // Handling imported verify functions is more complex and would need scope analysis
        // This is a simplified version
        const name = callee.node.name;
        return ['assert', 'testy', 'expect'].includes(name);
    }
    return false;
}

/**
 * Check if a path is a verification DSL method (.msg(), .with(), .throws()).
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
 * Extract a VerifyAST from a chain root path.
 *
 * @param rootPath Root path of the chain
 * @returns VerifyAST structure or null if invalid
 */
function parseDSL(rootPath: NodePath): VerifyAST | null {
    if (!rootPath.isCallExpression()) {
        return null;
    }

    // Get the verify expression
    const args = rootPath.get('arguments');
    if (!args.length) {
        throw new Error('Missing verification expression');
    }

    const verifyTarget = args[0];

    if (!verifyTarget) {
        throw new Error('Missing verification expression');
    }

    // Create basic VerifyAST instance with the verify expression
    const verifyAST: VerifyAST = {
        verify: {
            expression: verifyTarget.toString(),
            loc: getLocation(verifyTarget)
        },
        with: []
    };

    // Find and traverse all dsl methods, and enrich verifyAST.
    findAllDslMethods(rootPath, verifyAST);

    return verifyAST;
}

/**
 * Find all DSL methods and extract their information into the VerifyAST object.
 *
 * @param rootPath The verify call path
 * @param verifyAST The VerifyAST object to update
 */
function findAllDslMethods(rootPath: NodePath, verifyAST: VerifyAST): void {
    // Start by finding the parent scope to search in
    let scope = rootPath.scope;
    let currentPath = rootPath;

    // This will use a different approach - follow the call-chain by looking for
    // member expressions and call expressions in the parent paths
    traverseCallChain(rootPath, (node: NodePath) => {
        if (isDslMethod(node)) {
            parseDSLMethod(node, verifyAST);
        }
    });
}

/**
 * Traverse up a call-chain from the verify call, looking at each call expression
 * in the call-chain. This handles the structure verify().method1().method2()
 *
 * @param startPath Starting path (usually the verify call)
 * @param visitor Function to call on each chain node
 */
function traverseCallChain(startPath: NodePath, visitor: (path: NodePath) => void): void {
    let currentPath: NodePath | null = startPath.parentPath;

    // Start traversing parent paths looking for chain methods
    while (currentPath) {
        if (isDslMethod(currentPath)) {
            visitor(currentPath);
            currentPath = currentPath.parentPath;
        } else {
            // If it's not a chain method, check if it's part of a chained expression
            if (currentPath.isExpressionStatement()) {
                // End of the call.chain (the whole verify().method1().method2() expression)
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
 * @param verifyAST Chain to update
 */
function parseDSLMethod(path: NodePath, verifyAST: VerifyAST): void {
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

            verifyAST.msg = {
                template: args[0].node.value,
                loc: getLocation(args[0])
            };
            break;

        case 'with':
            if (args.length < 2 || !t.isStringLiteral(args[0].node)) {
                throw new Error('with() requires a string name and value');
            }

            verifyAST.with.push({
                name: args[0].node.value,
                expression: args[1].toString(),
                loc: getLocation(args[1])
            });
            break;

        case 'throws':
            if (args.length < 1) {
                throw new Error('throws() requires an error type argument');
            }

            verifyAST.throws = {
                errorType: args[0].toString(),
                loc: getLocation(args[0])
            };
            break;
    }
}

/**
 * Validate VerifyAST structure and method order.
 *
 * @param verifyAST VerifyAST to validate
 * @throws Error if AST is invalid
 */
function validateVerifyAST(verifyAST: VerifyAST): void {
    // call-chain must start with a verify() expression
    if (!verifyAST.verify || !verifyAST.verify.expression) {
        throw new Error('Missing verification expression');
    }

    // TODO:
    // Is any of this needed here?...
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
