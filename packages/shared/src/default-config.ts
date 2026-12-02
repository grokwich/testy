/**
 * Default Testy Configuration
 *
 * This file serves as the single source of truth for all default configuration values
 * in the Testy system. All components should import from this file to ensure consistency.
 */

import type { UnifiedTestyConfig } from './config.js';

/**
 * Default Testy configuration
 * This serves as the baseline configuration for all Testy installations
 */
export const defaultTestyConfig: UnifiedTestyConfig = {
  // Default runtime behavior (applies to all instances unless overridden)
  runtime: {
    mode: 'fail-fast', // 'erased' | 'disabled' | 'fail-fast' | 'report-fast'
    format: {
      colors: 'auto', // 'auto' (detect TTY) | true (always) | false (never)
      formatter: 'default', // 'default' | 'graph'
    },
  },

  // Babel plugin configuration
  babel: {
    clientFactories: {
      modulePatterns: ["testy", "testies"],
      functionNames: ["getTesty"]
    },
    directImports: {
      modulePatterns: ["testy", "testies"],
      functionNames: ["assert", "testy"]
    },
    debug: {
      logBindingResolution: false
    }
  },

  // CLI tool configuration
  cli: {
    defaultExtensions: [".js", ".jsx", ".ts", ".tsx", ".mjs", ".cjs"],
    defaultModuleFormat: "auto"
  },

  // Environment-specific instance overrides
  environments: {
    production: {
      testy: { mode: 'erased' },      // Zero-overhead removal
      assert: { mode: 'report-fast' }  // Report but don't throw
    },
    staging: {
      // Default behavior for staging
      assert: { mode: 'fail-fast' },
      testy: { mode: 'fail-fast' }
    },
    development: {
      // Full validation enabled
      // (inherits defaults, no overrides needed)
    },
    local: {
      // Enhanced formatting for local development
      format: {
        formatter: 'graph'
      }
    }
  }
};
