/**
 * Logger spy utilities for testing.
 */
import { vi } from 'vitest';
/**
 * Create spies for all console methods used by the logger
 */
export function createLogSpies() {
    return {
        debug: vi.spyOn(console, 'debug'),
        info: vi.spyOn(console, 'info'),
        warn: vi.spyOn(console, 'warn'),
        error: vi.spyOn(console, 'error'),
        log: vi.spyOn(console, 'log'),
        reset() {
            this.debug.mockReset();
            this.info.mockReset();
            this.warn.mockReset();
            this.error.mockReset();
            this.log.mockReset();
        },
        restore() {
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
export function withLogSpies(fn) {
    const spies = createLogSpies();
    try {
        return fn(spies);
    }
    finally {
        spies.restore();
    }
}
