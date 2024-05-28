/**
 * Basic tests for Node.js VM module execution.
 *
 * These tests demonstrate how to use the VM module to execute JavaScript code
 * in a controlled environment, which is useful for testing transformed code.
 */

import { describe, it, expect } from 'vitest';
import * as vm from 'node:vm';

describe('VM Script Execution', () => {
    it('should execute a simple script', () => {
        // Create a simple context with variables
        const context = { a: 2, b: 3, result: undefined };

        // Create and execute a script that uses those variables
        const script = new vm.Script('result = a + b;');
        script.runInNewContext(context);

        // Verify the script executed correctly
        expect(context.result).toBe(5);
    });

    it('should define and execute functions', () => {
        // Create a context for function definitions
        const context: {
            sum: ((a: number, b: number) => number) | undefined;
            multiply: ((a: number, b: number) => number) | undefined;
            callCount: number;
        } = {
            sum: undefined,
            multiply: undefined,
            callCount: 0
        };

        // Create and execute a script that defines functions
        const script = new vm.Script(`
            sum = (a, b) => {
                callCount++;
                return a + b;
            };
            multiply = (a, b) => {
                callCount++;
                return a * b;
            };
        `);
        script.runInNewContext(context);

        // Verify functions were defined
        expect(typeof context.sum).toBe('function');
        expect(typeof context.multiply).toBe('function');

        // Verify functions work correctly
        expect(context.sum?.(2, 3)).toBe(5);
        expect(context.multiply?.(2, 3)).toBe(6);
        expect(context.callCount).toBe(2);
    });

    it('should handle exports in scripts', () => {
        // Create a context with exports object
        const context = {
            exports: {},
            functionCalled: false
        };

        // Create and execute a script that defines and exports a function
        const script = new vm.Script(`
            function testFunction() {
                functionCalled = true;
            }

            // Export the function
            exports.testFunction = testFunction;
        `);
        script.runInNewContext(context);

        // Verify function was exported
        expect(typeof (context.exports as any).testFunction).toBe('function');

        // Call the exported function
        (context.exports as any).testFunction();

        // Verify function executed correctly
        expect(context.functionCalled).toBe(true);
    });
});
