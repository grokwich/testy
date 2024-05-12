/**
 * Simple test cases for the testy verification chains.
 * This file is used by the integration test to check the Babel plugin.
 */

import { assert, testy } from './verify.js';

/**
 * Basic test cases
 */

// Simple assertion
if (1 < 2) {
    // This should pass
    assert(true).msg("This assertion will pass");
}

// Range checks
function checkRange(val: number) {
    // Verify value is in range
    assert(val > 0 && val < 100).msg(
        "Value #{val} should be between 0 and 100"
    ).with("val", val);
}

// Object property checks
const user = {
    name: "Test User",
    age: 30,
    isActive: true
};

assert(user.age >= 18).msg(
    "User #{name} must be an adult (age >= 18), but age is #{age}"
).with("name", user.name)
 .with("age", user.age);

// Negated assertion
assert(!(user.age < 18)).msg("User must be an adult");

// Complex condition
assert(
    user.isActive === true && user.age >= 18 && user.name.length > 0
).msg("User must be active, adult, and have a name");

// With expressions that use variables
const minAge = 18;
const maxAge = 65;
assert(user.age >= minAge && user.age <= maxAge)
    .msg("User age #{age} must be between #{min} and #{max}")
    .with("age", user.age)
    .with("min", minAge)
    .with("max", maxAge);

// Different instance
testy(user.name.length > 0).msg("Username cannot be empty");

// Expected exception
// assert(() => { throw new Error("Expected error"); }).throws(Error);
