import { VerifyConfig, EvaluationStep, VerificationResult } from './types.js';
import chalk from 'chalk';

// Color scheme
const colors = {
    error: chalk.red,
    warning: chalk.yellow,
    success: chalk.green,
    header: chalk.bold.blue,
    code: chalk.cyan,
    value: chalk.magenta,
    arrow: chalk.gray
};

/**
 * Formats a value for display in error messages
 */
function formatValue(value: any, isResult = false): string {
    const format = (val: string) => isResult ? colors.value(val) : val;

    if (value === undefined) {
        return format('(not evaluated)');
    }
    if (typeof value === 'string') {
        return format(`"${value}"`);
    }
    if (Array.isArray(value)) {
        return format(`[${value.map(v => formatValue(v)).join(', ')}]`);
    }
    if (value && typeof value === 'object') {
        const entries = Object.entries(value);
        if (entries.length === 0) return format('{}');
        return format(`{ ${entries.map(([k, v]) => `${k}: ${formatValue(v)}`).join(', ')} }`);
    }
    return format(String(value));
}

/**
 * Formats evaluation steps into a numbered list
 */
function formatSteps(steps: EvaluationStep[]): string[] {
    return steps.map((step, i) => {
        const value = formatValue(step.value, true);
        const warning = step.value === false ? colors.warning('  ⚠️') : '';
        return `${i + 1}. ${colors.code(step.code)} ${colors.arrow('→')} ${value}${warning}`;
    });
}

/**
 * Interpolate template variables in a message string
 */
function interpolateMessage(message: string, context: Record<string, any>): string {
    // Replace #{variable} with context values
    return message.replace(/#{(\w+)}/g, (_, name) => {
        if (!(name in context)) {
            return `#{${name}}`;  // Keep original if not found
        }
        return formatValue(context[name]);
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

    // Build context from with results
    const context: Record<string, any> = {};
    if (result.withResults) {
        Object.entries(result.withResults).forEach(([name, withResult]) => {
            context[name] = withResult.result;
        });
    }

    // Add failure message if provided
    if (message) {
        const interpolated = interpolateMessage(message, context);
        lines.push(colors.error(`FAILED: "${interpolated}"`));
        lines.push('');
    }

    // Add main expression evaluation
    lines.push(colors.header(`${verifyName}(${config.expression})`));
    lines.push(...formatSteps(result.steps));
    lines.push('');

    // Add evaluation steps if provided
    if (result.evaluationSteps) {
        lines.push(colors.header('Evaluation Steps:'));
        lines.push(colors.code(result.evaluationSteps));
        lines.push('');
    }

    // Add with expressions if present
    if (result.withResults) {
        Object.entries(result.withResults).forEach(([name, withResult]) => {
            lines.push(colors.header(`with("${name}", ${withResult.steps[0].code})`));
            lines.push(...formatSteps(withResult.steps));
            lines.push('');
        });
    }

    // Add debug info
    lines.push(colors.header('Debug Info:'));
    lines.push(colors.code(`Value: ${formatValue(result.result)}`));
    lines.push(colors.code(`Context: ${formatValue(context)}`));
    lines.push('');

    // Add with expressions if present
    if (result.withResults) {
        Object.entries(result.withResults).forEach(([name, withResult]) => {
            lines.push(colors.header(`with("${name}", ${withResult.steps[0].code})`));
            lines.push(...formatSteps(withResult.steps));
            lines.push('');
        });
    }

    return lines.join('\n');
}
