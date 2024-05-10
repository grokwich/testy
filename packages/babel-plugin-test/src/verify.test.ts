import { describe, expect } from 'vitest';
import { VerifyTestCase, VerifyInput } from '@cmdr-dev/testy-core';
import { runVerifyTest } from './test-runner';

describe('POC Verification', () => {
    const testCase: VerifyTestCase = {
        name: 'age verification',
        chainCode: `
            verify(user.age >= minAge)
                .msg('User age #{age} must be at least #{required}')
                .with('age', user.profile.age)
                .with('required', config.minAge);
        `,

        // Phase 1: Chain Structure
        expectChain: {
            withStepsCount: 2,
            hasMessage: true,
            messageContains: 'must be at least'
        },

        // Phase 2: Transform Structure
        expectTransform: {
            validate: (input: VerifyInput) => {
                expect(input.ast.nodes["n5"].code).toBe('user.age >= minAge');
                expect(input.ast.nodes["n5"].dependencies).toEqual(["n3", "n4"]);
            }
        },

        // Phase 3: Evaluation
        expectEvaluation: [
            {
                name: 'passes with valid age',
                fixture: {
                    user: { profile: { age: 21 } },
                    config: { minAge: 18 }
                },
                passes: true
            },
            {
                name: 'fails with underage user',
                fixture: {
                    user: { profile: { age: 16 } },
                    config: { minAge: 18 }
                },
                throws: 'User age 16 must be at least 18'
            }
        ]
    };

    runVerifyTest(testCase);
});
