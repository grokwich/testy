/**
 * Layer 4: Target Builder
 *
 * This layer is responsible for assembling TestyAST and expression
 * nodes into the final TestyTarget structure.
 */

export {
    compileTestyAST,
    buildTestyTarget
} from './target-builder.js';

export {
    validateInputs,
    validateFinalStructure,
    findRootNode,
    extractTemplateVariables
} from './target-validator.js';

export {
    handleBuilderError,
    createPlaceholderExpression,
    TestyBuilderError
} from './error-handling.js';

// Re-export script generator functions from layer5 for backward compatibility
export {
    generateTestyScript,
    targetToScriptAST
} from '../layer5/testy-script-generator.js';

// Re-export types that might be needed by other layers
import { TestyTarget, TestyAST } from '@cmdr-dev/testy-core';
export type { TestyTarget, TestyAST };
