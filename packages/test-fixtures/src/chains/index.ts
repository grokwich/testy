/**
 * Chain test fixtures
 *
 * This module exports various chain fixtures for testing.
 */

// Re-export all items from category directories with explicit imports to avoid naming conflicts
export * from './basic/index.js';
export * from './context/index.js';
export * from './errors/index.js';

// Group common types of fixtures for easier access
export const chains = {
    simple: {
        basic: () => import('./basic/simple.js').then(m => m.simpleVerification),
        withMessage: () => import('./basic/with-msg.js').then(m => m.simpleMessage)
    },
    context: {
        withVars: () => import('./context/with-vars.js').then(m => m.singleVarContext),
        withObj: () => import('./context/with-obj.js').then(m => m.simpleObjectProperty)
    },
    errors: {
        throws: () => import('./errors/throws.js').then(m => m.expectError),
        malformed: () => import('./errors/malformed.js').then(m => m.invalidMessage)
    }
};

// Sample data grouped by category
export const samples = {
    chains: {
        simple: () => import('./basic/simple.js').then(m => m.simpleChains),
        message: () => import('./basic/with-msg.js').then(m => m.messageChains),
        vars: () => import('./context/with-vars.js').then(m => m.varChains),
        objects: () => import('./context/with-obj.js').then(m => m.objectChains),
        throws: () => import('./errors/throws.js').then(m => m.throwsChains),
        malformed: () => import('./errors/malformed.js').then(m => m.malformedChains)
    },
    nodes: {
        simple: () => import('./basic/simple.js').then(m => m.simpleNodes)
    }
};
