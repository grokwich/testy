import { describe, expect, it } from 'vitest';
import { transformSync } from '@babel/core';
import testyPlugin from '../layer5/index.js';
import { matchesModulePattern, resetBindingCache } from './ast-finder.js';

function transform(code: string): string {
    resetBindingCache();
    return transformSync(code, {
        plugins: [testyPlugin],
        filename: 'input.js',
        configFile: false,
        babelrc: false
    })?.code ?? '';
}

describe('L2: exact Testy call matching', () => {
    it('matches module patterns exactly, never by substring', () => {
        const patterns = ['testy', 'testies'];
        expect(matchesModulePattern('testy', patterns)).toBe(true);
        expect(matchesModulePattern('./testies', patterns)).toBe(true);
        expect(matchesModulePattern('../lib/testies.js', patterns)).toBe(true);
        expect(matchesModulePattern('./testy/index.ts', patterns)).toBe(true);

        expect(matchesModulePattern('./testy-helpers', patterns)).toBe(false);
        expect(matchesModulePattern('./my-testies', patterns)).toBe(false);
        expect(matchesModulePattern('@grokwich/testy-runtime', patterns)).toBe(false);
        expect(matchesModulePattern('./contesty', patterns)).toBe(false);
    });

    it('transforms exact function names from matching modules', () => {
        const out = transform(`import { assert } from './testies';\nassert(x > 5);`);
        expect(out).toContain('__testy_validate(');
    });

    it('leaves functions whose names merely contain assert/testy untouched', () => {
        const src = `import { assertValid } from './testies';\nassertValid(user);`;
        const out = transform(src);
        expect(out).not.toContain('__testy_validate');
        expect(out).toContain('assertValid(user)');
    });

    it('leaves modules whose paths merely contain testy untouched', () => {
        const out = transform(`import { assert } from './testy-helpers';\nassert(user);`);
        expect(out).not.toContain('__testy_validate');
        expect(out).toContain('assert(user)');
    });

    it('still recognizes the official package', () => {
        const out = transform(`import { assert } from '@grokwich/testy';\nassert(x > 5);`);
        expect(out).toContain('__testy_validate(');
    });
});
