/**
 * Verification chains with throws
 *
 * These fixtures demonstrate chains with expected errors.
 */

import { createVerify } from '@cmdr-dev/testy-core';

export const errVerify = createVerify({ name: 'verify', enabled: true });

/**
 * Custom error class for testing
 */
export class ValidationError extends Error {
    constructor(message: string) {
        super(message);
        this.name = 'ValidationError';
    }
}

/**
 * Function that throws for testing
 */
export function validateEmail(email: string): boolean {
    if (!email.includes('@')) {
        throw new ValidationError('Invalid email format');
    }
    return true;
}

/**
 * Verification expecting an error.
 */
export const expectError = () => {
    errVerify(validateEmail('invalid-email')).throws(ValidationError);
};

/**
 * Verification expecting a specific error type.
 */
export const expectSpecificError = () => {
    errVerify(() => {
        throw new TypeError('Type error');
    }).throws(TypeError);
};

/**
 * Sample verification chains with throws for use in tests.
 */
export const throwsChains = {
    basic: {
        verify: {
            expression: 'validateEmail("invalid")',
            loc: [1, 10]
        },
        throws: {
            errorType: 'ValidationError',
            loc: [1, 30]
        },
        with: []
    },
    withMessage: {
        verify: {
            expression: 'validateEmail(email)',
            loc: [1, 10]
        },
        throws: {
            errorType: 'ValidationError',
            loc: [1, 30]
        },
        msg: {
            template: 'Email validation failed: #{error}',
            loc: [1, 20]
        },
        with: [
            {
                name: 'email',
                expression: 'email',
                loc: [1, 40]
            }
        ]
    },
    specificError: {
        verify: {
            expression: '() => { throw new TypeError("Type error"); }',
            loc: [1, 10]
        },
        throws: {
            errorType: 'TypeError',
            loc: [1, 30]
        },
        with: []
    }
};
