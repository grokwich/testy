/**
 * Default formatter for Testy validation errors - simple, step-by-step format without colors
 */

import type { Formatter, ValidationError } from '@cmdr-dev/testy-core';
import {
    extractExpressionFromLocation,
    formatDumpValue,
    formatMessageWithVariables,
    formatStackTraceLocation,
    formatValue,
    isFalsy
} from './format-utils.js';
import { getLogger } from '@cmdr-dev/testy-shared';

interface ExpressionNode {
    expression: string;
    value: any;
    nodeId: number;
    isFailure: boolean;
    /** Skipped by short-circuit evaluation (e.g. right side of a false &&) */
    notEvaluated?: boolean;
}

const logger = getLogger("runtime:default-formatter")


/**
 * Default formatter that provides step-by-step representation of validation failures.
 * Uses a simple, numbered format that's easy to read and understand.
 * This formatter does not use colors, making it suitable for CI environments and logs.
 */
export const DefaultFormatter: Formatter = {
    format(error: ValidationError): string {
        const lines: string[] = [];
        const dumpSection: string[] = [];

        // Header with FAILED message - resolve template variables without colors
        const header = formatMessageWithVariables(`FAILED: ${error.message}`, error.context);
        lines.push(header);

        // Stack trace - extract actual caller location from stack
        const stackTrace = formatStackTraceLocation(error);
        lines.push(stackTrace);
        lines.push('');

        // Main expression steps
        if (error.failedTarget?.testy?.code) {
            const functionName = 'testy';
            const expression = error.failedTarget.testy.code;

            lines.push(`${functionName}(${expression}):`);

            // Build sequential steps from the node structure
            let steps: ExpressionNode[] = [];
            if (Object.keys(error.results).length > 0) {
                steps = buildStepsFromTestyScript(error.failedTarget, error.results);

                for (let i = 0; i < steps.length; i++) {
                    const step = steps[i];
                    const stepLine = formatStep(i + 1, step, dumpSection);
                    lines.push(stepLine);
                }
            } else {
                // Simple fallback when no results available
                lines.push('1. result → false ✗');
            }

            // For simple cases with no steps, add a failure indicator
            if (steps.length === 0 && error.results[1] === false) {
                lines.push('1. result → false ✗');
            }
        }

        // Context/with() sections - show both declared with() clauses and context variables
        if (error.failedTarget?.with && error.failedTarget.with.length > 0) {
            for (const withClause of error.failedTarget.with) {
                lines.push('');
                lines.push(`with("${withClause.name}", ${withClause.code}):`);

                // Show steps for this with clause if it has nodes
                if (withClause.nodes && Object.keys(withClause.nodes).length > 0) {
                    const contextSteps = buildStepsFromNodes(withClause.code, withClause.nodes, error.results);
                    for (let i = 0; i < contextSteps.length; i++) {
                        const step = contextSteps[i];
                        const stepLine = formatStep(i + 1, step, dumpSection);
                        lines.push(stepLine);
                    }
                } else {
                    // Fallback for simple context values
                    const value = error.context[withClause.name];
                    const stepLine = formatSimpleContextStep(1, value, dumpSection);
                    lines.push(stepLine);
                }
            }
        }

        // Also show context variables that weren't explicitly declared in with() clauses
        for (const [key, value] of Object.entries(error.context)) {
            // Skip if this context variable was already shown in a with() clause
            if (error.failedTarget?.with?.some(w => w.name === key)) {
                continue;
            }

            lines.push('');
            lines.push(`with("${key}", ${key}):`);

            const valueInfo = formatValue(value);
            if (valueInfo.shouldDump) {
                dumpSection.push(formatDumpValue(key, value));
            }

            lines.push(`1. ${valueInfo.formatted}`);
        }

        // DUMP section if needed
        if (dumpSection.length > 0) {
            lines.push('');
            lines.push('DUMP:');
            lines.push(...dumpSection);
        }

        const finalReport = lines.join('\n');
        logger.debug("*** Error Report (Default):\n" + finalReport)

        return finalReport;
    }
};

