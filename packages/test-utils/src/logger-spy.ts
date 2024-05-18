/**
 * Logger spy utilities for testing.
 */

import { MockInstance, vi } from 'vitest';

/**
 * Type for console method spy
 */
type ConsoleSpy = MockInstance<[message?: any, ...optionalParams: any[]], void>;

/**
 * Interface for console log spies
 */
export interface LogSpies {
    debug: ConsoleSpy;
    info: ConsoleSpy;
    warn: ConsoleSpy;
    error: ConsoleSpy;
    log: ConsoleSpy;

    reset(): void;
    restore(): void;
}

/**
 * Create spies for all console methods used by the logger
 */
export function createLogSpies(): LogSpies {
    return {
        debug: vi.spyOn(console, 'debug'),
        info: vi.spyOn(console, 'info'),
        warn: vi.spyOn(console, 'warn'),
        error: vi.spyOn(console, 'error'),
        log: vi.spyOn(console, 'log'),

        reset(): void {
            this.debug.mockReset();
            this.info.mockReset();
            this.warn.mockReset();
            this.error.mockReset();
            this.log.mockReset();
        },

        restore(): void {
            this.debug.mockRestore();
            this.info.mockRestore();
            this.warn.mockRestore();
            this.error.mockRestore();
            this.log.mockRestore();
        }
    };
}

/**
 * Execute a function with console spies and clean up afterward
 *
 * @param fn Function to execute with log spies
 * @returns The result of the function
 */
export function withLogSpies<T>(fn: (spies: LogSpies) => T): T {
    const spies = createLogSpies();
    try {
        return fn(spies);
    } finally {
        spies.restore();
    }
}
