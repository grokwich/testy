/**
 * Context chain fixtures
 *
 * TestyDSL's with context variables.
 */

// Export renamed items from with-vars.ts to avoid naming conflicts
export {
    varTesty,
    x, min, max,
    singleVarContext,
    multiVarContext,
    messageWithContext,
    varChains
} from './with-vars.js';

// Export renamed items from with-obj.ts to avoid naming conflicts
export {
    objTesty,
    userObj,
    simpleObjectProperty,
    nestedObjectProperty,
    arrayProperty,
    objectChains
} from './with-obj.js';
