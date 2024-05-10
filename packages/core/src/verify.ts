import { VerifyInput, VerificationError } from './types';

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
        throw new VerificationError(
            chain.message?.template ?? 'Verification failed'
        );
    }

    return true;
}
