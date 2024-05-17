/**
 * TestyDSL's with context variables
 *
 * These fixtures demonstrate chains with context variables.
 */

import { createTesty } from '@cmdr-dev/testy-core';

export const varTesty = createTesty({ name: 'testy', enabled: true });

/**
 * Variable declarations for testing
 */
export const x = 10;
export const min = 5;
export const max = 20;

/**
 * Validation with a single context variable.
 */
export const singleVarContext = () => {
    varTesty(x > 5).with("x", x);
};

/**
 * Validation with multiple context variables.
 */
export const multiVarContext = () => {
    varTesty(x > min && x < max)
        .with("x", x)
        .with("min", min)
        .with("max", max);
};

/**
 * Validation with message and context variables.
 */
export const messageWithContext = () => {
    varTesty(x > min)
        .msg("Value #{x} must be greater than #{min}")
        .with("x", x)
        .with("min", min);
};

/**
 * Sample testy DSL with context variables for use in tests.
 */
export const varChains = {
    singleVar: {
        validation: {
            expression: 'x > 5',
            loc: [1, 10]
        },
        with: [
            {
                name: 'x',
                expression: 'value',
                loc: [1, 20]
            }
        ]
    },
    multiVar: {
        validation: {
            expression: 'x > min && x < max',
            loc: [1, 10]
        },
        with: [
            {
                name: 'x',
                expression: 'value',
                loc: [1, 30]
            },
            {
                name: 'min',
                expression: '5',
                loc: [1, 40]
            },
            {
                name: 'max',
                expression: '20',
                loc: [1, 50]
            }
        ]
    },
    withMessage: {
        validation: {
            expression: 'x > min',
            loc: [1, 10]
        },
        msg: {
            template: 'Value #{x} must be greater than #{min}',
            loc: [1, 20]
        },
        with: [
            {
                name: 'x',
                expression: 'value',
                loc: [1, 30]
            },
            {
                name: 'min',
                expression: '5',
                loc: [1, 40]
            }
        ]
    }
};
