/**
 * Logger utilities for testing.
 */
import { LogLevel, Logger } from '../../shared/src/index.js';
/**
 * Log entry interface for storing captured log entries.
 */
export interface LogEntry {
    level: LogLevel;
    name: string;
    message: string;
    meta?: Record<string, any>;
}
/**
 * TestLogger class that combines logging and testing utilities.
 */
export declare class TestLogger {
    /**
     * The entries captured by this logger.
     */
    private entries;
    /**
     * The underlying logger.
     */
    readonly logger: Logger;
    /**
     * Create a new test logger.
     * @param name Logger name
     */
    constructor(name: string);
    /**
     * Clear all stored log entries.
     */
    clear(): void;
    /**
     * Get all log entries.
     */
    getEntries(): LogEntry[];
    /**
     * Get entries of a specific level.
     */
    getEntriesByLevel(level: LogLevel): LogEntry[];
    /**
     * Check if any entries contain the specified string in their message.
     */
    containsMessage(partialMessage: string): boolean;
    /**
     * Check if any entries match the given criteria.
     */
    containsEntry(criteria: Partial<LogEntry>): boolean;
    /**
     * Log a debug message.
     */
    debug(message: string, meta?: Record<string, any>): void;
    /**
     * Log an info message.
     */
    info(message: string, meta?: Record<string, any>): void;
    /**
     * Log a warning message.
     */
    warn(message: string, meta?: Record<string, any>): void;
    /**
     * Log an error message.
     */
    error(message: string, meta?: Record<string, any>): void;
}
/**
 * Create a new test logger.
 */
export declare function getTestLogger(name: string): TestLogger;
//# sourceMappingURL=logger-utils.d.ts.map