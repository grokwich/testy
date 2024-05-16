/**
 * Error chain fixtures
 *
 * TestyDSL's with expected errors.
 */

// Export renamed items from throws.ts to avoid naming conflicts
export {
    errTesty,
    ValidationError,
    validateEmail,
    expectError,
    expectSpecificError,
    throwsChains
} from './throws.js';

// Export renamed items from malformed.ts to avoid naming conflicts
export {
    malTesty,
    missingWithArg,
    invalidMessage,
    circularReference,
    malformedChains
} from './malformed.js';
