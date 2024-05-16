/**
 * Basic DSL fixtures
 *
 * Simple testy DSL for testing fundamentals.
 */

// Export renamed items from simple.ts to avoid naming conflicts
export {
    basicTesty,
    simpleValidation,
    numericValidation,
    stringValidation,
    negatedValidation,
    compoundValidation,
    simpleDSL,
    simpleNodes
} from './simple.js';

// Export renamed items from with-msg.ts to avoid naming conflicts
export {
    msgTesty,
    simpleMessage,
    templateMessage,
    messageChains
} from './with-msg.js';
