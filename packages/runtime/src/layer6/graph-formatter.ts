/**
 * Graph-style formatter for Testy validation errors
 */

import type { Formatter, ValidationError } from '@cmdr-dev/testy-core';
import { colors, getLogger } from '@cmdr-dev/testy-shared';
import {
    formatMessageWithVariablesColored,
    formatStackTraceLocation,
    formatValue,
    formatDumpValue,
    formatContextValueColored,
    extractExpressionFromLocation,
    getCallName,
    isFalsy,
    findFailureNodes,
    isLiteralStep,
    uniqueDumpEntries
} from './format-utils.js';

interface ExpressionNode {
    expression: string;
    value: any;
    children: ExpressionNode[];
    isFailure: boolean;
    nodeId: number;
    /** Skipped by short-circuit evaluation (e.g. right side of a false &&) */
    notEvaluated?: boolean;
}

const logger = getLogger("runtime:graph-formatter")

/**
 * Graph-style formatter that provides visual tree representation of validation failures.
 */
export const GraphFormatter: Formatter = {
    format(error: ValidationError): string {
        const lines: string[] = [];
        const dumpSection: string[] = [];

        // Header with FAILED message - resolve and highlight template variables
        let header: string;
        if (error.failedTarget?.msg?.template) {
            // Use original template with #{variable} placeholders for proper coloring
            header = formatMessageWithVariablesColored(`FAILED: ${error.failedTarget.msg.template}`, error.context, colors);
        } else {
            // Fallback to resolved message when no template is available
            header = colors.red('FAILED: ') + error.message;
        }
        lines.push(header);

        // Stack trace - extract actual caller location from stack
        const stackTrace = formatStackTraceLocation(error);
        lines.push(stackTrace);
        lines.push('');

        // Main expression tree
        if (error.failedTarget?.testy?.code) {
            const functionName = getCallName(error);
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
            for (const [key, value] of Object.entries(error.context)) {
                const withCode = error.failedTarget?.with?.find(w => w.name === key)?.code ?? key;
                lines.push('');
                lines.push(`with("${key}", ${withCode}):`);
                lines.push(colors.gray(' └─ ') + formatContextValueColored(key, value, dumpSection, colors));
            }
        }

        // DUMP section if needed
        if (dumpSection.length > 0) {
            lines.push('');
            lines.push('DUMP:');
            lines.push(...uniqueDumpEntries(dumpSection));
        }

        const finalReport = lines.join('\n');
        logger.debug("*** Error Report (Graph):\n" + finalReport)

        return finalReport;
    }
};

/**
 * Build tree from real TestyScript node structures
 */
function buildTreeFromTestyScript(testyScript: any, results: Record<number, any>): ExpressionNode {
    const nodes = testyScript.testy.nodes;
    const nodeMap = new Map<number, ExpressionNode>();
    const failures = findFailureNodes(nodes, results);

    // Create all nodes first
    for (const [nodeIdStr, nodeData] of Object.entries(nodes)) {
        const nodeId = parseInt(nodeIdStr, 10);
        const [, loc] = nodeData as [number | null, [number, number] | null, unknown];

        const notEvaluated = !(nodeId in results);
        const value = results[nodeId];
        const expression = extractExpressionFromLocation(testyScript.testy.code, loc, nodeId);

        const node: ExpressionNode = {
            expression,
            value,
            children: [],
            isFailure: failures.has(nodeId),
            nodeId,
            notEvaluated
        };

        nodeMap.set(nodeId, node);
    }

    // Link children to parents
    for (const [nodeIdStr, nodeData] of Object.entries(nodes)) {
        const nodeId = parseInt(nodeIdStr, 10);
        const [parentId] = nodeData as [number | null, [number, number] | null, unknown];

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
 * Render the expression tree with proper hierarchical structure
 */
function renderExpressionTree(node: ExpressionNode, dumpSection: string[], depth: number): string[] {
    const lines: string[] = [];

    // Skip nodes with function values and the ctx parameter itself (its values are shown under with())
    if (typeof node.value === 'function' ||
        (node.expression === 'ctx' && typeof node.value === 'object' && node.value !== null)) {
        // Don't render this node, but render its children at the current depth
        for (let i = 0; i < node.children.length; i++) {
            const child = node.children[i];
            const childLines = renderExpressionTree(child, dumpSection, depth);
            lines.push(...childLines);
        }
        return lines;
    }

    // Calculate proper indentation based on depth
    const baseIndent = '    '; // Base indentation for first level
    const childIndent = '       '; // Additional indentation for each level
    const indent = baseIndent + childIndent.repeat(Math.max(0, depth - 1));

    // Literals (`0`, `"USD"`, `-1`) add nothing: their value is already in the code
    if (!node.notEvaluated && isLiteralStep(node.expression, node.value)) {
        return lines;
    }

    // Short-circuited operand: show it once, without its (also skipped) sub-expressions
    if (node.notEvaluated) {
        lines.push(indent + colors.gray('└─ ') + `${node.expression} ` + colors.gray('(not evaluated)'));
        return lines;
    }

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
