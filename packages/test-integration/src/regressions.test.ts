/**
 * Regression tests for transform/runtime bugs fixed during the 2026-12 cleanup.
 */

import { describe, it } from 'vitest';
import { expectTransformEvalToSucceed, expectTransformEvalToThrowValidationError } from './validation-testing.js';

describe('Transform + runtime regressions', () => {
    it('keeps fractional numeric literals (1.5 is not truncated to 1)', () => {
        expectTransformEvalToThrowValidationError(`
            const x = 1.2;
            testy(x > 1.5);
        `);
        expectTransformEvalToSucceed(`
            const x = 1.6;
            testy(x > 1.5);
        `);
    });

    it('evaluates multi-level ctx member chains (ctx.u.age, not ctx.age)', () => {
        expectTransformEvalToSucceed(`
            const user = { age: 20 };
            testy(ctx => ctx.u.age >= 18).with("u", user);
        `);
        expectTransformEvalToThrowValidationError(`
            const user = { age: 10 };
            testy(ctx => ctx.u.age >= 18).with("u", user);
        `);
    });

    it('reads bare identifiers inside ctx arrows from lexical scope, not from ctx', () => {
        expectTransformEvalToSucceed(`
            const limit = 5;
            testy(ctx => ctx.a > limit).with("a", 9);
        `);
        expectTransformEvalToThrowValidationError(`
            const limit = 50;
            testy(ctx => ctx.a > limit).with("a", 9);
        `);
    });

    it('replaces only the testy chain inside callbacks, not the enclosing statement', () => {
        // Previously the whole `items.forEach(...)` statement was replaced, dropping the loop
        expectTransformEvalToSucceed(`
            const items = [1, 2, 3];
            items.forEach(i => testy(i > 0).msg("item must be positive"));
        `);
        expectTransformEvalToThrowValidationError(`
            const items = [1, -2, 3];
            items.forEach(i => testy(i > 0).msg("item must be positive"));
        `);
    });

    it('does not reject with() names that are substrings of other with() code', () => {
        // Previously "user.age".includes("a") made this a false "defined later" error,
        // which the plugin then replaced with an always-passing placeholder.
        expectTransformEvalToThrowValidationError(`
            const user = { age: 0 };
            testy(ctx => ctx.age > 1).with("age", user.age).with("a", 1);
        `);
    });
});
