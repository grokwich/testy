/**
 * Regression tests for transform/runtime bugs fixed during the 2026-12 cleanup.
 */

import { DefaultFormatter } from '@grokwich/testy-runtime';
import { describe, expect, it } from 'vitest';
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

    it('evaluates template, RegExp and BigInt literals', () => {
        expectTransformEvalToSucceed(`
            const name = "Ada", s = "abc", big = 5n;
            testy(\`hi \${name}\` === "hi Ada" && /B+/i.test(s) && big > 2n);
        `);
        expectTransformEvalToThrowValidationError(`
            const name = "Bob";
            testy(\`hi \${name}\` === "hi Ada");
        `);
    });

    it('supports ctx as a value: computed access, bare ctx and ctx => ctx', () => {
        expectTransformEvalToSucceed(`
            const key = "a";
            testy(ctx => ctx[key] > 1).with("a", 2);
        `);
        expectTransformEvalToSucceed(`
            testy(ctx => true && ctx).with("a", 1);
        `);
        expectTransformEvalToSucceed(`
            testy(ctx => ctx).with("a", 1);
        `);
    });

    it('keeps `this` for method calls on ctx values and computed methods', () => {
        expectTransformEvalToSucceed(`
            const ids = new Set([1]);
            testy(ctx => ctx.ids.has(1)).with("ids", ids);
        `);
        expectTransformEvalToSucceed(`
            const ids = new Set([1]), method = "has";
            testy(ids[method](1));
        `);
    });

    it('formats objects inside arrays in the DUMP section', () => {
        const error = expectTransformEvalToThrowValidationError(`
            const order = { items: [{ sku: "A1" }, 2] };
            testy(order.items.length > 5).with("order", order);
        `);
        const output = DefaultFormatter.format(error);
        expect(output).not.toContain('[object Object]');
        expect(output).toContain('{"sku":"A1"}');
    });
});
