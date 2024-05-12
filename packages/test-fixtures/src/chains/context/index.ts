/**
 * Context chain fixtures
 *
 * Verification chains with context variables.
 */

// Export renamed items from with-vars.ts to avoid naming conflicts
export {
    varVerify,
    x, min, max,
    singleVarContext,
    multiVarContext,
    messageWithContext,
    varChains
} from './with-vars.js';

// Export renamed items from with-obj.ts to avoid naming conflicts
export {
    objVerify,
    userObj,
    simpleObjectProperty,
    nestedObjectProperty,
    arrayProperty,
    objectChains
} from './with-obj.js';
