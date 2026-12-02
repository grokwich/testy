/**
 * Shared formatting utilities for Testy error formatters
 */

import type { ValidationError } from '@grokwich/testy-core';
import { extractTestyCallLocation } from './stack-trace-utils.js';

export interface ValueInfo {
    formatted: string;
    shouldDump: boolean;
    original: any;
}

/**
 * Format message with template variable resolution (without colors)
 */
export function formatMessageWithVariables(message: string, context: Record<string, any>): string {
    // Split on "FAILED: " to handle prefix separately
    const failedMatch = message.match(/^(FAILED: )(.*)$/);
    if (!failedMatch) {
        return message; // Fallback if format is unexpected
    }

    const [, prefix, messageBody] = failedMatch;

    // Process #{variable} placeholders in the message body
    const formattedBody = messageBody.replace(/#\{([^}]+)\}/g, (match, varName) => {
        // Check if variable exists in context
        if (Object.hasOwn(context, varName)) {
            // Resolve with actual value
            const value = context[varName];
            return typeof value === 'string' ? value : String(value);
        } else {
            // Keep unresolved variables as-is
            return match;
        }
    });

    return prefix + formattedBody;
}

/**
 * Format message with template variable resolution and highlighting (with colors)
 */
export function formatMessageWithVariablesColored(message: string, context: Record<string, any>, colors: any): string {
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
        if (Object.hasOwn(context, varName)) {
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
 * Extract formatted stack trace location
 */
export function formatStackTraceLocation(error: ValidationError): string {
    return extractTestyCallLocation(error);
}

/**
 * Format a value for display in output
 */
export function formatValue(value: any): ValueInfo {
    if (value === null) {
        return { formatted: 'null', shouldDump: false, original: value };
    }

    if (value === undefined) {
        return { formatted: 'undefined', shouldDump: false, original: value };
    }

    if (typeof value === 'bigint') {
        return { formatted: `${value}n`, shouldDump: false, original: value };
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
 * Format one array item or object property value for the DUMP section.
 */
function formatDumpItem(val: any): string {
    if (typeof val === 'string') {
        return `"${val}"`;
    }
    if (typeof val === 'object' && val !== null) {
        try {
            return JSON.stringify(val, (_key, v) => typeof v === 'bigint' ? `${v}n` : v);
        } catch {
            // Circular structures and other unserializable values
            return formatValue(val).formatted;
        }
    }
    if (typeof val === 'bigint') {
        return `${val}n`;
    }
    return String(val);
}

/**
 * Format a value for the DUMP section
 */
export function formatDumpValue(name: string, value: any): string {
    const lines: string[] = [];

    if (Array.isArray(value)) {
        lines.push(`${name} = [`);
        for (const item of value) {
            lines.push(`  ${formatDumpItem(item)},`);
        }
        lines.push(']');
    } else if (typeof value === 'object' && value !== null) {
        lines.push(`${name} = {`);
        for (const [key, val] of Object.entries(value)) {
            lines.push(`  ${key}: ${formatDumpItem(val)},`);
        }
        lines.push('}');
    } else {
        const valStr = typeof value === 'string' ? `"${value}"` : String(value);
        lines.push(`${name} = ${valStr}`);
    }

    return lines.join('\n');
}

/**
 * Format context value line with colors
 */
export function formatContextValueColored(key: string, value: any, dumpSection: string[], colors: any): string {
    const valueInfo = formatValue(value);
    if (valueInfo.shouldDump) {
        dumpSection.push(formatDumpValue(key, value));
    }
    return `${key} = ${colors.yellow(valueInfo.formatted)}`;
}

/**
 * Check if a value is considered falsy for failure detection
 */
export function isFalsy(value: any): boolean {
    return value === false || value === null || value === undefined || value === 0 || value === '';
}

/**
 * Node ids to mark as failures: the falsy root, and each falsy sub-expression whose value
 * caused its parent to fail. A `false` comparison under a failing `&&` is marked, and so is a
 * `null` operand that a failing `&&` returned; an incidental `0` in `count === 0` is not.
 */
export function findFailureNodes(
    nodes: Record<string | number, [number | null, ...unknown[]]>,
    results: Record<number, any>
): Set<number> {
    const failures = new Set<number>();
    const children = new Map<number | null, number[]>();
    for (const [idStr, [parentId]] of Object.entries(nodes)) {
        const list = children.get(parentId) ?? [];
        list.push(Number(idStr));
        children.set(parentId, list);
    }
    const visit = (id: number, parentFailed: boolean, parentValue: any): void => {
        const evaluated = id in results;
        const value = results[id];
        const failed = evaluated && parentFailed && isFalsy(value) &&
            (value === false || Object.is(value, parentValue));
        if (failed) failures.add(id);
        for (const child of children.get(id) ?? []) {
            visit(child, failed, value);
        }
    };
    for (const root of children.get(null) ?? []) {
        // A root has no parent: it fails whenever it is falsy
        const value = results[root];
        if (root in results && isFalsy(value)) failures.add(root);
        for (const child of children.get(root) ?? []) {
            visit(child, failures.has(root), value);
        }
    }
    return failures;
}

/**
 * Check if array has complex elements that should trigger dump
 */
export function hasComplexElements(arr: any[]): boolean {
    return arr.some(item =>
        typeof item === 'object' ||
        (typeof item === 'string' && item.length > 20)
    );
}

/**
 * Calculate object nesting depth
 */
export function getObjectDepth(obj: any): number {
    if (typeof obj !== 'object' || obj === null) return 0;

    let maxDepth = 1;
    for (const value of Object.values(obj)) {
        if (typeof value === 'object' && value !== null) {
            maxDepth = Math.max(maxDepth, 1 + getObjectDepth(value));
        }
    }
    return maxDepth;
}

/**
 * Extract expression text from source location
 */
export function extractExpressionFromLocation(sourceCode: string, loc: [number, number] | null, nodeId: number): string {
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
 * Name of the Testy instance that made the failed call (`assert`, `testy`, a createTesty() name),
 * for the report header. Calls compiled without an instance reference fall back to `testy`.
 */
export function getCallName(error: { failedTarget?: any }): string {
    const name = error.failedTarget?.instance?.config?.name;
    return typeof name === 'string' && name !== '' ? name : 'testy';
}

/**
 * Whether a node is a literal whose value is already visible in its code (`0`, `"USD"`, `true`).
 */
export function isLiteralStep(expression: string, value: any): boolean {
    if (!expression) return false;

    // Handle string literals with quotes
    if (typeof value === 'string') {
        return expression === `"${value}"` || expression === `'${value}'`;
    }

    // Handle other literals
    return expression === String(value);
}

/**
 * Remove repeated DUMP entries (the same value reached through several sub-expressions).
 */
export function uniqueDumpEntries(dumpSection: string[]): string[] {
    return [...new Set(dumpSection)];
}
