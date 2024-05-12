/**
 * Simple verification chain
 *
 * Basic verification with a boolean expression.
 */

import { createVerify } from '@cmdr-dev/testy-core';

export const basicVerify = createVerify({ name: 'verify', enabled: true });

/**
 * Basic verification with a simple boolean expression.
 */
export const simpleVerification = () => {
    basicVerify(true === true);
};

/**
 * Basic verification with a numeric comparison.
 */
export const numericVerification = () => {
    basicVerify(10 > 5);
};

/**
 * Basic verification with a string comparison.
 */
export const stringVerification = () => {
    basicVerify('test' === 'test');
};

/**
 * Basic verification with a negated condition.
 */
export const negatedVerification = () => {
    basicVerify(!(10 < 5));
};

/**
 * Basic verification with a compound condition.
 */
export const compoundVerification = (b:string = 'b') => {
    // Using !== for string comparison is intentional for testing
    basicVerify(10 > 5 && 'a' !== b);
};

/**
 * Sample verification chains for use in tests.
 */
export const simpleChains = {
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
