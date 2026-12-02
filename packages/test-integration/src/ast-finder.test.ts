/**
 * isTestyCall against real Babel traversal (binding analysis needs real scopes).
 */

import { beforeEach, describe, expect, it } from 'vitest';
import { parseSync, traverse, type NodePath } from '@babel/core';
import * as t from '@babel/types';
import { isTestyCall, initConfig } from '../../babel-plugin/src/layer2/ast-finder.js';

/** Return isTestyCall() for every plain call in the code, keyed by callee name. */
function classify(code: string): Record<string, boolean> {
    const ast = parseSync(code, { sourceType: 'module', configFile: false, babelrc: false, filename: 'input.js' });
    const result: Record<string, boolean> = {};
    initConfig();
    traverse(ast!, {
        CallExpression(path: NodePath<t.CallExpression>) {
            const callee = path.node.callee;
            if (t.isIdentifier(callee) && path.node.arguments.length === 1) {
                result[callee.name] = isTestyCall(path);
            }
        }
    });
    return result;
}

describe('isTestyCall', () => {
    beforeEach(() => initConfig());

    it('identifies official package factory results', () => {
        expect(classify(`
            import { createTesty } from '@cmdr-dev/testy';
            const check = createTesty();
            check(x > 5);
        `)).toMatchObject({ check: true });
    });

    it('identifies conventional instances, including aliases', () => {
        expect(classify(`
            import { assert, testy as devCheck } from '@cmdr-dev/testy';
            assert(x > 5);
            devCheck(x > 5);
        `)).toMatchObject({ assert: true, devCheck: true });
    });

    it('identifies client factory results by the imported factory name', () => {
        expect(classify(`
            import { getTesty } from './utils/testy';
            import { getTesty as makeCheck } from './lib/testies';
            const verify = getTesty();
            const other = makeCheck();
            verify(x > 5);
            other(x > 5);
        `)).toMatchObject({ verify: true, other: true });
    });

    it('does not use a local alias name to match a factory', () => {
        expect(classify(`
            import { somethingElse as getTesty } from './utils/testy';
            const verify = getTesty();
            verify(x > 5);
        `)).toMatchObject({ verify: false });
    });

    it('identifies direct imports from modules matching exactly', () => {
        expect(classify(`
            import { assert } from './lib/testies';
            assert(x > 5);
        `)).toMatchObject({ assert: true });
    });

    it('rejects modules that only contain a pattern as a substring', () => {
        expect(classify(`
            import { assert } from './my-testies';
            import { testy } from './testy-helpers';
            assert(x > 5);
            testy(x > 5);
        `)).toMatchObject({ assert: false, testy: false });
    });

    it('does not identify unrelated or unbound calls', () => {
        expect(classify(`
            function check(v) { return v; }
            check(x > 5);
            testy(x > 5);
        `)).toMatchObject({ check: false, testy: false });
    });
});
