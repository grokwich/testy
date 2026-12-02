/**
 * Runtime configuration is honored end to end: mode, per-instance enabled state,
 * custom reporters/formatters, and build-time erasure.
 */

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { transformSync } from '@babel/core';
import testyPlugin from '@grokwich/testy-babel-plugin';
import { createTesty, ValidationError } from '@grokwich/testy-core';
import { overrideTestyConfig, resetConfig, setTestyEnvironment } from '@grokwich/testy-shared';
import { __testy_validate } from '@grokwich/testy-runtime';

function transform(code: string): string {
    return transformSync(code, {
        plugins: [testyPlugin],
        filename: 'input.js',
        configFile: false,
        babelrc: false
    })?.code ?? '';
}

/** Transform, then run with the real createTesty/__testy_validate bound in place of the imports. */
function run(code: string, extra: Record<string, unknown> = {}): unknown {
    const body = transform(code).replace(/^import .*;$/gm, '');
    const names = ['createTesty', '__testy_validate', ...Object.keys(extra)];
    return new Function(...names, body)(createTesty, __testy_validate, ...Object.values(extra));
}

const FAILING = `
    import { createTesty } from '@grokwich/testy';
    const check = createTesty({ name: 'check', reporter, formatter });
    const x = 1;
    check(x > 5).msg("x must exceed 5");
`;

