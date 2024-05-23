#!/usr/bin/env node

/**
 * Executable binary for the Testy CLI.
 * This file is the entry point when the CLI is run from the command line.
 */

import { runCLI } from '../dist/cli.js';

// Run the CLI with command line arguments
runCLI(process.argv);
