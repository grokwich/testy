/**
 * Tests for context arrow function support in the Testy validation system.
 */

import { describe, it, expect } from 'vitest';
import { findCallExpression, testyCallPredicate } from '../../test-utils/src/babel-utils.js';
import { babelToTestyAST } from '../../babel-plugin/src/layer2/index.js';
import { compileTestyAST } from '../../babel-plugin/src/layer4/index.js';

describe('Context Arrow Functions', () => {
    it('should correctly parse validation with context arrow', () => {
        // Source code with a testy DSL using context arrow
        const js_source = `
            testy(ctx => ctx.age >= 18)
                .msg("User must be at least 18 years old, but was #{age}")
                .with("age", ctx => ctx.user.age);
        `;

        // Find the testy call
        const callExprPath = findCallExpression(js_source, testyCallPredicate);
        expect(callExprPath).not.toBeNull();

        // Transform to TestyAST
        const testyAST = babelToTestyAST(callExprPath!);
        expect(testyAST).not.toBeNull();

        // Check that the validation expression is marked as a context arrow
        expect(testyAST!.validation.isContextArrow).toBe(true);

        // Check that the validation expression is the body of the arrow function
        expect(testyAST!.validation.expression).toBe('ctx.age >= 18');

        // Check that the with expression is marked as a context arrow
        expect(testyAST!.with[0].isContextArrow).toBe(true);

        // Check that the with expression is the body of the arrow function
        expect(testyAST!.with[0].expression).toBe('ctx.user.age');

        // Compile to TestyTarget
        const testyTarget = compileTestyAST(testyAST!);

        // Check that the context arrow flags are preserved
        expect(testyTarget.validation.isContextArrow).toBe(true);
        expect(testyTarget.with[0].isContextArrow).toBe(true);
    });

    it('should correctly parse mixed context and regular expressions', () => {
        // Source code with a testy DSL using both context arrow and regular expressions
        const js_source = `
            testy(ctx => ctx.age >= 18)
                .msg("User must be at least 18 years old, but was #{age}")
                .with("age", user.age);
        `;

        // Find the testy call
        const callExprPath = findCallExpression(js_source, testyCallPredicate);
        expect(callExprPath).not.toBeNull();

        // Transform to TestyAST
        const testyAST = babelToTestyAST(callExprPath!);
        expect(testyAST).not.toBeNull();

        // Check that the validation expression is marked as a context arrow
        expect(testyAST!.validation.isContextArrow).toBe(true);

        // Check that the with expression is NOT marked as a context arrow
        expect(testyAST!.with[0].isContextArrow).toBeFalsy();

        // Compile to TestyTarget
        const testyTarget = compileTestyAST(testyAST!);

        // Check that the context arrow flags are preserved
        expect(testyTarget.validation.isContextArrow).toBe(true);
        expect(testyTarget.with[0].isContextArrow).toBeFalsy();
    });

    it('should correctly handle regular expressions without context arrows', () => {
        // Source code with a testy DSL using regular expressions
        const js_source = `
            testy(user.age >= 18)
                .msg("User must be at least 18 years old, but was #{age}")
                .with("age", user.age);
        `;

        // Find the testy call
        const callExprPath = findCallExpression(js_source, testyCallPredicate);
        expect(callExprPath).not.toBeNull();

        // Transform to TestyAST
        const testyAST = babelToTestyAST(callExprPath!);
        expect(testyAST).not.toBeNull();

        // Check that the validation expression is NOT marked as a context arrow
        expect(testyAST!.validation.isContextArrow).toBeFalsy();

        // Check that the with expression is NOT marked as a context arrow
        expect(testyAST!.with[0].isContextArrow).toBeFalsy();

        // Compile to TestyTarget
        const testyTarget = compileTestyAST(testyAST!);

        // Check that the context arrow flags are preserved
        expect(testyTarget.validation.isContextArrow).toBeFalsy();
        expect(testyTarget.with[0].isContextArrow).toBeFalsy();
    });
});
