/**
 * GraphFormatter Demo
 *
 * This script demonstrates the actual formatted output from various error scenarios using the new GraphFormatter.
 * Uses real __testy_validate() to generate authentic ValidationError instances.
 * Run with: cd packages/runtime && npx tsx src/tests/DefaultFormatter.demo.ts
 */

import { ValidationError } from '@cmdr-dev/testy-core';
import type { TestyScript } from '@cmdr-dev/testy-core';
import { __testy_validate } from '../layer6/validation.js';
import { GraphFormatter } from '../layer6/graph-formatter.js';

console.log('='.repeat(80));
console.log('GraphFormatter Output Examples (Real Validation Errors)');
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

// Example 1: Simple validation error
console.log('\n📝 Example 1: Simple comparison failure');
console.log('-'.repeat(50));

const script1: TestyScript = {
    testy: {
        code: "user.age >= 18",
        loc: [1, 1],
        nodes: {
            1: [null, null, (ctx, res) => res[2] >= res[3]],
            2: [1, [0, 8], (ctx, res) => res[4].age],
            3: [1, [12, 2], (ctx, res) => 18],
            4: [2, [0, 4], (ctx, res) => ctx.user]
        }
    },
    with: [],
    msg: {
        template: "User must be at least 18 years old",
        loc: [2, 1]
    }
};

const error1 = captureValidationError(script1, {
    user: { id: "123", name: "Alice", age: 16 }
});
console.log(GraphFormatter.format(error1));

// Example 2: Complex boolean logic with context and template message
console.log('\n📝 Example 2: Complex boolean with context and template message');
console.log('-'.repeat(50));

const script2: TestyScript = {
    testy: {
        code: "user.age >= minAge && user.status === \"active\"",
        loc: [1, 1],
        nodes: {
            1: [null, null, (ctx, res) => res[2] && res[3]],
            2: [1, [0, 18], (ctx, res) => res[4] >= res[5]],
            3: [1, [22, 25], (ctx, res) => res[6] === res[7]],
            4: [2, [0, 8], (ctx, res) => res[8].age],
            5: [2, [12, 6], (ctx, res) => ctx.minAge],
            6: [3, [22, 11], (ctx, res) => res[9].status],
            7: [3, [37, 8], (ctx, res) => "active"],
            8: [4, [0, 4], (ctx, res) => ctx.user],
            9: [6, [22, 4], (ctx, res) => ctx.user]
        }
    },
    with: [
        {
            name: "minAge",
            code: "21",
            loc: [2, 1],
            nodes: {
                10: [null, null, (ctx, res) => 21]
            }
        },
        {
            name: "userName",
            code: "user.name",
            loc: [3, 1],
            nodes: {
                11: [null, null, (ctx, res) => res[12].name],
                12: [11, [0, 4], (ctx, res) => ctx.user]
            }
        },
        {
            name: "userAge",
            code: "user.age",
            loc: [4, 1],
            nodes: {
                13: [null, null, (ctx, res) => res[14].age],
                14: [13, [0, 4], (ctx, res) => ctx.user]
            }
        }
    ],
    msg: {
        template: "User #{userName} (age #{userAge}) must be at least #{minAge}",
        loc: [5, 1]
    }
};

const error2 = captureValidationError(script2, {
    user: { name: 'Alice', age: 16, status: 'pending' }
});
console.log(GraphFormatter.format(error2));

// Example 3: Function call with parameters
console.log('\n📝 Example 3: Function call with parameters');
console.log('-'.repeat(50));

const script3: TestyScript = {
    testy: {
        code: "calculateScore(user.stats, multiplier * 2, config.bonuses) > threshold",
        loc: [1, 1],
        nodes: {
            1: [null, null, (ctx, res) => res[2] > res[3]],
            2: [1, [0, 58], (ctx, res) => res[4](res[5], res[6], res[7])],
            3: [1, [62, 9], (ctx, res) => ctx.threshold],
            4: [2, [0, 14], (ctx, res) => ctx.calculateScore],
            5: [2, [15, 10], (ctx, res) => res[8].stats],
            6: [2, [27, 13], (ctx, res) => res[9] * res[10]],
            7: [2, [42, 14], (ctx, res) => res[11].bonuses],
            8: [5, [15, 4], (ctx, res) => ctx.user],
            9: [6, [27, 10], (ctx, res) => ctx.multiplier],
            10: [6, [40, 1], (ctx, res) => 2],
            11: [7, [42, 6], (ctx, res) => ctx.config]
        }
    },
    with: [],
    msg: {
        template: "Score must exceed threshold",
        loc: [2, 1]
    }
};

