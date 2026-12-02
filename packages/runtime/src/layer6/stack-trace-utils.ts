/**
 * Stack trace utilities for extracting Testy call locations
 */

import type { ValidationError } from '@cmdr-dev/testy-core';

/**
 * Extract the source location of the testy() call from stack trace
 */
export function extractTestyCallLocation(error: ValidationError): string {
    try {
        // Use the stack captured when the ValidationError was created inside __testy_validate,
        // not a fresh one (which would point at the formatter itself)
        const stack = error.stack;
        if (!stack) {
            return buildFallbackLocation(error);
        }

        const lines = stack.split('\n');

        // Strategy 1: Find frame with __testy_validate, then take the next one (caller)
        for (let i = 0; i < lines.length - 1; i++) {
            if (lines[i].includes('__testy_validate')) {
                const callerFrame = lines[i + 1];
                const location = parseStackFrame(callerFrame);
                if (location) {
                    return location;
                }
            }
        }

        // Strategy 2: If no __testy_validate frame, look for user code frames
        // Skip the message line and the error constructor frames
        for (let i = 3; i < lines.length; i++) {
            const frame = lines[i];
            const location = parseStackFrame(frame);
            if (location && !isInternalFrame(location)) {
                return location;
            }
        }
    } catch {
        // Stack analysis failed, fall back to known location info
    }

    return buildFallbackLocation(error);
}

/**
 * Check if a location represents an internal Node.js or runtime frame
 */
function isInternalFrame(location: string): boolean {
    return location.includes('node:internal/') ||
           location.includes('ModuleJob.run') ||
           location.includes('CustomizedModuleLoader.import') ||
           location.includes('loadESM') ||
           location.includes('handleMainPromise');
}

/**
 * Parse a stack frame line and extract file location information
 */
function parseStackFrame(frame: string): string | null {
    if (!frame) return null;

    // Handle different stack frame formats:
    // Node.js: "    at functionName (/path/to/file.js:line:col)"
    // Node.js: "    at /path/to/file.js:line:col"
    // Node.js: "    at <anonymous> (/path/to/file.js:line:col)"

    // Look for pattern: (path:line:col) or path:line:col at end
    const locationMatch = frame.match(/\(([^)]+:\d+:\d+)\)$/) ||
                         frame.match(/at\s+([^()\s]+:\d+:\d+)$/);

    if (locationMatch) {
        return `at ${locationMatch[1]}`;
    }

    // Alternative pattern: look for any file path with line:col
    const pathMatch = frame.match(/([^()\s]+\.(?:js|ts|jsx|tsx|mjs|cjs):\d+:\d+)/);
    if (pathMatch) {
        return `at ${pathMatch[1]}`;
    }

    return null;
}

/**
 * Build fallback location using known TestyScript location info
 */
function buildFallbackLocation(error: ValidationError): string {
    const [line, col] = error.failedTarget?.testy?.loc || [0, 0];
    return `at <unknown-file>:${line}:${col}`;
}