describe('Runtime configuration', () => {
    beforeEach(() => {
        resetConfig();
        overrideTestyConfig({ format: { colors: false } });
    });
    afterEach(() => {
        resetConfig();
        vi.restoreAllMocks();
    });

    it('fail-fast (default) throws the ValidationError', () => {
        expect(() => run(FAILING, { reporter: undefined, formatter: undefined })).toThrow(ValidationError);
    });

    it("report-fast logs the formatted failure and continues", () => {
        const log = vi.spyOn(console, 'error').mockImplementation(() => {});
        overrideTestyConfig({ mode: 'report-fast' });

        expect(() => run(FAILING, { reporter: undefined, formatter: undefined })).not.toThrow();
        expect(log).toHaveBeenCalledTimes(1);
        expect(String(log.mock.calls[0][0])).toContain('FAILED: x must exceed 5');
    });

    it('disabled mode skips the check', () => {
        overrideTestyConfig({ mode: 'disabled' });
        expect(() => run(FAILING, { reporter: undefined, formatter: undefined })).not.toThrow();
    });

    it('uses the instance reporter and formatter', () => {
        const reports: string[] = [];
        const reporter = { report: (formatted: string) => { reports.push(formatted); } };
        const formatter = { format: (error: ValidationError) => `custom: ${error.message}` };

        expect(() => run(FAILING, { reporter, formatter })).not.toThrow();
        expect(reports).toEqual(['custom: x must exceed 5']);
    });

    it("format.formatter selects the graph formatter for reported failures", () => {
        const reports: string[] = [];
        const reporter = { report: (formatted: string) => { reports.push(formatted); } };
        overrideTestyConfig({ format: { formatter: 'graph' } });

        run(FAILING, { reporter, formatter: undefined });
        expect(reports[0]).toContain('└─');
    });

    it('graph-formats failures with null with() values (no crash)', () => {
        const reports: string[] = [];
        const reporter = { report: (formatted: string) => { reports.push(formatted); } };
        overrideTestyConfig({ format: { formatter: 'graph' } });

        run(`
            import { createTesty } from '@grokwich/testy';
            const check = createTesty({ name: 'check', reporter });
            const order = null;
            check(order && order.id).with("order", order);
        `, { reporter });
        expect(reports[0]).toContain('order');
    });

    it('recognizes createTesty imported from @grokwich/testy-core', () => {
        expect(transform(`
            import { createTesty } from '@grokwich/testy-core';
            const check = createTesty();
            check(x > 5);
        `)).toContain('__testy_validate(');
    });

    it('applies environment changes made after the instance was created', () => {
        const code = `
            import { createTesty } from '@grokwich/testy';
            const testy = createTesty({ name: 'testy' });
            const x = 1;
            setEnv('production');      // production: testy is 'erased' -> skipped at runtime
            testy(x > 5);
        `;
        expect(() => run(code, { setEnv: setTestyEnvironment })).not.toThrow();
    });

    it("erases calls at build time when the build environment says 'erased'", () => {
        setTestyEnvironment('production');
        const out = transform(`
            import { assert, testy } from '@grokwich/testy';
            testy(x > 5).msg("dev-only check");
            assert(y > 0);
        `);
        expect(out).not.toContain('dev-only check');
        expect(out).not.toMatch(/testy\(x > 5\)/);
        expect(out.match(/__testy_validate\(/g)).toHaveLength(1); // assert remains
    });

    it('erases by configured instance name, not the call-site name', () => {
        setTestyEnvironment('production');
        const out = transform(`
            import { createTesty, testy as devCheck } from '@grokwich/testy';
            const check = createTesty({ name: 'testy' });
            const guard = createTesty({ name: 'assert' });
            check(a > 0);
            devCheck(b > 0);
            guard(c > 0);
        `);
        expect(out).not.toContain('a > 0');
        expect(out).not.toContain('b > 0');
        expect(out).toContain('c > 0');
    });

    it('report headers name the calling instance, hide literals and dedupe DUMP', () => {
        const reports: string[] = [];
        const reporter = { report: (formatted: string) => { reports.push(formatted); } };
        overrideTestyConfig({ format: { formatter: 'graph' } });

        run(`
            import { createTesty } from '@grokwich/testy';
            const assert = createTesty({ name: 'assert', reporter });
            const order = { id: "A-1", items: [{ sku: "KB", qty: 1 }], total: 0 };
            assert(order.total > 0 && order.items.length > 0).with("id", order.id);
        `, { reporter });

        const report = reports[0];
        expect(report).toContain('assert(order.total > 0 && order.items.length > 0)');
        expect(report).not.toContain('└─ 0 = 0');
        expect(report).toContain('with("id", order.id):');
        expect(report.match(/^order = \{/gm) ?? []).toHaveLength(1);
    });

    it('marks only the sub-expressions that made the check fail', () => {
        const reports: string[] = [];
        const reporter = { report: (formatted: string) => { reports.push(formatted); } };
        overrideTestyConfig({ format: { formatter: 'graph', colors: false } });

        run(`
            import { createTesty } from '@grokwich/testy';
            const check = createTesty({ name: 'check', reporter });
            const items = []; const user = null;
            check(items.length === 0 && user && user.active);
            check(items.length > -1 && items.length > 0);
        `, { reporter });

        const [nullUser, emptyItems] = reports;
        expect(nullUser).toMatch(/items\.length === 0 = true$/m);
        expect(nullUser).toMatch(/items\.length = 0$/m);
        expect(nullUser).toMatch(/user = null ❌$/m);
        expect(emptyItems).toMatch(/items\.length > 0 = false ❌$/m);
        expect(emptyItems).not.toMatch(/items\.length = 0 ❌/);
        expect(emptyItems).not.toContain('-1 = -1');
    });

    it('puts the failure report in the stack of a thrown error and keeps its data out of the dump', () => {
        overrideTestyConfig({ format: { colors: false } });
        let caught: ValidationError | undefined;
        try {
            run(`
                import { createTesty } from '@grokwich/testy';
                const testy = createTesty({ name: 'testy' });
                const greeting = "Hello";
                testy(greeting === "Hi");
            `);
        } catch (error) {
            caught = error as ValidationError;
        }

        expect(caught).toBeInstanceOf(ValidationError);
        const stack = caught!.stack ?? '';
        expect(stack).toMatch(/^ValidationError: Test validation failed\n/);
        expect(stack).toContain('greeting → "Hello"');
        expect(stack.indexOf('greeting → "Hello"')).toBeLessThan(stack.indexOf('    at '));

        // Readable, but not enumerable: Node does not print them for an uncaught error
        expect(caught!.results[1]).toBe(false);
        expect(caught!.context).toEqual({});
        expect(Object.keys(caught!)).not.toContain('failedTarget');
        expect(Object.keys(caught!)).not.toContain('results');
    });
});
