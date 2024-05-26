#!/usr/bin/env node

// This is a simple test script to verify the config generator works
// Run with: node --loader ts-node/esm test-config-gen.js

import { generateConfig } from './src/config-generator.js';
import { resetConfig } from '@cmdr-dev/testy-shared';

async function main() {
  try {
    console.log('🧪 Testing Testy Config Generator\n');

    // Reset config to avoid JSON import issues
    resetConfig();

    const outputPath = await generateConfig({
      format: 'ts',
      output: './test-config.ts',
      force: true,
      minimal: false
    });

    console.log(`✅ Configuration file generated successfully at: ${outputPath}`);
  } catch (error) {
    console.error(`❌ Error: ${error.message}`);
    console.error(error.stack);
    process.exit(1);
  }
}

main();
