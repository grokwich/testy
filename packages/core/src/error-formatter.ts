import { VerifyConfig } from './types.js';

interface EvaluationStep {
    type: string;
    code: string;
    value: any;
}

interface WithExpression {
    name: string;
    expression: string;
    steps: EvaluationStep[];
}

interface VerificationResult {
    result: any;
    steps: EvaluationStep[];
    withResults: Record<string, {
        result: any;
        steps: EvaluationStep[];
    }>;
}

/**
 * Formats a value for display in error messages
 */
function formatValue(value: any): string {
    if (value === undefined) {
        return '(not evaluated)';
    }
    if (typeof value === 'string') {
        return `"${value}"`;
    }
    if (Array.isArray(value)) {
        return `[${value.map(v => formatValue(v)).join(', ')}]`;
    }
    if (value && typeof value === 'object') {
        const entries = Object.entries(value);
        if (entries.length === 0) return '{}';
        return `{ ${entries.map(([k, v]) => `${k}: ${formatValue(v)}`).join(', ')} }`;
    }
    return String(value);
}

/**
 * Formats evaluation steps into a numbered list
 */
function formatSteps(steps: EvaluationStep[]): string[] {
    return steps.map((step, i) => {
        const value = formatValue(step.value);
        const warning = step.value === false ? '  ⚠️' : '';
        return `${i + 1}. ${step.code} → ${value}${warning}`;
    });
}

/**
 * Formats verification error messages
 */
export function formatError(
    verifyName: string,
    result: VerificationResult,
    config: VerifyConfig,
    message?: string
): string {
    const lines: string[] = [];

    // Add failure message if provided
    if (message) {
        lines.push(`FAILED: "${message}"`);
        lines.push('');
    }

    // Add main expression evaluation
    lines.push(`${verifyName}(${config.expression})`);
    lines.push(...formatSteps(result.steps));
    lines.push('');

    // Add with expressions if present
    if (result.withResults) {
        Object.entries(result.withResults).forEach(([name, withResult]) => {
            lines.push(`with("${name}", ${withResult.steps[0].code})`);
            lines.push(...formatSteps(withResult.steps));
            lines.push('');
        });
    }

    return lines.join('\n');
}
