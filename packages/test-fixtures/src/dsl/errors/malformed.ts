/**
 * Malformed verification DSL
 *
 * These fixtures demonstrate problematic or malformed call-chains.
 */

import { createVerify } from '@cmdr-dev/testy-core';

export const malVerify = createVerify({ name: 'verify', enabled: true });

/**
 * Verification with a missing with argument.
 */
export const missingWithArg = () => {
    // @ts-expect-error Intentionally malformed call-chain
    malVerify(x > 5).with("x");
};

/**
 * Verification with an invalid message template.
 */
export const invalidMessage = () => {
    malVerify(true).msg("Missing closing brace: #{x");
};

/**
 * Verification with circular references.
 */
export const circularReference = () => {
    const obj: any = {};
    obj.self = obj;
    malVerify(true).with("circular", obj);
};

/**
 * Sample malformed verification DSL for use in tests.
 */
export const malformedChains = {
    missingArg: {
        verify: {
            expression: 'x > 5',
            loc: [1, 10]
        },
        // Missing second argument to with
        with: [
            {
                name: 'x',
                expression: undefined,
                loc: [1, 20]
            }
        ]
    },
    invalidMsg: {
        verify: {
            expression: 'true',
            loc: [1, 10]
        },
        msg: {
            template: 'Missing closing brace: #{x',
            loc: [1, 20]
        },
        with: []
    },
    invalidExpr: {
        verify: {
            // Invalid expression syntax
            expression: 'if (x > 5) { return true; }',
            loc: [1, 10]
        },
        with: []
    },
    unreferencedVariable: {
        verify: {
            expression: 'x > 5',
            loc: [1, 10]
        },
        msg: {
            template: 'Value #{y} must be greater than 5',
            loc: [1, 20]
        },
        with: [
            {
                name: 'x',
                expression: '10',
                loc: [1, 30]
            }
            // y is referenced in template but not defined
        ]
    }
};
