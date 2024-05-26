/**
 * Logger spy utilities for testing.
 */
import { MockInstance } from 'vitest';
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
export declare function createLogSpies(): LogSpies;
/**
 * Execute a function with console spies and clean up afterward
 *
 * @param fn Function to execute with log spies
 * @returns The result of the function
 */
export declare function withLogSpies<T>(fn: (spies: LogSpies) => T): T;
export {};
