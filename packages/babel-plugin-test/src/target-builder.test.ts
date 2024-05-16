/**
 * Tests for the VerifyTarget builder.
 */

import { parse } from '@babel/parser';
import traverse from '@babel/traverse';
import * as t from '@babel/types';
import { VerifyTarget } from '@cmdr-dev/testy-core';
import { describe, expect, it } from 'vitest';
import { parseVerifyDSL } from '../../babel-plugin/src/dsl-parser.js';
import { buildExpressionNodes } from '../../babel-plugin/src/expr-generator.js';
import { buildVerifyTarget } from '../../babel-plugin/src/target-builder.js';
import { getLogger } from '../../shared/src/index.js';

// Module logger
const logger = getLogger('test:verify-builder');


// Add type declaration to make traverse callable
type TraverseFn = (ast: any, visitors: any) => void;

/**
 * Parse a javascript source code snippet into a Babel-AST and find the first CallExpression.
 *
 * @param code Code snippet to parse
 * @returns The first CallExpression found
 */
function parseCode(code: string): t.CallExpression {
    const ast = parse(code, {
        sourceType: 'module',
        plugins: ['typescript'],
    });

    let callExpr: t.CallExpression | null = null;

    // Use explicit type casting to fix TypeScript error
    (traverse as unknown as TraverseFn)(ast, {
        CallExpression(path: any) {
            if (!callExpr) {
                callExpr = path.node as t.CallExpression;
                path.stop();
            }
        },
    });

    if (!callExpr) {
        throw new Error('No CallExpression found in code');
    }

    return callExpr;
}

/**
 * Create a simple mock NodePath for a node.
 *
 * @param node Babel-AST node
 * @returns Mock NodePath
 */
function createMockPath(node: t.Node): any {
    // Basic mock of NodePath properties used by the VerifyDLS parser
    const mockPath: any = {
        node,
        isCallExpression: () => node.type === 'CallExpression',
        get: (prop: string) => {
            if (prop === 'callee' && node.type === 'CallExpression') {
                return createMockPath((node as t.CallExpression).callee);
            }
            if (prop === 'arguments' && node.type === 'CallExpression') {
                return (node as t.CallExpression).arguments.map(arg => createMockPath(arg));
            }
            if (prop === 'property' && node.type === 'MemberExpression') {
                return createMockPath((node as t.MemberExpression).property);
            }
            if (prop === 'object' && node.type === 'MemberExpression') {
                return createMockPath((node as t.MemberExpression).object);
            }
            return null;
        },
        toString: () => {
            if (node.type === 'StringLiteral') {
                return JSON.stringify((node as t.StringLiteral).value);
            }
            if (node.type === 'Identifier') {
                return (node as t.Identifier).name;
            }
            if (node.type === 'BinaryExpression') {
                return `${createMockPath((node as t.BinaryExpression).left).toString()} ${(node as t.BinaryExpression).operator} ${createMockPath((node as t.BinaryExpression).right).toString()}`;
            }
            return 'unknown';
        },
        isIdentifier: () => node.type === 'Identifier',
        isMemberExpression: () => node.type === 'MemberExpression',
        isStringLiteral: () => node.type === 'StringLiteral',
        isBinaryExpression: () => node.type === 'BinaryExpression',
        parentPath: null,
        stop: () => {},
    };

    return mockPath;
}

/**
 * Process a code snippet through the entire transformation pipeline.
 *
 * @param code Code snippet to process
 * @returns The generated VerifyTarget
 */
function processCode(code: string): VerifyTarget | null {
    try {
        // Parse javascript source code into Babel-sAST
        const callExpr = parseCode(code);

        // Create mock NodePath
        const mockPath = createMockPath(callExpr);

        // Parse verify DSL
        const verifyAST = parseVerifyDSL(mockPath);

        if (!verifyAST) {
            throw new Error('Failed to parse verify DSL');
        }

        // Generate expression nodes for the main verification expression
        const { nodes: verifyNodes } = buildExpressionNodes(verifyAST.verify.expression);

        // Generate expression nodes for with expressions
        const withNodes = verifyAST.with.map(w => {
            const { nodes } = buildExpressionNodes(w.expression);
            return nodes;
        });

        // Generate verify expression with all nodes
        return buildVerifyTarget(verifyAST, verifyNodes, withNodes, true);
    } catch (error) {
        logger.error('Error processing code:', { error });
        return null;
    }
}

describe('VerifyTarget Builder', () => {
    it('should process a basic verification', () => {
        const code = 'verify(x > 5)';
        const expr = processCode(code);

        expect(expr).not.toBeNull();
        expect(expr?.verify.code).toBe('x > 5');
        expect(expr?.with).toHaveLength(0);
        expect(expr?.msg).toBeUndefined();
        expect(expr?.throws).toBeUndefined();
    });

    it('should process a verification with message', () => {
        const code = 'verify(x > 5).msg("Value must be greater than 5")';
        const expr = processCode(code);

        expect(expr).not.toBeNull();
        expect(expr?.verify.code).toBe('x > 5');
        expect(expr?.with).toHaveLength(0);
        expect(expr?.msg).toBeDefined();
        expect(expr?.msg?.template).toBe('Value must be greater than 5');
    });

    it('should process a verification with context', () => {
        const code = 'verify(x > 5).with("value", x)';
        const expr = processCode(code);

        expect(expr).not.toBeNull();
        expect(expr?.verify.code).toBe('x > 5');
        expect(expr?.with).toHaveLength(1);
        expect(expr?.with[0].name).toBe('value');
        expect(expr?.with[0].code).toBe('x');
    });

    it('should process a complete verification DSL', () => {
        const code = 'verify(x > 5).msg("Value #{value} must be greater than #{min}").with("value", x).with("min", 5)';
        const expr = processCode(code);

        expect(expr).not.toBeNull();
        expect(expr?.verify.code).toBe('x > 5');
        expect(expr?.with).toHaveLength(2);
        expect(expr?.msg).toBeDefined();
        expect(expr?.msg?.template).toBe('Value #{value} must be greater than #{min}');
        expect(expr?.with[0].name).toBe('value');
        expect(expr?.with[0].code).toBe('x');
        expect(expr?.with[1].name).toBe('min');
        expect(expr?.with[1].code).toBe('5');
    });

    it('should process a verification with throws', () => {
        const code = 'verify(validateEmail("invalid")).throws(ValidationError)';
        const expr = processCode(code);

        expect(expr).not.toBeNull();
        expect(expr?.throws).toBeDefined();
        expect(expr?.throws?.errorType).toBe('ValidationError');
    });

    // Test node structure
    it('should create expression nodes with parent references', () => {
        const code = 'verify(x > 5)';
        const expr = processCode(code);

        expect(expr).not.toBeNull();

        // Get the nodes
        const nodes = expr?.verify.nodes || {};

        // Should have at least 3 nodes (x, 5, x > 5)
        expect(Object.keys(nodes).length).toBeGreaterThanOrEqual(3);

        // Find the root node
        const rootNode = Object.values(nodes).find(node => {
            const typedNode = node as { parent: number | null };
            return typedNode.parent === null;
        });
        expect(rootNode).toBeDefined();
        expect((rootNode as { code: string }).code).toBe('x > 5');

        // Find child nodes
        const childNodes = Object.values(nodes).filter(node => {
            const typedNode = node as { parent: number | null };
            return typedNode.parent !== null;
        });
        expect(childNodes.length).toBeGreaterThanOrEqual(2);
    });
});
