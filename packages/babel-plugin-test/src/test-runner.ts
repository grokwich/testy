import { describe, it, expect, beforeAll } from 'vitest';
import { VerifyTestCase, VerifyInput, _testy_verify } from '@cmdr-dev/testy-core';
import { transformChainCode } from '@cmdr-dev/testy-babel-plugin';

/**
 * Run a verification test case through all phases.
 */
export function runVerifyTest(testCase: VerifyTestCase) {
    describe(testCase.name, () => {
        let verifyInput: VerifyInput;

        beforeAll(() => {
            verifyInput = transformChainCode(testCase.chainCode);
        });

        // Phase 1: Chain Structure
        if (testCase.expectChain) {
            it('should have correct chain structure', () => {
                if (testCase.expectChain?.withStepsCount !== undefined) {
                    expect(verifyInput.chain.withValues.length).toBe(testCase.expectChain.withStepsCount);
                }

                if (testCase.expectChain?.hasMessage !== undefined) {
                    expect(!!verifyInput.chain.message).toBe(testCase.expectChain.hasMessage);
                }

                if (testCase.expectChain?.messageContains) {
                    expect(verifyInput.chain.message?.template).toContain(testCase.expectChain.messageContains);
                }

                if (testCase.expectChain?.validate) {
                    testCase.expectChain.validate(verifyInput.chain);
                }
            });
        }

        // Phase 2: Transform Structure
        if (testCase.expectTransform) {
            const validate = testCase.expectTransform.validate;
            if (validate) {
                it('should have correct transformation structure', () => {
                    validate(verifyInput);
                });
            }
        }

        // Phase 3: Evaluation
        if (testCase.expectEvaluation) {
            testCase.expectEvaluation.forEach((evalCase: { name: string; fixture?: Record<string, any>; passes?: boolean; throws?: boolean | string | RegExp; validate?: (result: true | Error) => void }) => {
                it(`should evaluate correctly: ${evalCase.name}`, () => {
                    const input = { ...verifyInput, context: evalCase.fixture };

                    if (evalCase.passes) {
                        expect(() => _testy_verify(input)).not.toThrow();
                    } else if (evalCase.throws) {
                        if (typeof evalCase.throws === 'string' || evalCase.throws instanceof RegExp) {
                            expect(() => _testy_verify(input)).toThrow(evalCase.throws);
                        } else {
                            expect(() => _testy_verify(input)).toThrow();
                        }
                    }

                    if (evalCase.validate) {
                        try {
                            const result = _testy_verify(input);
                            evalCase.validate(result as true);
                        } catch (error) {
                            evalCase.validate(error as Error);
                        }
                    }
                });
            });
        }
    });
}
