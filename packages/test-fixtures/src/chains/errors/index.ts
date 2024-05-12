/**
 * Error chain fixtures
 *
 * Verification chains with expected errors.
 */

// Export renamed items from throws.ts to avoid naming conflicts
export {
    errVerify,
    ValidationError,
    validateEmail,
    expectError,
    expectSpecificError,
    throwsChains
} from './throws.js';

// Export renamed items from malformed.ts to avoid naming conflicts
export {
    malVerify,
    missingWithArg,
    invalidMessage,
    circularReference,
    malformedChains
} from './malformed.js';
