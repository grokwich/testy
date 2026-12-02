/**
 * Default Testy instances following conventional patterns.
 *
 * These provide sensible defaults for most applications:
 * - assert(): Production-safe assertions (always enabled)
 * - testy(): Development assertions (disabled in production)
 */

import { createTesty } from '@grokwich/testy-core';
import { getInstanceConfig } from '@grokwich/testy-shared';

/**
 * Production-safe assertions that remain active even in production builds.
 * Use for critical safety checks that prevent data corruption and security issues.
 *
 * @example
 * ```javascript
 * import { assert } from '@grokwich/testy';
 *
 * assert(userId && typeof userId === 'string')
 *     .msg("User ID must be valid string")
 *     .with("userId", userId);
 * ```
 */
export const assert = createTesty({
    name: 'assert',
    get enabled() {
        const config = getInstanceConfig('assert');
        // Convert mode to enabled boolean, defaulting to true if undefined
        return config.enabled ?? (config.mode !== 'disabled' && config.mode !== 'erased');
    }
});

/**
 * Development-enhanced assertions that are disabled in production builds.
 * Use for comprehensive validation and rich debugging in development/staging.
 *
 * @example
 * ```javascript
 * import { testy } from '@grokwich/testy';
 *
 * testy(validateComplexBusinessRules(order))
 *     .msg("Complex business validation failed")
 *     .with("order", order)
 *     .with("validationReport", getValidationReport(order));
 * ```
 */
export const testy = createTesty({
    name: 'testy',
    get enabled() {
        const config = getInstanceConfig('testy');
        // Convert mode to enabled boolean, defaulting to true if undefined
        return config.enabled ?? (config.mode !== 'disabled' && config.mode !== 'erased');
    }
});
