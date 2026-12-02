/**
 * Short-circuit evaluation: operands JavaScript would not evaluate are skipped,
 * and formatters report them as "(not evaluated)".
 */

import { beforeEach, describe, expect, it } from 'vitest';
import { overrideTestyConfig, resetConfig } from '@cmdr-dev/testy-shared';
import { DefaultFormatter, GraphFormatter } from '@cmdr-dev/testy-runtime';
import { expectTransformEvalToSucceed, expectTransformEvalToThrowValidationError } from './validation-testing.js';

describe('Short-circuit evaluation', () => {
    beforeEach(() => {
        resetConfig();
        overrideTestyConfig({ format: { colors: false } });
    });

    it('guards with && fail validation instead of crashing on null', () => {
        const error = expectTransformEvalToThrowValidationError(`
            const user = null;
            testy(user && user.name).msg("user needs a name");
        `);
        expect(error.message).toContain('user needs a name');
    });

    it('guards with && pass when the guarded value is present', () => {
        expectTransformEvalToSucceed(`
            const user = { name: "Ada" };
            testy(user && user.name);
        `);
    });

    it('|| skips the right side when the left side is truthy', () => {
        expectTransformEvalToSucceed(`
            const cached = true, loader = null;
            testy(cached || loader.load());
        `);
    });

    it('?? skips the right side when the left side is not nullish', () => {
        expectTransformEvalToSucceed(`
            const value = 0, fallback = null;
            testy((value ?? fallback.compute()) === 0);
        `);
    });

    it('a ? b : c evaluates only the taken branch', () => {
        expectTransformEvalToSucceed(`
            const config = null;
            testy(config ? config.enabled : true);
        `);
        expectTransformEvalToThrowValidationError(`
            const config = { enabled: false };
            testy(config ? config.enabled : missing.value);
        `);
    });

    it('formatters show skipped operands as not evaluated', () => {
        const error = expectTransformEvalToThrowValidationError(`
            const user = null;
            testy(user && user.name);
        `);

        const defaultOutput = DefaultFormatter.format(error);
        expect(defaultOutput).toContain('user.name → (not evaluated)');
        expect(defaultOutput).not.toContain('user.name → undefined');

        const graphOutput = GraphFormatter.format(error);
        expect(graphOutput).toContain('user.name (not evaluated)');
    });
});
