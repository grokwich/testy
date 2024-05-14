/**
 * Logger utilities for testing.
 */

import {
    LogLevel,
    LogProcessor,
    getLogger,
    Logger,
    defaultProcessor
} from './test-helpers/logger-mock.js';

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
export class TestLogger {
    /**
     * The entries captured by this logger.
     */
    private entries: LogEntry[] = [];

    /**
     * The underlying logger.
     */
    public readonly logger: Logger;

    /**
     * Create a new test logger.
     * @param name Logger name
     */
    constructor(name: string) {
        // Create a processor that captures entries and also writes to console
        const processor: LogProcessor = (level, name, message, meta) => {
            // Store for verification
            this.entries.push({ level, name, message, meta });

            // Also write to console for visibility
            defaultProcessor(level, name, message, meta);
        };

        // Create logger with our processor
        this.logger = getLogger(name, LogLevel.DEBUG, processor);
    }

    /**
     * Clear all stored log entries.
     */
    clear(): void {
        this.entries = [];
    }

    /**
     * Get all log entries.
     */
    getEntries(): LogEntry[] {
        return [...this.entries];
    }

    /**
     * Get entries of a specific level.
     */
    getEntriesByLevel(level: LogLevel): LogEntry[] {
        return this.entries.filter(entry => entry.level === level);
    }

    /**
     * Check if any entries contain the specified string in their message.
     */
    containsMessage(partialMessage: string): boolean {
        return this.entries.some(entry => entry.message.includes(partialMessage));
    }

    /**
     * Check if any entries match the given criteria.
     */
    containsEntry(criteria: Partial<LogEntry>): boolean {
        return this.entries.some(entry => {
            // Check each specified criterion
            if (criteria.level && entry.level !== criteria.level) return false;
            if (criteria.name && entry.name !== criteria.name) return false;
            if (criteria.message && !entry.message.includes(criteria.message)) return false;

            // If meta is specified, check that all specified keys match
            if (criteria.meta && entry.meta) {
                for (const [key, value] of Object.entries(criteria.meta)) {
                    // Skip if key is missing or value doesn't match
                    if (!(key in entry.meta) || entry.meta[key] !== value) {
                        return false;
                    }
                }
            }

            return true;
        });
    }

    /**
     * Log a debug message.
     */
    debug(message: string, meta?: Record<string, any>): void {
        this.logger.debug(message, meta);
    }

    /**
     * Log an info message.
     */
    info(message: string, meta?: Record<string, any>): void {
        this.logger.info(message, meta);
    }

    /**
     * Log a warning message.
     */
    warn(message: string, meta?: Record<string, any>): void {
        this.logger.warn(message, meta);
    }

    /**
     * Log an error message.
     */
    error(message: string, meta?: Record<string, any>): void {
        this.logger.error(message, meta);
    }
}

/**
 * Create a new test logger.
 */
export function getTestLogger(name: string): TestLogger {
    return new TestLogger(name);
}
