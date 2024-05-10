import { VerifyInput, VerificationError } from './types';

/**
 * Process a message template with context values
 */
function processTemplate(template: string, context: Record<string, any>): string {
    return template.replace(/#{([^}]+)}/g, (_, path) => {
        const parts = path.split('.');
        let value = context;
        for (const part of parts) {
            value = value?.[part];
            if (value === undefined) {
                return `<${path}:undefined>`;
            }
        }
        return String(value);
    });
}

/**
 * Execute a verification with the given input.
 */
export function _testy_verify(input: VerifyInput & { context?: Record<string, any> }): boolean {
    const { chain, evaluators, context = {} } = input;

    // Evaluate with expressions first
    for (const withValue of chain.withValues) {
        const withEval = evaluators.withExpressions.find(w => w.name === withValue.name);
        if (!withEval) {
            throw new VerificationError(`Missing evaluator for with expression: ${withValue.name}`);
        }

        const result = withEval.evaluate(context);
        context[withValue.name] = result;
    }

    // Evaluate main expression
    const result = evaluators.main(context);

    if (!result) {
        const message = chain.message?.template
            ? processTemplate(chain.message.template, context)
            : 'Verification failed';
        throw new VerificationError(message);
    }

    return true;
}
