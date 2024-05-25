/**
 * Utility functions for the Testy validation system.
 */

/**
 * Safely access a property on an object, throwing a detailed error if the object is null or undefined.
 * @param obj The object to access
 * @param prop The property name to access
 * @param objName The name of the object (for error messages)
 * @returns The property value
 * @throws Error if the object is null or undefined
 */
export function propAccess(obj: any, prop: string, objName: string): any {
    if (obj === null || obj === undefined) {
        throw new Error(`Cannot access property '${prop}' of ${objName} (${obj})`);
    }
    return obj[prop];
}

/**
 * Format a message template by replacing placeholders with values from context.
 * @param template Message template with #{var} placeholders
 * @param context Context object with values
 * @returns Formatted message
 */
export function formatMessage(template: string, context: Record<string, any>): string {
    return template.replace(/#{([^}]+)}/g, (_, name) => {
        const value = context[name];
        return value !== undefined ? String(value) : `<${name}>`;
    });
}

/**
 * Format a value for display in error messages.
 * @param value The value to format
 * @returns Formatted string representation
 */
export function formatValue(value: any): string {
    if (value === undefined) {
        return "undefined";
    }

    if (value === null) {
        return "null";
    }

    if (typeof value === "string") {
        return `"${value}"`;
    }

    if (typeof value === "object") {
        try {
            return JSON.stringify(value);
        } catch (e) {
            return String(value);
        }
    }

    return String(value);
}

/**
 * Build evaluation steps for error reporting.
 * @param results Evaluation results
 * @param nodes Expression nodes
 * @returns Array of evaluation steps
 */
export function buildEvaluationSteps(results: Record<number, any>, nodes: Record<number, { code: string }>): Array<{
    nodeId: string;
    code: string;
    value?: any;
    error?: string;
}> {
    return Object.entries(results)
        .sort(([a], [b]) => Number(a) - Number(b))
        .map(([nodeId, value]) => ({
            nodeId,
            code: nodes[Number(nodeId)].code,
            value
        }));
}

/**
 * Find the root node in a collection of expression nodes.
 * @param nodes Expression nodes
 * @returns ID of the root node or null if not found
 */
export function findRootNode(nodes: Record<number, { parent: number | null }>): number | null {
    const rootEntry = Object.entries(nodes).find(([_, node]) => node.parent === null);
    return rootEntry ? Number(rootEntry[0]) : null;
}

/**
 * Extract variable names from a message template.
 * @param template Message template with #{var} placeholders
 * @returns Array of variable names
 */
export function extractTemplateVars(template: string): string[] {
    const vars = new Set<string>();
    const regex = /#{([^}]+)}/g;
    let match;

    while ((match = regex.exec(template)) !== null) {
        vars.add(match[1]);
    }

    return Array.from(vars);
}

/**
 * Get a value from context, throwing an error if not found.
 * For context arrow functions, all variables should be available in the context.
 * For regular expressions, we should generate direct property access instead of using this function.
 *
 * @param context The context object to check
 * @param varName The variable name to look up
 * @returns The value from context
 * @throws Error if the variable is not found in context
 */
export function resolve(context: Record<string, any>, varName: string): any {
    if (context[varName] !== undefined) {
        return context[varName];
    }

    throw new Error(`Variable '${varName}' not found in context. This may indicate a problem with the Testy transformation.`);
}
