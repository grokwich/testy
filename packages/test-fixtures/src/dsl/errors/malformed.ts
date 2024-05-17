/**
 * Malformed testy DSL
 *
 * These fixtures demonstrate problematic or malformed call-chains.
 */

import { createTesty } from '@cmdr-dev/testy-core';

export const malTesty = createTesty({ name: 'testy', enabled: true });

/**
 * Validation with a missing with argument.
 */
export const missingWithArg = () => {
    // @ts-expect-error Intentionally malformed call-chain
    malTesty(x > 5).with("x");
};

/**
 * Validation with an invalid message template.
 */
export const invalidMessage = () => {
    malTesty(true).msg("Missing closing brace: #{x");
};

/**
 * Validation with circular references.
 */
export const circularReference = () => {
    const obj: any = {};
    obj.self = obj;
    malTesty(true).with("circular", obj);
};

/**
 * Sample malformed testy DSL for use in tests.
 */
export const malformedChains = {
    missingArg: {
        validation: {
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
        validation: {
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
        validation: {
            // Invalid expression syntax
            expression: 'if (x > 5) { return true; }',
            loc: [1, 10]
        },
        with: []
    },
    unreferencedVariable: {
        validation: {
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