const error3 = captureValidationError(script3, {
    calculateScore: (stats: any, mult: number, bonuses: any[]) => 85,
    user: { name: 'User', stats: { wins: 12, losses: 8, draws: 3 } },
    multiplier: 2,
    config: { bonuses: [5, 10, 15] },
    threshold: 100
});
console.log(GraphFormatter.format(error3));

// Example 4: Error with large objects (should trigger DUMP)
console.log('\n📝 Example 4: Large objects triggering DUMP section');
console.log('-'.repeat(50));

const script4: TestyScript = {
    testy: {
        code: "user.permissions.includes(\"admin\")",
        loc: [1, 1],
        nodes: {
            1: [null, null, (ctx, res) => res[2].includes(res[3])],
            2: [1, [0, 16], (ctx, res) => res[4].permissions],
            3: [1, [26, 7], (ctx, res) => "admin"],
            4: [2, [0, 4], (ctx, res) => ctx.user]
        }
    },
    with: [],
    msg: {
        template: "Complex validation failed",
        loc: [2, 1]
    }
};

const error4 = captureValidationError(script4, {
    user: {
        id: "123",
        name: "Alice",
        age: 16,
        permissions: ["read", "write", "delete_own", "create_draft"],
        metadata: {
            lastLogin: "2024-01-15T10:30:00Z",
            department: "Engineering",
            settings: { theme: "dark", notifications: true }
        }
    }
});
console.log(GraphFormatter.format(error4));

// Example 5: Multiple context variables with template highlighting
console.log('\n📝 Example 5: Template message with #{} variable highlighting');
console.log('-'.repeat(50));

const script5: TestyScript = {
    testy: {
        code: "age >= minAge && role === \"admin\"",
        loc: [1, 1],
        nodes: {
            1: [null, null, (ctx, res) => res[2] && res[3]],
            2: [1, [0, 13], (ctx, res) => res[4] >= res[5]],
            3: [1, [17, 15], (ctx, res) => res[6] === res[7]],
            4: [2, [0, 3], (ctx, res) => ctx.age],
            5: [2, [7, 6], (ctx, res) => ctx.minAge],
            6: [3, [17, 4], (ctx, res) => ctx.role],
            7: [3, [25, 7], (ctx, res) => "admin"]
        }
    },
    with: [
        {
            name: "age",
            code: "user.age",
            loc: [2, 1],
            nodes: {
                8: [null, null, (ctx, res) => res[9].age],
                9: [8, [0, 4], (ctx, res) => ctx.user]
            }
        },
        {
            name: "minAge",
            code: "18",
            loc: [3, 1],
            nodes: {
                10: [null, null, (ctx, res) => 18]
            }
        },
        {
            name: "role",
            code: "user.role",
            loc: [4, 1],
            nodes: {
                11: [null, null, (ctx, res) => res[12].role],
                12: [11, [0, 4], (ctx, res) => ctx.user]
            }
        }
    ],
    msg: {
        template: "User must be #{role} and at least #{minAge} years old (currently #{age})",
        loc: [5, 1]
    }
};

const error5 = captureValidationError(script5, {
    user: { age: 16, role: "user" }
});
console.log(GraphFormatter.format(error5));

// Example 6: Array validation with proper identifier constraint compliance
console.log('\n📝 Example 6: Array length validation');
console.log('-'.repeat(50));

const script6: TestyScript = {
    testy: {
        code: "items.length <= maxItems",
        loc: [1, 1],
        nodes: {
            1: [null, null, (ctx, res) => res[2] <= res[3]],
            2: [1, [0, 12], (ctx, res) => res[4].length],
            3: [1, [16, 8], (ctx, res) => ctx.maxItems],
            4: [2, [0, 5], (ctx, res) => ctx.items]
        }
    },
    with: [
        {
            name: "itemCount",
            code: "items.length",
            loc: [2, 1],
            nodes: {
                5: [null, null, (ctx, res) => res[6].length],
                6: [5, [0, 5], (ctx, res) => ctx.items]
            }
        }
    ],
    msg: {
        template: "Too many items: #{itemCount}/#{maxItems}",
        loc: [3, 1]
    }
};

const error6 = captureValidationError(script6, {
    items: [1, 2, 3, 4, 5, 6, 7, 8, 9, 10],
    maxItems: 5
});
console.log(GraphFormatter.format(error6));

console.log('\n' + '='.repeat(80));
console.log('End of GraphFormatter Examples (Real Validation Errors)');
console.log('='.repeat(80));
