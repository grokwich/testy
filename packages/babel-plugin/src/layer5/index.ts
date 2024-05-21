/**
 * Layer 5: Script Generator
 *
 * This layer is responsible for:
 * 1. Converting TestyTarget to optimized TestyScript format
 * 2. Generating the final __testy_validate call
 */

import plugin from './plugin.js';
export { generateTestyScript, targetToScriptAST } from './testy-script-generator.js';
export { plugin };

// Re-export plugin as default for backward compatibility
export default plugin;
