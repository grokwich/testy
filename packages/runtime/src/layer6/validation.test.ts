/**
 * Runtime validation tests using fixture-driven approach.
 *
 * Tests `__testy_validate()` with TestyScript fixtures and context state.
 */

import { describe, it, expect, beforeEach } from 'vitest';
import { __testy_validate } from './validation.js';
import { ValidationError, TestyScript } from '@cmdr-dev/testy-core';

describe('Runtime Validation', () => {
    describe('Success Cases', () => {
        it('should pass validation when expression is true', () => {
            const testScript: TestyScript = {
                testy: {
                    code: "x > 5",
                    loc: [1, 1],
                    nodes: {
                        1: [null, null, (ctx, res) => res[2] > res[3]],
                        2: [1, [0, 1], (ctx, res) => ctx.x],
                        3: [1, [4, 1], (ctx, res) => 5]
                    }
                },
                with: []
            };

            const context = { x: 10 };
            const result = __testy_validate(testScript, context);
            expect(result).toBe(true);
        });

        it('should pass validation with context arrow function', () => {
            const testScript: TestyScript = {
                testy: {
                    code: "ctx.user.age >= 18",
                    loc: [1, 1],
                    nodes: {
                        1: [null, null, (ctx, res) => res[2] >= res[3]],
                        2: [1, [0, 12], (ctx, res) => ctx.user.age],
                        3: [1, [16, 2], (ctx, res) => 18]
                    }
                },
                with: []
            };

            const context = { user: { age: 25 } };
            const result = __testy_validate(testScript, context);
            expect(result).toBe(true);
        });

        it('should pass validation with with expressions', () => {
            const testScript: TestyScript = {
                testy: {
                    code: "age >= minAge",
                    loc: [1, 1],
                    nodes: {
                        1: [null, null, (ctx, res) => res[2] >= res[3]],
                        2: [1, [0, 3], (ctx, res) => ctx.age],
                        3: [1, [7, 6], (ctx, res) => ctx.minAge]
                    }
                },
                with: [
                    {
                        name: "age",
                        code: "user.age",
                        loc: [2, 1],
                        nodes: {
                            4: [null, null, (ctx, res) => res[5].age],
                            5: [4, [0, 4], (ctx, res) => ctx.user]
                        }
                    },
                    {
                        name: "minAge",
                        code: "18",
                        loc: [3, 1],
                        nodes: {
                            6: [null, null, (ctx, res) => 18]
                        }
                    }
                ]
            };

            const context = { user: { age: 25 } };
            const result = __testy_validate(testScript, context);
            expect(result).toBe(true);
        });

        it('should skip validation when disabled', () => {
            const testScript: TestyScript = {
                testy: {
                    code: "false", // This would normally fail
                    loc: [1, 1],
                    nodes: {
                        1: [null, null, (ctx, res) => false]
                    }
                },
                with: [],
                enabled: false
            };

            const context = {};
            const result = __testy_validate(testScript, context);
            expect(result).toBe(true);
        });
    });

    describe('Validation Failure Cases', () => {
        it('should throw ValidationError when expression is false', () => {
            const testScript: TestyScript = {
                testy: {
                    code: "x > 10",
                    loc: [1, 1],
                    nodes: {
                        1: [null, null, (ctx, res) => res[2] > res[3]],
                        2: [1, [0, 1], (ctx, res) => ctx.x],
                        3: [1, [4, 2], (ctx, res) => 10]
                    }
                },
                with: []
            };

            const context = { x: 5 };

            expect(() => __testy_validate(testScript, context)).toThrow(ValidationError);
        });

        it('should throw ValidationError with custom message and context', () => {
            const testScript: TestyScript = {
                testy: {
                    code: "user.age >= minAge",
                    loc: [1, 1],
                    nodes: {
                        1: [null, null, (ctx, res) => res[2] >= res[3]],
                        2: [1, [0, 8], (ctx, res) => ctx.user.age],
                        3: [1, [12, 6], (ctx, res) => ctx.minAge]
                    }
                },
                with: [
                    {
                        name: "age",
                        code: "user.age",
                        loc: [2, 1],
                        nodes: {
                            4: [null, null, (ctx, res) => res[5].age],
                            5: [4, [0, 4], (ctx, res) => ctx.user]
                        }
                    },
                    {
                        name: "minAge",
                        code: "18",
                        loc: [3, 1],
                        nodes: {
                            6: [null, null, (ctx, res) => 18]
                        }
                    }
                ],
                msg: {
                    template: "User must be at least #{minAge} years old, but was #{age}",
                    loc: [4, 1]
                }
            };

            const context = { user: { age: 16 } };

            try {
                __testy_validate(testScript, context);
                expect.fail('Should have thrown ValidationError');
            } catch (error) {
                const validationError = error as ValidationError;
                expect(validationError).toBeInstanceOf(ValidationError);
                expect(validationError.message).toBe("User must be at least 18 years old, but was 16");
                expect(validationError.context).toEqual({
                    user: { age: 16 },
                    age: 16,
                    minAge: 18
                });
                expect(validationError.failedTarget).toBe(testScript);
            }
        });

        it('should throw ValidationError with default message when no msg provided', () => {
            const testScript: TestyScript = {
                testy: {
                    code: "false",
                    loc: [1, 1],
                    nodes: {
                        1: [null, null, (ctx, res) => false]
                    }
                },
                with: []
            };

            const context = {};

            try {
                __testy_validate(testScript, context);
                expect.fail('Should have thrown ValidationError');
            } catch (error) {
                const validationError = error as ValidationError;
                expect(validationError).toBeInstanceOf(ValidationError);
                expect(validationError.message.toLowerCase()).toContain("validation failed");
            }
        });

        it('should handle null/undefined property access gracefully', () => {
            const testScript: TestyScript = {
                testy: {
                    code: "user.profile.age >= 18",
                    loc: [1, 1],
                    nodes: {
                        1: [null, null, (ctx, res) => res[2] >= res[3]],
                        2: [1, [0, 17], (ctx, res) => res[4].age],
                        3: [1, [21, 2], (ctx, res) => 18],
                        4: [2, [0, 12], (ctx, res) => res[5].profile],
                        5: [4, [0, 4], (ctx, res) => ctx.user]
                    }
                },
                with: []
            };

            const context = { user: null };

            expect(() => __testy_validate(testScript, context)).toThrow();
        });
    });

    describe('Complex Expression Cases', () => {
        it('should handle logical expressions (&&)', () => {
            const testScript: TestyScript = {
                testy: {
                    code: "x > 0 && x < 100",
                    loc: [1, 1],
                    nodes: {
                        1: [null, null, (ctx, res) => res[2] && res[3]],
                        2: [1, [0, 5], (ctx, res) => res[4] > res[5]],
                        3: [1, [9, 7], (ctx, res) => res[6] < res[7]],
                        4: [2, [0, 1], (ctx, res) => ctx.x],
                        5: [2, [4, 1], (ctx, res) => 0],
                        6: [3, [9, 1], (ctx, res) => ctx.x],
                        7: [3, [13, 3], (ctx, res) => 100]
                    }
                },
                with: []
            };

            // Should pass
            expect(__testy_validate(testScript, { x: 50 })).toBe(true);

            // Should fail (x <= 0)
            expect(() => __testy_validate(testScript, { x: -5 })).toThrow(ValidationError);

            // Should fail (x >= 100)
            expect(() => __testy_validate(testScript, { x: 150 })).toThrow(ValidationError);
        });

        it('should handle logical expressions (||)', () => {
            const testScript: TestyScript = {
                testy: {
                    code: "x < 0 || x > 100",
                    loc: [1, 1],
                    nodes: {
                        1: [null, null, (ctx, res) => res[2] || res[3]],
                        2: [1, [0, 5], (ctx, res) => res[4] < res[5]],
                        3: [1, [9, 7], (ctx, res) => res[6] > res[7]],
                        4: [2, [0, 1], (ctx, res) => ctx.x],
                        5: [2, [4, 1], (ctx, res) => 0],
                        6: [3, [9, 1], (ctx, res) => ctx.x],
                        7: [3, [13, 3], (ctx, res) => 100]
                    }
                },
                with: []
            };

            // Should pass (x < 0)
            expect(__testy_validate(testScript, { x: -5 })).toBe(true);

            // Should pass (x > 100)
            expect(__testy_validate(testScript, { x: 150 })).toBe(true);

            // Should fail (0 <= x <= 100)
            expect(() => __testy_validate(testScript, { x: 50 })).toThrow(ValidationError);
        });

        it('should handle member expressions with computed properties', () => {
            const testScript: TestyScript = {
                testy: {
                    code: "obj[key] === expectedValue",
                    loc: [1, 1],
                    nodes: {
                        1: [null, null, (ctx, res) => res[2] === res[3]],
                        2: [1, [0, 8], (ctx, res) => res[4][res[5]]],
                        3: [1, [13, 13], (ctx, res) => ctx.expectedValue],
                        4: [2, [0, 3], (ctx, res) => ctx.obj],
                        5: [2, [4, 3], (ctx, res) => ctx.key]
                    }
                },
                with: []
            };

            const context = {
                obj: { foo: 'bar', baz: 42 },
                key: 'foo',
                expectedValue: 'bar'
            };

            expect(__testy_validate(testScript, context)).toBe(true);

            // Should fail with different expected value
            expect(() => __testy_validate(testScript, {
                ...context,
                expectedValue: 'different'
            })).toThrow(ValidationError);
        });
    });

    describe('Error Handling Cases', () => {
        it('should handle invalid TestyScript gracefully', () => {
            expect(() => __testy_validate(undefined as any)).toThrow(Error);
            expect(() => __testy_validate({} as any)).toThrow(Error);
            expect(() => __testy_validate({ testy: {} } as any)).toThrow(Error);
        });

        it('should handle evaluation errors in nodes', () => {
            const testScript: TestyScript = {
                testy: {
                    code: "obj.nonexistent.property",
                    loc: [1, 1],
                    nodes: {
                        1: [null, null, (ctx, res) => res[2].property],
                        2: [1, [0, 16], (ctx, res) => res[3].nonexistent],
                        3: [2, [0, 3], (ctx, res) => ctx.obj]
                    }
                },
                with: []
            };

            const context = { obj: {} };

            // This should handle the TypeError gracefully
            expect(() => __testy_validate(testScript, context)).toThrow();
        });

        it('should handle evaluation errors in with expressions', () => {
            const testScript: TestyScript = {
                testy: {
                    code: "value > 0",
                    loc: [1, 1],
                    nodes: {
                        1: [null, null, (ctx, res) => res[2] > res[3]],
                        2: [1, [0, 5], (ctx, res) => ctx.value],
                        3: [1, [8, 1], (ctx, res) => 0]
                    }
                },
                with: [
                    {
                        name: "value",
                        code: "obj.nonexistent.property",
                        loc: [2, 1],
                        nodes: {
                            4: [null, null, (ctx, res) => res[5].property],
                            5: [4, [0, 16], (ctx, res) => res[6].nonexistent],
                            6: [5, [0, 3], (ctx, res) => ctx.obj]
                        }
                    }
                ]
            };

            const context = { obj: {} };

            // This should handle the error in with expression evaluation
            expect(() => __testy_validate(testScript, context)).toThrow();
        });
    });

    describe('Global ID Sequencing Verification', () => {
        it('should use global ID sequence across validation and with expressions', () => {
            const testScript: TestyScript = {
                testy: {
                    code: "age >= minAge",
                    loc: [1, 1],
                    nodes: {
                        // Main expression uses IDs 1-3
                        1: [null, null, (ctx, res) => res[2] >= res[3]],
                        2: [1, [0, 3], (ctx, res) => ctx.age],
                        3: [1, [7, 6], (ctx, res) => ctx.minAge]
                    }
                },
                with: [
                    {
                        name: "age",
                        code: "user.age",
                        loc: [2, 1],
                        nodes: {
                            // First with expression continues with IDs 4-5
                            4: [null, null, (ctx, res) => res[5].age],
                            5: [4, [0, 4], (ctx, res) => ctx.user]
                        }
                    },
                    {
                        name: "minAge",
                        code: "18",
                        loc: [3, 1],
                        nodes: {
                            // Second with expression continues with ID 6
                            6: [null, null, (ctx, res) => 18]
                        }
                    }
                ]
            };

            const context = { user: { age: 25 } };

            // Verify it works and uses the expected global ID sequence
            expect(__testy_validate(testScript, context)).toBe(true);

            // Verify the structure has the expected IDs
            expect(testScript.testy.nodes).toHaveProperty('1');
            expect(testScript.testy.nodes).toHaveProperty('2');
            expect(testScript.testy.nodes).toHaveProperty('3');
            expect(testScript.with[0].nodes).toHaveProperty('4');
            expect(testScript.with[0].nodes).toHaveProperty('5');
            expect(testScript.with[1].nodes).toHaveProperty('6');
        });
    });
});
