/**
 * DefaultFormatter V2 Tests
 *
 * Clean, consistent tests using the DSL → ValidationError → Format pattern.
 * All tests use real DSL transformation instead of manual object construction.
 */

import { beforeEach, describe, expect, it } from 'vitest';
import { overrideTestyConfig, resetConfig } from '@cmdr-dev/testy-shared';
import { hasAnsiColors, stripAnsi } from '@cmdr-dev/testy-test-utils';
import { DefaultFormatter } from '@cmdr-dev/testy-runtime';
import { expectTransformEvalToThrowValidationError } from '../validation-testing.js';

describe('DefaultFormatter V2', () => {
    beforeEach(() => {
        resetConfig();
        overrideTestyConfig({ format: { colors: false } });
    });

    describe('Basic validation scenarios', () => {
        it('should format simple boolean expression failure', () => {
            const error = expectTransformEvalToThrowValidationError(`
                const x = 5;
                testy(x > 10);
            `);

            const result = DefaultFormatter.format(error);

            expect(result).toContain('FAILED: Test validation failed');
            expect(result).toContain('testy(x > 10):');
            expect(result).toContain('✗');
        });

        it('should format validation with custom message', () => {
            const error = expectTransformEvalToThrowValidationError(`
                const age = 16;
                testy(age >= 18).msg("Must be at least 18 years old");
            `);

            const result = DefaultFormatter.format(error);

            expect(result).toContain('FAILED: Must be at least 18 years old');
            expect(result).toContain('testy(age >= 18):');
            expect(result).toContain('✗');
        });

        it('should format validation with different data types', () => {
            const error = expectTransformEvalToThrowValidationError(`
                const name = "";
                const count = 0;
                const active = false;
                testy(name.length > 0 && count > 0 && active).msg("All conditions must be met");
            `);

            const result = DefaultFormatter.format(error);

            expect(result).toContain('FAILED: All conditions must be met');
            expect(result).toContain('testy(name.length > 0 && count > 0 && active):');
            expect(result).toContain('✗');
        });
    });

    describe('Template variable scenarios', () => {
        it('should format message with single template variable', () => {
            const error = expectTransformEvalToThrowValidationError(`
                const userName = "Alice";
                const age = 16;
                testy(age >= 18)
                    .msg("User #{userName} must be at least 18")
                    .with("userName", userName);
            `);

            const result = DefaultFormatter.format(error);

            expect(result).toContain('FAILED: User Alice must be at least 18');
            expect(result).toContain('testy(age >= 18):');
        });

        it('should format message with multiple template variables', () => {
            const error = expectTransformEvalToThrowValidationError(`
                const userName = "Bob";
                const userAge = 16;
                const minAge = 18;
                testy(userAge >= minAge)
                    .msg("User #{userName} (age #{userAge}) must be at least #{minAge}")
                    .with("userName", userName)
                    .with("userAge", userAge)
                    .with("minAge", minAge);
            `);

            const result = DefaultFormatter.format(error);

            expect(result).toContain('FAILED: User Bob (age 16) must be at least 18');
            expect(result).toContain('testy(userAge >= minAge):');
        });

        it('should format template variables from with clauses using ctx arrow function', () => {
            const error = expectTransformEvalToThrowValidationError(`
                const user = { name: "Charlie", age: 17 };
                const config = { minAge: 18 };

                testy(ctx => ctx.userAge >= ctx.minAge)
                    .msg("User #{userName} (age #{userAge}) must be at least #{minAge}")
                    .with("userName", user.name)
                    .with("userAge", user.age)
                    .with("minAge", config.minAge);
            `);

            const result = DefaultFormatter.format(error);

            expect(result).toContain('FAILED: User Charlie (age 17) must be at least 18');
            expect(result).toContain('testy(ctx.userAge >= ctx.minAge):');
            expect(result).toContain('with("userName", user.name):');
            expect(result).toContain('with("userAge", user.age):');
            expect(result).toContain('with("minAge", config.minAge):');
        });
    });

    describe('Complex expression scenarios', () => {
        it('should format boolean logic expressions', () => {
            const error = expectTransformEvalToThrowValidationError(`
                const user = { age: 20, status: "pending", verified: false };

                testy(user.age >= 18 && user.status === "active" && user.verified)
                    .msg("User must be adult, active, and verified");
            `);

            const result = DefaultFormatter.format(error);

            expect(result).toContain('FAILED: User must be adult, active, and verified');
            expect(result).toContain('testy(user.age >= 18 && user.status === "active" && user.verified):');
        });

        it('should format nested object access', () => {
            const error = expectTransformEvalToThrowValidationError(`
                const user = {
                    profile: {
                        settings: {
                            theme: "light",
                            notifications: false
                        }
                    }
                };

                testy(user.profile.settings.notifications === true)
                    .msg("Notifications must be enabled");
            `);

            const result = DefaultFormatter.format(error);

            expect(result).toContain('FAILED: Notifications must be enabled');
            expect(result).toContain('testy(user.profile.settings.notifications === true):');
        });

        it('should format array operations', () => {
            const error = expectTransformEvalToThrowValidationError(`
                const permissions = ["read", "write"];
                const requiredPermission = "admin";

                testy(permissions.includes(requiredPermission))
                    .msg("User must have admin permission");
            `);

            const result = DefaultFormatter.format(error);

            expect(result).toContain('FAILED: User must have admin permission');
            expect(result).toContain('testy(permissions.includes(requiredPermission)):');
        });
    });

    describe('Context and with clauses (conventional patterns)', () => {
        it('should format ctx arrow function with multiple with clauses', () => {
            const error = expectTransformEvalToThrowValidationError(`
                const user = { name: "David", age: 16, scores: [85, 92, 78] };
                const config = { minAge: 18, enabled: false };
                const message = "Welcome";

                testy(ctx => ctx.userAge >= ctx.minAge && ctx.configEnabled)
                    .msg("Validation failed for #{userName} (age #{userAge}, enabled: #{configEnabled})")
                    .with("userName", user.name)
                    .with("userAge", user.age)
                    .with("minAge", config.minAge)
                    .with("configEnabled", config.enabled)
                    .with("userScores", user.scores)
                    .with("welcomeMsg", message);
            `);

            const result = DefaultFormatter.format(error);

            expect(result).toContain('FAILED: Validation failed for David (age 16, enabled: false)');
            expect(result).toContain('testy(ctx.userAge >= ctx.minAge && ctx.configEnabled):');
            expect(result).toContain('with("userName", user.name):');
            expect(result).toContain('with("userAge", user.age):');
            expect(result).toContain('with("minAge", config.minAge):');
            expect(result).toContain('with("configEnabled", config.enabled):');
        });

        it('should format chained with clauses (with references to previous ctx vars)', () => {
            const error = expectTransformEvalToThrowValidationError(`
                const user = { profile: { settings: { theme: "dark", notifications: false } } };
                const config = { allowedThemes: ["light", "dark"], requireNotifications: true };

                testy(ctx => ctx.themeAllowed && ctx.notificationsMatch)
                    .msg("User theme #{userTheme} must be allowed and notifications #{userNotifications} must match requirement #{requiredNotifications}")
                    .with("userTheme", user.profile.settings.theme)
                    .with("userNotifications", user.profile.settings.notifications)
                    .with("requiredNotifications", config.requireNotifications)
                    .with("themeAllowed", config.allowedThemes.includes(ctx.userTheme))
                    .with("notificationsMatch", ctx.userNotifications === ctx.requiredNotifications);
            `);

            const result = DefaultFormatter.format(error);

            expect(result).toContain('FAILED: User theme dark must be allowed and notifications false must match requirement true');
            expect(result).toContain('testy(ctx.themeAllowed && ctx.notificationsMatch):');
            expect(result).toContain('with("userTheme", user.profile.settings.theme):');
            expect(result).toContain('with("themeAllowed", config.allowedThemes.includes(ctx.userTheme)):');
            expect(result).toContain('with("notificationsMatch", ctx.userNotifications === ctx.requiredNotifications):');
        });

        it('should trigger DUMP section for large objects', () => {
            const error = expectTransformEvalToThrowValidationError(`
                const largeUser = {
                    id: "123",
                    name: "Eve",
                    age: 16,
                    permissions: ["read", "write", "delete_own", "create_draft"],
                    metadata: {
                        lastLogin: "2024-01-15T10:30:00Z",
                        department: "Engineering",
                        settings: { theme: "dark", notifications: true }
                    },
                    preferences: {
                        language: "en",
                        timezone: "UTC",
                        dateFormat: "ISO"
                    }
                };

                testy(largeUser.permissions.includes("admin"))
                    .msg("User must have admin permission")
                    .with("user", largeUser);
            `);

            const result = DefaultFormatter.format(error);

            expect(result).toContain('FAILED: User must have admin permission');
            expect(result).toContain('DUMP:');
            expect(result).toContain('largeUser = {');
        });

        it('should handle empty context gracefully', () => {
            const error = expectTransformEvalToThrowValidationError(`
                const value = false;
                testy(value).msg("Value must be true");
            `);

            const result = DefaultFormatter.format(error);

            expect(result).toContain('FAILED: Value must be true');
            expect(result).toContain('testy(value):');
            expect(result).not.toContain('with(');
        });
    });

    describe('Edge cases', () => {
        it('should handle very long expressions', () => {
            const error = expectTransformEvalToThrowValidationError(`
                const data = { a: 1, b: 2, c: 3, d: 4, e: 5 };
                const limit = 10;

                testy(data.a > 0 && data.b > 0 && data.c > 0 && data.d > 0 && data.e > limit)
                    .msg("All values must be positive and e must be greater than 10");
            `);

            const result = DefaultFormatter.format(error);

            expect(result).toContain('FAILED: All values must be positive and e must be greater than 10');
            expect(result).toContain('testy(data.a > 0 && data.b > 0 && data.c > 0 && data.d > 0 && data.e > limit):');
        });

        it('should handle special characters in values', () => {
            const error = expectTransformEvalToThrowValidationError(`
                const text = "Hello, World! @#$%^&*()";
                const pattern = /^[a-zA-Z]+$/;

                testy(pattern.test(text))
                    .msg("Text must contain only letters: #{text}")
                    .with("text", text);
            `);

            const result = DefaultFormatter.format(error);

            expect(result).toContain('FAILED: Text must contain only letters: Hello, World! @#$%^&*()');
            expect(result).toContain('with("text", text):');
        });

        it('should handle null and undefined values', () => {
            const error = expectTransformEvalToThrowValidationError(`
                const value1 = null;
                const value2 = undefined;
                const value3 = "";

                testy(value1 != null && value2 != null && value3.length > 0)
                    .msg("All values must be defined and non-empty");
            `);

            const result = DefaultFormatter.format(error);

            expect(result).toContain('FAILED: All values must be defined and non-empty');
            expect(result).toContain('testy(value1 != null && value2 != null && value3.length > 0):');
        });
    });

    describe('Color handling', () => {
        it('should never apply colors (DefaultFormatter is always plain text)', () => {
            // Even when colors are enabled in config
            overrideTestyConfig({ format: { colors: true } });

            const error = expectTransformEvalToThrowValidationError(`
                const x = 5;
                testy(x > 10).msg("Value must be greater than 10");
            `);

            const result = DefaultFormatter.format(error);

            // DefaultFormatter should never use colors
            expect(hasAnsiColors(result)).toBe(false);
            expect(result).toContain('FAILED: Value must be greater than 10');
            expect(result).toContain('testy(x > 10):');
        });
    });

    describe('Step-by-step formatting verification', () => {
        it('should show step-by-step evaluation for complex expressions', () => {
            const error = expectTransformEvalToThrowValidationError(`
                const user = { name: "Frank", age: 17, status: "pending" };
                const minAge = 18;

                testy(user.age >= minAge && user.status === "active")
                    .msg("User #{userName} must be #{minAge}+ and active (current: age #{userAge}, status #{userStatus})")
                    .with("userName", user.name)
                    .with("userAge", user.age)
                    .with("userStatus", user.status)
                    .with("minAge", minAge);
            `);

            const result = DefaultFormatter.format(error);

            console.log('\n🔍 DefaultFormatter V2 Step-by-Step Output:');
            console.log('─'.repeat(60));
            console.log(result);
            console.log('─'.repeat(60));

            // Verify the step-by-step structure
            expect(result).toContain('FAILED: User Frank must be 18+ and active (current: age 17, status pending)');
            expect(result).toContain('testy(user.age >= minAge && user.status === "active"):');

            // Should show individual steps
            expect(result).toContain('user.age →');
            expect(result).toContain('minAge →');
            expect(result).toContain('user.status →');

            // Should show with clauses
            expect(result).toContain('with("userName", user.name):');
            expect(result).toContain('with("userAge", user.age):');
            expect(result).toContain('with("userStatus", user.status):');
            expect(result).toContain('with("minAge", minAge):');
        });
    });
});
