/**
 * Test helper utilities for creating ExprNode objects with required metadata.
 */

import { ExprNode } from '@cmdr-dev/testy-core';

/**
 * Create an ExprNode with the required nodeType and meta properties.
 *
 * @param code The code string
 * @param parent The parent node ID or null for root
 * @param evalFn The evaluation function
 * @returns A complete ExprNode with nodeType and meta properties
 */
export function createExprNode(
    code: string,
    parent: number | null,
    evalFn: (ctx: any, res: Record<number, any>) => any
): ExprNode {
    // Determine node type and metadata based on the code
    let nodeType = 'Expression';
    const meta: ExprNode['meta'] = {};

    // Simple identifier (variable name)
    if (/^[a-zA-Z_$][a-zA-Z0-9_$]*$/.test(code)) {
        nodeType = 'Identifier';
    }
    // Numeric literal
    else if (/^[0-9]+(\.[0-9]+)?$/.test(code)) {
        nodeType = 'NumericLiteral';
    }
    // String literal
    else if (/^(['"]).*\1$/.test(code)) {
        nodeType = 'StringLiteral';
    }
    // Boolean literal
    else if (code === 'true' || code === 'false') {
        nodeType = 'BooleanLiteral';
    }
    // Null literal
    else if (code === 'null') {
        nodeType = 'NullLiteral';
    }
    // Member expression (obj.prop)
    else if (/\./.test(code) && !/[+\-*/%<>=!&|^]/.test(code)) {
        nodeType = 'MemberExpression';
        const parts = code.split('.');
        meta.property = parts[parts.length - 1];
        meta.computed = false;
    }
    // Function call
    else if (/\(.*\)$/.test(code) && !/[+\-*/%<>=!&|^]/.test(code)) {
        nodeType = 'CallExpression';
        meta.arguments = [];
    }
    // Binary expression
    else if (/[+\-*/%<>=!]/.test(code) && !/&&|\|\|/.test(code)) {
        nodeType = 'BinaryExpression';
        const match = code.match(/[+\-*/%<>=!]+/);
        if (match) {
            meta.operator = match[0];
        }
    }
    // Logical expression
    else if (/&&|\|\|/.test(code)) {
        nodeType = 'LogicalExpression';
        meta.operator = code.includes('&&') ? '&&' : '||';
    }

    return {
        code,
        parent,
        eval: evalFn,
        nodeType,
        meta
    };
}
