/**
 * Runtime configuration is honored end to end: mode, per-instance enabled state,
 * custom reporters/formatters, and build-time erasure.
 */

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { transformSync } from '@babel/core';
import testyPlugin from '@cmdr-dev/testy-babel-plugin';
import { createTesty, ValidationError } from '@cmdr-dev/testy-core';
import { overrideTestyConfig, resetConfig, setTestyEnvironment } from '@cmdr-dev/testy-shared';
import { __testy_validate } from '@cmdr-dev/testy-runtime';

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
    import { createTesty } from '@cmdr-dev/testy';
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
            import { createTesty } from '@cmdr-dev/testy';
            const check = createTesty({ name: 'check', reporter });
            const order = null;
            check(order && order.id).with("order", order);
        `, { reporter });
        expect(reports[0]).toContain('order');
    });

    it('recognizes createTesty imported from @cmdr-dev/testy-core', () => {
        expect(transform(`
            import { createTesty } from '@cmdr-dev/testy-core';
            const check = createTesty();
            check(x > 5);
        `)).toContain('__testy_validate(');
    });

    it('applies environment changes made after the instance was created', () => {
        const code = `
            import { createTesty } from '@cmdr-dev/testy';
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
            import { assert, testy } from '@cmdr-dev/testy';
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
            import { createTesty, testy as devCheck } from '@cmdr-dev/testy';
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
            import { createTesty } from '@cmdr-dev/testy';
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
            import { createTesty } from '@cmdr-dev/testy';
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
});
