import { describe, expect, it } from 'vitest';
import { transformSync } from '@babel/core';
import testyPlugin from './index.js';
import { resetBindingCache } from '../layer2/ast-finder.js';

function transform(body: string): string {
    resetBindingCache();
    return transformSync(`import { testy } from "testy";\n${body}`, {
        plugins: [testyPlugin],
        filename: 'input.js',
        configFile: false,
        babelrc: false
    })?.code ?? '';
}

describe('L5: usage errors fail the build', () => {
    it('rejects a message template variable without a matching with()', () => {
        expect(() => transform(`testy(x > 5).msg("x is #{x}");`)).toThrow(/\[testy\].*x/);
    });

    it('rejects a with() that references a later with()', () => {
        expect(() => transform(`testy(ctx => ctx.a > 0).with("a", ctx => ctx.b).with("b", 1);`))
            .toThrow(/defined later in the chain/);
    });

    it('rejects a Testy call with the wrong number of arguments', () => {
        expect(() => transform(`testy(x > 5, "message");`)).toThrow(/exactly one argument/);
        expect(() => transform(`testy();`)).toThrow(/exactly one argument/);
    });

    it('rejects a ctx arrow with a block body', () => {
        expect(() => transform(`testy(ctx => { return ctx.a; }).with("a", 1);`)).toThrow(/block body/);
    });

    it('rejects an arrow whose parameter is not named ctx', () => {
        expect(() => transform(`testy(c => c.a > 0).with("a", 1);`)).toThrow(/parameter named ctx.*"c"/);
        expect(() => transform(`testy(ctx => ctx.ok).with("ok", x => x);`)).toThrow(/parameter named ctx.*"x"/);
    });

    it('reports the source location in a code frame', () => {
        try {
            transform(`const x = 1;\ntesty(x > 5).msg("#{missing}");`);
            expect.unreachable('should have thrown');
        } catch (error) {
            expect((error as Error).message).toMatch(/input\.js/);
            expect((error as Error).message).toContain('testy(x > 5)');
        }
    });

    it('still transforms valid calls', () => {
        expect(transform(`testy(x > 5).msg("x is #{x}").with("x", x);`)).toContain('__testy_validate(');
    });
});
