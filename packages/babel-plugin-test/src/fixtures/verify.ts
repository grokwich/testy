/**
 * Verification functions for examples.
 */

import { createVerify } from '@cmdr-dev/testy-core';

// Assertion that's enabled in all environments
export const assert = createVerify({
    name: 'assert',
    enabled: true
});

// Development-only verifications
export const testy = createVerify({
    name: 'testy',
    enabled: process.env.NODE_ENV !== 'production'
});
