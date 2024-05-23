/**
 * Test fixtures for end-to-end validation testing.
 * This file contains various testy validation scenarios.
 */

import { assert, testy } from './testies.js';

// Test data - will be replaced with values from the test context
const testData = {
    validUser: null,
    invalidUser: null
};

// Simple validation that should pass
export function testSimpleValidation() {
    assert(true).msg("This assertion should pass");
}

// Validation with context that should pass
export function testValidUserAge() {
    assert(testData.validUser.age >= 18)
        .msg("User must be at least 18 years old, but was #{age}")
        .with("age", testData.validUser.age);
}

// Validation that should fail
export function testInvalidUserAge() {
    assert(testData.invalidUser.age >= 18)
        .msg("User must be at least 18 years old, but was #{age}")
        .with("age", testData.invalidUser.age);
}

// Validation with context arrow function
export function testContextArrowFunction() {
    testy(ctx => ctx.user.age >= 18)
        .msg("User must be at least 18 years old, but was #{age}")
        .with("age", ctx => ctx.user.age);
}

// Validation with mixed context (arrow and regular)
export function testMixedContextFunction() {
    testy(ctx => ctx.user.age >= ctx.minAge)
        .msg("User must be at least #{minAge} years old, but was #{age}")
        .with("age", ctx => ctx.user.age)
        .with("minAge", 18);
}
