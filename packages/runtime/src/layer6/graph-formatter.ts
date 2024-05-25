/**
 * Graph-style formatter for Testy validation errors
 */

import type { Formatter, ValidationError } from '@cmdr-dev/testy-core';
import { colors } from '@cmdr-dev/testy-shared';
import { extractTestyCallLocation } from './stack-trace-utils.js';

interface ExpressionNode {
    expression: string;
    value: any;
    children: ExpressionNode[];
    isFailure: boolean;
    nodeId: number;
}

interface ValueInfo {
    formatted: string;
    shouldDump: boolean;
    original: any;
}

/**
 * Graph-style formatter that provides visual tree representation of validation failures.
 */
export const GraphFormatter: Formatter = {
    format(error: ValidationError): string {
        const lines: string[] = [];
        const dumpSection: string[] = [];

        // Header with FAILED message - resolve and highlight template variables
        const header = formatMessageWithVariables(`FAILED: ${error.message}`, error.context);
        lines.push(header);

        // Stack trace - extract actual caller location from stack
        const stackTrace = extractTestyCallLocation(error);
        lines.push(stackTrace);
        lines.push('');

        // Main expression tree
        if (error.failedTarget?.testy?.code) {
            const functionName = 'testy';
            const expression = error.failedTarget.testy.code;

            // Add failure indicator directly to the function call
            const rootValue = error.results[1];
            const isRootFailure = isFalsy(rootValue);
            const failureIndicator = isRootFailure ? '  ' + colors.red('❌') : '';
            lines.push(colors.blue(functionName) + `(${expression})` + failureIndicator);

            // Build and render tree using real node structures
            if (Object.keys(error.results).length > 0) {
                const tree = buildTreeFromTestyScript(error.failedTarget, error.results);

                // Render only the children of the root (skip the redundant root expression)
                if (tree.children.length > 0) {
                    for (let i = 0; i < tree.children.length; i++) {
                        const child = tree.children[i];
                        const childLines = renderExpressionTree(child, dumpSection, 1);
                        lines.push(...childLines);
                    }
                } else {
                    // Fallback for simple expressions with no sub-expressions
                    lines.push('    ' + colors.gray('└─ ') + `result = ${colors.yellow(String(rootValue))}`);
                }
            } else {
                // Simple fallback when no results available
                lines.push('    ' + colors.gray('└─ ') + 'result = ' + colors.red('false'));
            }
        }

        // Context/with() sections
        if (Object.keys(error.context).length > 0) {
            lines.push('');
            for (const [key, value] of Object.entries(error.context)) {
                lines.push('');
                lines.push(`with("${key}", ${formatContextExpression(value)}):`);
                lines.push(colors.gray(' └─ ') + formatContextValue(key, value, dumpSection));
            }
        }

        // DUMP section if needed
        if (dumpSection.length > 0) {
            lines.push('');
            lines.push('DUMP:');
            lines.push(...dumpSection);
        }

        return lines.join('\n');
    }
};

/**
 * Format message with template variable highlighting and resolution
 */
function formatMessageWithVariables(message: string, context: Record<string, any>): string {
    // Split on "FAILED: " to handle prefix separately
    const failedMatch = message.match(/^(FAILED: )(.*)$/);
    if (!failedMatch) {
        return message; // Fallback if format is unexpected
    }

    const [, prefix, messageBody] = failedMatch;

    // Format the prefix in red
    const formattedPrefix = colors.red(prefix);

    // Process #{variable} placeholders in the message body
    const formattedBody = messageBody.replace(/#\{([^}]+)\}/g, (match, varName) => {
        // Check if variable exists in context
        if (context.hasOwnProperty(varName)) {
            // Resolve with actual value and highlight in yellow
            const value = context[varName];
            const formattedValue = typeof value === 'string' ? value : String(value);
            return colors.yellow(formattedValue);
        } else {
            // Highlight unresolved variables in yellow
            return colors.yellow(match);
        }
    });

    return formattedPrefix + formattedBody;
}

/**
 * Build tree from real TestyScript node structures
 */
function buildTreeFromTestyScript(testyScript: any, results: Record<number, any>): ExpressionNode {
    const nodes = testyScript.testy.nodes;
    const nodeMap = new Map<number, ExpressionNode>();

    // Create all nodes first
    for (const [nodeIdStr, nodeData] of Object.entries(nodes)) {
        const nodeId = parseInt(nodeIdStr, 10);
        const [parentId, loc, evaluator] = nodeData as [number | null, [number, number] | null, Function];

        const value = results[nodeId];
        const expression = extractExpressionFromLocation(testyScript.testy.code, loc, nodeId);

        const node: ExpressionNode = {
            expression,
            value,
            children: [],
            isFailure: isFalsy(value),
            nodeId
        };

        nodeMap.set(nodeId, node);
    }

    // Link children to parents
    for (const [nodeIdStr, nodeData] of Object.entries(nodes)) {
        const nodeId = parseInt(nodeIdStr, 10);
        const [parentId] = nodeData as [number | null, [number, number] | null, Function];

        if (parentId !== null) {
            const parent = nodeMap.get(parentId);
            const child = nodeMap.get(nodeId);
            if (parent && child) {
                parent.children.push(child);
            }
        }
    }

    // Return root node (nodeId 1, which should have parentId === null)
    const rootNode = nodeMap.get(1);
    if (!rootNode) {
        // Fallback if structure is unexpected
        return {
            expression: testyScript.testy.code,
            value: results[1] || false,
            children: [],
            isFailure: true,
            nodeId: 1
        };
    }

    return rootNode;
}

/**
 * Extract expression text from source location
 */
