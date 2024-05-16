/**
 * Verification functions for examples.
 */

import { createTesty } from '@cmdr-dev/testy-core';

// Assertion that's enabled in all environments
export const assert = createTesty({
    name: 'assert',
    enabled: true
});

// Development-only verifications
export const testy = createTesty({
    name: 'testy',
    enabled: process.env.NODE_ENV !== 'production'
});
