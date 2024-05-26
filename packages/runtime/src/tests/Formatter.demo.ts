/**
 * Formatter Comparison Demo
 *
 * This script demonstrates the differences between DefaultFormatter and GraphFormatter
 * using the same validation error data formatted by both formatters.
 * Run with: cd packages/runtime && npx tsx src/tests/Formatter.demo.ts
 */

import { ValidationError } from '@cmdr-dev/testy-core';
import type { TestyScript } from '@cmdr-dev/testy-core';
import { __testy_validate } from '../layer6/validation.js';
import { DefaultFormatter } from '../layer6/default-formatter.js';
import { GraphFormatter } from '../layer6/graph-formatter.js';
import { overrideTestyConfig } from '@cmdr-dev/testy-shared';

// Ensure colors are enabled for the demo
overrideTestyConfig({
    format: {
        colors: true
    }
});

console.log('='.repeat(80));
console.log('Formatter Comparison: DefaultFormatter vs GraphFormatter');
console.log('='.repeat(80));

/**
 * Helper function to execute validation and capture the error
 */
function captureValidationError(script: TestyScript, context: Record<string, any> = {}): ValidationError {
    try {
        __testy_validate(script, context);
        throw new Error('Expected validation to fail, but it passed');
    } catch (error) {
        if (error instanceof ValidationError) {
            return error;
        }
        throw error; // Re-throw non-validation errors
    }
}

/**
 * Display both formatter outputs for the same error
 */
function compareFormatters(title: string, error: ValidationError) {
    console.log(`\n📝 ${title}`);
    console.log('-'.repeat(60));

    console.log('\n🔹 DefaultFormatter Output (Simple, Step-by-Step):');
    console.log('─'.repeat(50));
    console.log(DefaultFormatter.format(error));

    console.log('\n🔸 GraphFormatter Output (Visual Tree):');
    console.log('─'.repeat(50));
    console.log(GraphFormatter.format(error));
}

// Example 1: Simple age validation
console.log('\n📝 Example 1: Simple age validation');
console.log('-'.repeat(60));

const simpleScript: TestyScript = {
    testy: {
        code: "ctx.user.age >= 18",
        loc: [15, 4],
        nodes: {
            1: [null, null, (ctx, res) => res[2] >= res[3]],
            2: [1, [0, 12], (ctx, res) => res[4].age],
            3: [1, [16, 2], (ctx, res) => 18],
            4: [2, [0, 8], (ctx, res) => ctx.user]
        }
    },
    with: [],
    msg: {
        template: "User must be at least 18 years old",
        loc: [16, 4]
    }
};

const simpleError = captureValidationError(simpleScript, {
    user: { id: "123", name: "Alice", age: 16 }
});

console.log('\n🔹 DefaultFormatter Output (Simple, Step-by-Step):');
console.log('─'.repeat(50));
console.log(DefaultFormatter.format(simpleError));

console.log('\n🔸 GraphFormatter Output (Visual Tree):');
console.log('─'.repeat(50));
console.log(GraphFormatter.format(simpleError));

// Example 2: With context variables and template
console.log('\n📝 Example 2: Context variables with template message');
console.log('-'.repeat(60));

const contextScript: TestyScript = {
    testy: {
        code: "ctx.user.age >= ctx.minAge",
        loc: [20, 4],
        nodes: {
            1: [null, null, (ctx, res) => res[2] >= res[3]],
            2: [1, [0, 12], (ctx, res) => res[4].age],
            3: [1, [16, 10], (ctx, res) => ctx.minAge],
            4: [2, [0, 8], (ctx, res) => ctx.user]
        }
    },
    with: [
        {
            name: "minAge",
            code: "ctx.CONFIG.MIN_USER_AGE",
            loc: [21, 4],
            nodes: {
                5: [null, null, (ctx, res) => res[6].MIN_USER_AGE],
                6: [5, [4, 6], (ctx, res) => ctx.CONFIG]
            }
        },
        {
            name: "userName",
            code: "ctx.user.name",
            loc: [22, 4],
            nodes: {
                7: [null, null, (ctx, res) => res[8].name],
                8: [7, [4, 4], (ctx, res) => ctx.user]
            }
        }
    ],
    msg: {
        template: "User #{userName} (age #{userAge}) must be at least #{minAge}",
        loc: [23, 4]
    }
};

const contextError = captureValidationError(contextScript, {
    user: { id: "456", name: "Bob", age: 16 },
    CONFIG: { MIN_USER_AGE: 21 },
    userAge: 16  // Added for template resolution
});

console.log('\n🔹 DefaultFormatter Output (Simple, Step-by-Step):');
console.log('─'.repeat(50));
console.log(DefaultFormatter.format(contextError));

console.log('\n🔸 GraphFormatter Output (Visual Tree):');
console.log('─'.repeat(50));
console.log(GraphFormatter.format(contextError));

// Example 3: Complex objects (triggers DUMP)
console.log('\n📝 Example 3: Complex objects triggering DUMP section');
console.log('-'.repeat(60));

const complexScript: TestyScript = {
    testy: {
        code: "ctx.user.permissions.includes(\"admin\")",
        loc: [30, 4],
        nodes: {
            1: [null, null, (ctx, res) => res[2].includes(res[3])],
            2: [1, [0, 20], (ctx, res) => res[4].permissions],
            3: [1, [30, 7], (ctx, res) => "admin"],
            4: [2, [4, 4], (ctx, res) => ctx.user]
        }
    },
    with: [],
    msg: {
        template: "User requires admin permissions",
        loc: [31, 4]
    }
};

const complexError = captureValidationError(complexScript, {
    user: {
        id: "789",
        name: "Charlie",
        age: 25,
        permissions: ["read", "write", "delete_own"],
        metadata: {
            lastLogin: "2024-01-15T10:30:00Z",
            department: "Engineering",
            settings: { theme: "dark", notifications: true },
            projects: ["project_a", "project_b", "project_c"]
        }
    }
});

console.log('\n🔹 DefaultFormatter Output (Simple, Step-by-Step):');
console.log('─'.repeat(50));
console.log(DefaultFormatter.format(complexError));

console.log('\n🔸 GraphFormatter Output (Visual Tree):');
console.log('─'.repeat(50));
console.log(GraphFormatter.format(complexError));

console.log('\n' + '='.repeat(80));
console.log('Key Differences Summary:');
console.log('='.repeat(80));
console.log(`
🔹 DefaultFormatter:
   - Simple, numbered steps (1. 2. 3. ...)
   - Linear, sequential format
   - No colors (mono-colored for CI/logging)
   - Uses → for evaluation and ✗ for failures
   - Friendly for text-based environments

🔸 GraphFormatter:
   - Visual tree structure with connectors (├─ └─ │)
   - Hierarchical representation
   - Colored output with highlighting
   - Uses ❌ for failures
   - Rich visual debugging experience

Both formatters:
   - Support DUMP sections for large objects
   - Resolve #{variable} templates
   - Show stack trace locations
   - Handle context (with() clauses)
   - Use same truncation and value formatting rules
`);

console.log('='.repeat(80));