/**
 * Build sequential steps from TestyScript node structures
 */
function buildStepsFromTestyScript(testyScript: any, results: Record<number, any>): ExpressionNode[] {
    return buildStepsFromNodes(testyScript.testy.code, testyScript.testy.nodes, results);
}

/**
 * Build sequential steps from node structures
 */
function buildStepsFromNodes(sourceCode: string, nodes: Record<string, any>, results: Record<number, any>): ExpressionNode[] {
    const steps: ExpressionNode[] = [];

    // Sort nodes by ID to process in order
    const sortedNodeIds = Object.keys(nodes)
        .map(id => parseInt(id, 10))
        .sort((a, b) => a - b);

    // Find root node and always add it as step 1
    const rootNodeId = sortedNodeIds.find(id => nodes[id][0] === null);
    if (rootNodeId !== undefined) {
        const rootValue = results[rootNodeId];
        // For root nodes, use the full source code as the expression since they often have null locations
        const rootExpression = sourceCode;

        steps.push({
            expression: rootExpression,
            value: rootValue,
            nodeId: rootNodeId,
            isFailure: isFalsy(rootValue)
        });
    }

    // Add child nodes, filtering out literals and ctx objects
    for (const nodeId of sortedNodeIds) {
        const nodeData = nodes[nodeId];
        const [parentId, loc] = nodeData as [number | null, [number, number] | null, unknown];

        // Skip root nodes (already handled above)
        if (parentId === null) {
            continue;
        }

        const expression = extractExpressionFromLocation(sourceCode, loc, nodeId);

        // Short-circuited operands: show the skipped operand once, omit its sub-expressions
        if (!(nodeId in results)) {
            if (parentId in results) {
                steps.push({ expression, value: undefined, nodeId, isFailure: false, notEvaluated: true });
            }
            continue;
        }

        const value = results[nodeId];

        // Filter out literal steps (where expression matches value)
        if (isLiteralStep(expression, value)) {
            continue;
        }

        // Filter out ctx object steps
        if (expression === 'ctx' && typeof value === 'object') {
            continue;
        }

        // Filter out function value steps (similar to how we skip literals and ctx values)
        if (typeof value === 'function') {
            continue;
        }

        const step: ExpressionNode = {
            expression,
            value,
            nodeId,
            isFailure: isFalsy(value)
        };

        steps.push(step);
    }

    return steps;
}

/**
 * Check if a step is a literal (expression matches the value)
 */
function isLiteralStep(expression: string, value: any): boolean {
    if (!expression) return false;

    // Handle string literals with quotes
    if (typeof value === 'string') {
        return expression === `"${value}"` || expression === `'${value}'`;
    }

    // Handle other literals
    return expression === String(value);
}

/**
 * Format a single step
 */
function formatStep(stepNumber: number, step: ExpressionNode, dumpSection: string[]): string {
    if (step.notEvaluated) {
        return `${stepNumber}. ${step.expression} → (not evaluated)`;
    }

    const valueInfo = formatValue(step.value);

    if (valueInfo.shouldDump) {
        const varName = step.expression.split('.').pop() || 'value';
        dumpSection.push(formatDumpValue(varName, step.value));
    }

    const failureIndicator = step.isFailure ? ' ✗' : '';
    return `${stepNumber}. ${step.expression} → ${valueInfo.formatted}${failureIndicator}`;
}

/**
 * Format a simple context step (fallback when no node structure available)
 */
function formatSimpleContextStep(stepNumber: number, value: any, dumpSection: string[]): string {
    const valueInfo = formatValue(value);

    if (valueInfo.shouldDump) {
        dumpSection.push(formatDumpValue('value', value));
    }

    return `${stepNumber}. ${valueInfo.formatted}`;
}