function extractExpressionFromLocation(sourceCode: string, loc: [number, number] | null, nodeId: number): string {
    if (!loc) {
        return `node_${nodeId}`; // Fallback for nodes without location info
    }

    const [start, length] = loc;
    if (start < 0 || start + length > sourceCode.length) {
        return `node_${nodeId}`; // Fallback for invalid locations
    }

    return sourceCode.substring(start, start + length);
}

/**
 * Render the expression tree with proper hierarchical structure
 */
function renderExpressionTree(node: ExpressionNode, dumpSection: string[], depth: number): string[] {
    const lines: string[] = [];

    // Calculate proper indentation based on depth
    const baseIndent = '    '; // Base indentation for first level
    const childIndent = '       '; // Additional indentation for each level
    const indent = baseIndent + childIndent.repeat(Math.max(0, depth - 1));

    // Format the node value
    const valueInfo = formatValue(node.value);
    if (valueInfo.shouldDump) {
        const varName = node.expression.split('.').pop() || 'value';
        dumpSection.push(formatDumpValue(varName, node.value));
    }

    // Build the line
    const connector = colors.gray('└─ ');
    const expression = `${node.expression} = `;
    const value = colors.yellow(valueInfo.formatted);
    const status = node.isFailure ? ' ' + colors.red('❌') : '';

    lines.push(indent + connector + expression + value + status);

    // Render children with increased depth for proper hierarchy
    for (let i = 0; i < node.children.length; i++) {
        const child = node.children[i];
        const childLines = renderExpressionTree(child, dumpSection, depth + 1);
        lines.push(...childLines);
    }

    return lines;
}

/**
 * Format a value for display in the tree
 */
function formatValue(value: any): ValueInfo {
    if (value === null) {
        return { formatted: 'null', shouldDump: false, original: value };
    }

    if (value === undefined) {
        return { formatted: 'undefined', shouldDump: false, original: value };
    }

    if (typeof value === 'string') {
        const truncated = value.length > 50 ? value.substring(0, 47) + '...' : value;
        return {
            formatted: `"${truncated}"`,
            shouldDump: value.length > 50,
            original: value
        };
    }

    if (typeof value === 'number' || typeof value === 'boolean') {
        return { formatted: String(value), shouldDump: false, original: value };
    }

    if (typeof value === 'function') {
        return { formatted: '[Function]', shouldDump: false, original: value };
    }

    if (Array.isArray(value)) {
        const truncated = value.length > 5 ? value.slice(0, 5) : value;
        const formatted = '[' + truncated.map(v => formatValue(v).formatted).join(', ') +
                         (value.length > 5 ? ', ...' : '') + ']';
        return {
            formatted,
            shouldDump: value.length > 5 || hasComplexElements(value),
            original: value
        };
    }

    if (typeof value === 'object') {
        const keys = Object.keys(value);
        const truncatedKeys = keys.slice(0, 3);
        const formatted = '{' + truncatedKeys.map(k => {
            const v = formatValue(value[k]).formatted;
            return `${k}: ${v}`;
        }).join(', ') + (keys.length > 3 ? ', ...' : '') + '}';

        return {
            formatted,
            shouldDump: keys.length > 3 || getObjectDepth(value) > 2,
            original: value
        };
    }

    return { formatted: String(value), shouldDump: false, original: value };
}

/**
 * Format a value for the DUMP section
 */
function formatDumpValue(name: string, value: any): string {
    const lines: string[] = [];

    if (Array.isArray(value)) {
        lines.push(`${name} = [`);
        for (const item of value) {
            const itemStr = typeof item === 'string' ? `"${item}"` : String(item);
            lines.push(`  ${itemStr},`);
        }
        lines.push(']');
    } else if (typeof value === 'object' && value !== null) {
        lines.push(`${name} = {`);
        for (const [key, val] of Object.entries(value)) {
            const valStr = typeof val === 'string' ? `"${val}"` :
                          typeof val === 'object' ? JSON.stringify(val) : String(val);
            lines.push(`  ${key}: ${valStr},`);
        }
        lines.push('}');
    } else {
        const valStr = typeof value === 'string' ? `"${value}"` : String(value);
        lines.push(`${name} = ${valStr}`);
    }

    return lines.join('\n');
}

/**
 * Format context expression (mock - would be more sophisticated)
 */
function formatContextExpression(value: any): string {
    if (typeof value === 'object' && value.constructor && value.constructor.name !== 'Object') {
        return `${value.constructor.name}()`;
    }
    return 'expression';
}

/**
 * Format context value line
 */
function formatContextValue(key: string, value: any, dumpSection: string[]): string {
    const valueInfo = formatValue(value);
    if (valueInfo.shouldDump) {
        dumpSection.push(formatDumpValue(key, value));
    }
    return `${key} = ${colors.yellow(valueInfo.formatted)}`;
}

/**
 * Check if a value is considered falsy for failure detection
 */
function isFalsy(value: any): boolean {
    return value === false || value === null || value === undefined || value === 0 || value === '';
}

/**
 * Check if array has complex elements that should trigger dump
 */
function hasComplexElements(arr: any[]): boolean {
    return arr.some(item =>
        typeof item === 'object' ||
        (typeof item === 'string' && item.length > 20)
    );
}

/**
 * Calculate object nesting depth
 */
function getObjectDepth(obj: any): number {
    if (typeof obj !== 'object' || obj === null) return 0;

    let maxDepth = 1;
    for (const value of Object.values(obj)) {
        if (typeof value === 'object' && value !== null) {
            maxDepth = Math.max(maxDepth, 1 + getObjectDepth(value));
        }
    }
    return maxDepth;
}
