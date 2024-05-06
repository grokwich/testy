import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import { formatError } from './error-formatter.js';
import { VerifyConfig } from './types.js';
import chalk from 'chalk';

// Disable colors during tests
beforeAll(() => {
    chalk.level = 0;
});

afterAll(() => {
    chalk.level = 2;
});

describe('error-formatter', () => {
    const config: VerifyConfig = {
        enabled: true,
        expression: 'x > 5',
        verifyName: 'verify'
    };

    describe('message templating', () => {
        it('interpolates with() values in messages', () => {
            const result = {
                result: false,
                steps: [
                    { type: 'BinaryOperation', code: 'x > 5', value: false }
                ],
                withResults: {
                    x: {
                        result: 3,
                        steps: [
                            { type: 'Identifier', code: 'x', value: 3 }
                        ]
                    },
                    max: {
                        result: 5,
                        steps: [
                            { type: 'Identifier', code: 'max', value: 5 }
                        ]
                    }
                }
            };

            const message = 'Value #{x} must be greater than #{max}';
            const formatted = formatError('verify', result, config, message);

            expect(formatted).toContain('FAILED: "Value 3 must be greater than 5"');
        });

        it('handles missing context values', () => {
            const result = {
                result: false,
                steps: [
                    { type: 'BinaryOperation', code: 'x > 5', value: false }
                ],
                withResults: {
                    x: {
                        result: 3,
                        steps: [
                            { type: 'Identifier', code: 'x', value: 3 }
                        ]
                    }
                }
            };

            const message = 'Value #{x} must be greater than #{max}';
            const formatted = formatError('verify', result, config, message);

            expect(formatted).toContain('FAILED: "Value 3 must be greater than #{max}"');
        });

        it('formats complex values in templates', () => {
            const result = {
                result: false,
                steps: [
                    { type: 'BinaryOperation', code: 'x > 5', value: false }
                ],
                withResults: {
                    obj: {
                        result: { a: 1, b: 2 },
                        steps: [
                            { type: 'ObjectExpression', code: 'obj', value: { a: 1, b: 2 } }
                        ]
                    },
                    arr: {
                        result: [1, 2, 3],
                        steps: [
                            { type: 'ArrayExpression', code: 'arr', value: [1, 2, 3] }
                        ]
                    }
                }
            };

            const message = 'Invalid object #{obj} and array #{arr}';
            const formatted = formatError('verify', result, config, message);

            expect(formatted).toContain('FAILED: "Invalid object { a: 1, b: 2 } and array [1, 2, 3]"');
        });
    });
});
