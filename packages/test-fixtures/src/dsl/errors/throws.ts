/**
 * TestyDSL's with throws
 *
 * These fixtures demonstrate call-chains with expected errors.
 */

import { createTesty } from '@cmdr-dev/testy-core';

export const errTesty = createTesty({ name: 'testy', enabled: true });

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
 * Validation expecting an error.
 */
export const expectError = () => {
    errTesty(validateEmail('invalid-email')).throws(ValidationError);
};

/**
 * Validation expecting a specific error type.
 */
export const expectSpecificError = () => {
    errTesty(() => {
        throw new TypeError('Type error');
    }).throws(TypeError);
};

/**
 * Sample testy DSL with throws for use in tests.
 */
export const throwsChains = {
    basic: {
        validation: {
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
        validation: {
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
        validation: {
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
