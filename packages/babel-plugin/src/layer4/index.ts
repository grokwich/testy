/**
 * Layer 4: Target Builder
 *
 * This layer is responsible for assembling TestyAST and expression
 * nodes into the final TestyTarget structure, and generating the
 * final TestyScript from the TestyTarget.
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

export {
    generateTestyScript,
    targetToScriptAST
} from './testy-script-generator.js';

// Re-export types that might be needed by other layers
import { TestyTarget, TestyAST } from '@cmdr-dev/testy-core';
export type { TestyTarget, TestyAST };
