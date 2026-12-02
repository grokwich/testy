/**
 * Validation functions for examples.
 */

import { createTesty } from '@grokwich/testy-core';

// Assertion that's enabled in all environments
export const assert = createTesty({
    name: 'assert',
    enabled: true
});

// Development-only validations
export const testy = createTesty({
    name: 'testy',
    enabled: process.env.NODE_ENV !== 'production'
});
