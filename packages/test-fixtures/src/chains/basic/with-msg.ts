/**
 * Verification chains with messages
 *
 * These fixtures demonstrate chains with message templates.
 */

import { createVerify } from '@cmdr-dev/testy-core';

export const msgVerify = createVerify({ name: 'verify', enabled: true });

/**
 * Verification with a simple message.
 */
export const simpleMessage = () => {
    msgVerify(10 > 5).msg("Value must be greater than 5");
};

/**
 * Verification with a template message containing variable names.
 */
export const templateMessage = () => {
    // Using parameter names to avoid reference errors
    const x = 10;
    const min = 5;
    msgVerify(x > min).msg("Value #{x} must be greater than #{min}");
};

/**
 * Sample verification chains with messages for use in tests.
 */
export const messageChains = {
    simple: {
        verify: {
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
        verify: {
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
        verify: {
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
