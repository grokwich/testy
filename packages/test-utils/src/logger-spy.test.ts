/**
 * Tests for the logger spy utilities.
 */

import { describe, it, expect, vi } from 'vitest';
import { createLogSpies, withLogSpies } from './logger-spy.js';

describe('Logger Spy Utilities', () => {
    describe('createLogSpies', () => {
        it('should create spies for all console methods', () => {
            const spies = createLogSpies();

            // Verify all expected methods are spied on
            expect(spies.debug).toBeDefined();
            expect(spies.info).toBeDefined();
            expect(spies.warn).toBeDefined();
            expect(spies.error).toBeDefined();
            expect(spies.log).toBeDefined();

            // Verify they are actual spies
            expect(vi.isMockFunction(spies.debug)).toBe(true);
            expect(vi.isMockFunction(spies.info)).toBe(true);
            expect(vi.isMockFunction(spies.warn)).toBe(true);
            expect(vi.isMockFunction(spies.error)).toBe(true);
            expect(vi.isMockFunction(spies.log)).toBe(true);
        });

        it('should reset all spies', () => {
            const spies = createLogSpies();

            // Call some console methods
            console.debug('Test debug');
            console.info('Test info');

            // Verify calls were recorded
            expect(spies.debug).toHaveBeenCalledWith('Test debug');
            expect(spies.info).toHaveBeenCalledWith('Test info');

            // Reset spies
            spies.reset();

            // Verify calls were reset
            expect(spies.debug).not.toHaveBeenCalled();
            expect(spies.info).not.toHaveBeenCalled();
        });

        it('should restore original console methods', () => {
            // Store original methods
            const originalDebug = console.debug;
            const originalInfo = console.info;

            // Create spies
            const spies = createLogSpies();

            // Verify console methods are mocked
            expect(console.debug).not.toBe(originalDebug);
            expect(console.info).not.toBe(originalInfo);

            // Restore original methods
            spies.restore();

            // Verify original methods are restored
            expect(console.debug).toBe(originalDebug);
            expect(console.info).toBe(originalInfo);
        });
    });

    describe('withLogSpies', () => {
        it('should provide spies to the callback function', () => {
            withLogSpies(spies => {
                // Verify spies are provided
                expect(spies.debug).toBeDefined();
                expect(spies.info).toBeDefined();
                expect(spies.warn).toBeDefined();
                expect(spies.error).toBeDefined();
                expect(spies.log).toBeDefined();

                // Use the spies
                console.error('Test error message');

                // Verify the spy captured the call
                expect(spies.error).toHaveBeenCalledWith('Test error message');
            });
        });

        it('should restore console methods after callback execution', () => {
            // Store original methods
            const originalDebug = console.debug;
            const originalInfo = console.info;

            withLogSpies(() => {
                // Verify console methods are mocked
                expect(console.debug).not.toBe(originalDebug);
                expect(console.info).not.toBe(originalInfo);
            });

            // Verify original methods are restored
            expect(console.debug).toBe(originalDebug);
            expect(console.info).toBe(originalInfo);
        });

        it('should restore console methods even if callback throws', () => {
            // Store original methods
            const originalDebug = console.debug;

            // Execute with a throwing callback
            try {
                withLogSpies(() => {
                    throw new Error('Test error');
                });
            } catch (error) {
                // Ignore the error
            }

            // Verify original methods are restored
            expect(console.debug).toBe(originalDebug);
        });

        it('should return the callback result', () => {
            const result = withLogSpies(() => 'test result');
            expect(result).toBe('test result');
        });
    });
});
