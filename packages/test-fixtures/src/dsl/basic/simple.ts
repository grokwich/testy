/**
 * Simple testy DSL
 *
 * Basic validation with a boolean expression.
 */

import { createTesty } from '@cmdr-dev/testy-core';

export const basicTesty = createTesty({ name: 'testy', enabled: true });

/**
 * Basic validation with a simple boolean expression.
 */
export const simpleValidation = () => {
    basicTesty(true === true);
};

/**
 * Basic validation with a numeric comparison.
 */
export const numericValidation = () => {
    basicTesty(10 > 5);
};

/**
 * Basic validation with a string comparison.
 */
export const stringValidation = () => {
    basicTesty('test' === 'test');
};

/**
 * Basic validation with a negated condition.
 */
export const negatedValidation = () => {
    basicTesty(!(10 < 5));
};

/**
 * Basic validation with a compound condition.
 */
export const compoundValidation = (b:string = 'b') => {
    // Using !== for string comparison is intentional for testing
    basicTesty(10 > 5 && 'a' !== b);
};

/**
 * Sample testy DSL for use in tests.
 */
export const simpleDSL = {
    basic: {
        expression: 'x > 5',
        loc: [1, 10]
    },
    comparison: {
        expression: 'a === b',
        loc: [1, 10]
    },
    compound: {
        expression: 'x > 5 && y < 10',
        loc: [1, 10]
    }
};

/**
 * Sample expression nodes for use in tests.
 */
export const simpleNodes = {
    // Simple nodes for x > 5
    simple: {
        1: {
            code: 'x > 5',
            parent: null,
            eval: (ctx: any, res: any) => ctx.x > 5
        },
        2: {
            code: 'x',
            parent: 1,
            eval: (ctx: any, res: any) => ctx.x
        },
        3: {
            code: '5',
            parent: 1,
            eval: (ctx: any, res: any) => 5
        }
    },
    // Compound nodes for x > 5 && y < 10
    compound: {
        1: {
            code: 'x > 5 && y < 10',
            parent: null,
            eval: (ctx: any, res: any) => res[2] && res[5]
        },
        2: {
            code: 'x > 5',
            parent: 1,
            eval: (ctx: any, res: any) => res[3] > res[4]
        },
        3: {
            code: 'x',
            parent: 2,
            eval: (ctx: any, res: any) => ctx.x
        },
        4: {
            code: '5',
            parent: 2,
            eval: (ctx: any, res: any) => 5
        },
        5: {
            code: 'y < 10',
            parent: 1,
            eval: (ctx: any, res: any) => res[6] < res[7]
        },
        6: {
            code: 'y',
            parent: 5,
            eval: (ctx: any, res: any) => ctx.y
        },
        7: {
            code: '10',
            parent: 5,
            eval: (ctx: any, res: any) => 10
        }
    }
};
