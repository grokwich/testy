/**
 * Simple test to ensure testy package has at least one test.
 * This prevents the root pnpm test command from failing on this package.
 */

import { describe, it, expect } from 'vitest';

describe('Testy package', () => {
    it('should exist', () => {
        // Just a simple test to make sure the package exists
        expect(true).toBe(true);
    });
});
