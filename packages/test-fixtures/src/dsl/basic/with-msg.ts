/**
 * TestyDSL's with messages
 *
 * These fixtures demonstrate chains with message templates.
 */

import { createTesty } from '@cmdr-dev/testy-core';

export const msgTesty = createTesty({ name: 'testy', enabled: true });

/**
 * Verification with a simple message.
 */
export const simpleMessage = () => {
    msgTesty(10 > 5).msg("Value must be greater than 5");
};

/**
 * Verification with a template message containing variable names.
 */
export const templateMessage = () => {
    // Using parameter names to avoid reference errors
    const x = 10;
    const min = 5;
    msgTesty(x > min).msg("Value #{x} must be greater than #{min}");
};

/**
 * Sample verification DSL with messages for use in tests.
 */
export const messageChains = {
    simple: {
        testy: {
            expression: 'x > 5',
            loc: [1, 10]
        },
        msg: {
            template: 'Value must be greater than 5',
            loc: [1, 20]
        },
        with: []
    },
    template: {
        testy: {
            expression: 'x > min',
            loc: [1, 10]
        },
        msg: {
            template: 'Value #{x} must be greater than #{min}',
            loc: [1, 20]
        },
        with: []
    },
    withContext: {
        testy: {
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
