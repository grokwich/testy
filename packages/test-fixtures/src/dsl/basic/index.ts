/**
 * Basic DSL fixtures
 *
 * Simple verification DSL for testing fundamentals.
 */

// Export renamed items from simple.ts to avoid naming conflicts
export {
    basicVerify,
    simpleVerification,
    numericVerification,
    stringVerification,
    negatedVerification,
    compoundVerification,
    simpleDSL,
    simpleNodes
} from './simple.js';

// Export renamed items from with-msg.ts to avoid naming conflicts
export {
    msgVerify,
    simpleMessage,
    templateMessage,
    messageChains
} from './with-msg.js';
