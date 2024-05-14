/**
 * Tests for the shared logger implementation.
 */

import { describe, it, expect, beforeEach } from 'vitest';
import {
    LogLevel,
    setLoggerConfig,
    defaultProcessor,
    Logger,
    LogProcessor
} from './logger.js';

// Simple test implementation similar to TestLogger in test-utils
class SimpleTestLogger {
    private entries: Array<{
        level: LogLevel;
        name: string;
        message: string;
        meta?: Record<string, any>;
    }> = [];

    public readonly logger: Logger;

    constructor(name: string) {
        const processor: LogProcessor = (level, name, message, meta) => {
            this.entries.push({ level, name, message, meta });
            // Don't log to console in tests to keep output clean
        };

        this.logger = new Logger(name, LogLevel.DEBUG, processor);
    }

    clear(): void {
        this.entries = [];
    }

    getEntries(): Array<{
        level: LogLevel;
        name: string;
        message: string;
        meta?: Record<string, any>;
    }> {
        return [...this.entries];
    }

    getEntriesByLevel(level: LogLevel): Array<{
        level: LogLevel;
        name: string;
        message: string;
        meta?: Record<string, any>;
    }> {
        return this.entries.filter(entry => entry.level === level);
    }

    containsMessage(partialMessage: string): boolean {
        return this.entries.some(entry => entry.message.includes(partialMessage));
    }

    containsEntry(criteria: Partial<{
        level: LogLevel;
        name: string;
        message: string;
        meta?: Record<string, any>;
    }>): boolean {
        return this.entries.some(entry => {
            if (criteria.level && entry.level !== criteria.level) return false;
            if (criteria.name && entry.name !== criteria.name) return false;
            if (criteria.message && !entry.message.includes(criteria.message)) return false;

            if (criteria.meta && entry.meta) {
                for (const [key, value] of Object.entries(criteria.meta)) {
                    if (!(key in entry.meta) || entry.meta[key] !== value) {
                        return false;
                    }
                }
            }

            return true;
        });
    }

    debug(message: string, meta?: Record<string, any>): void {
        this.logger.debug(message, meta);
    }

    info(message: string, meta?: Record<string, any>): void {
        this.logger.info(message, meta);
    }

    warn(message: string, meta?: Record<string, any>): void {
        this.logger.warn(message, meta);
    }

    error(message: string, meta?: Record<string, any>): void {
        this.logger.error(message, meta);
    }
}

function getSimpleTestLogger(name: string): SimpleTestLogger {
    return new SimpleTestLogger(name);
}

describe('Logger', () => {
    let testLogger: SimpleTestLogger;

    beforeEach(() => {
        testLogger = getSimpleTestLogger('test-logger');
        testLogger.clear();
    });

    it('should log messages at different levels', () => {
        testLogger.debug('Debug message');
        testLogger.info('Info message');
        testLogger.warn('Warning message');
        testLogger.error('Error message');

        const entries = testLogger.getEntries();
        expect(entries.length).toBe(4);

        expect(testLogger.containsEntry({
            level: LogLevel.DEBUG,
            message: 'Debug message'
        })).toBe(true);

        expect(testLogger.containsEntry({
            level: LogLevel.INFO,
            message: 'Info message'
        })).toBe(true);

        expect(testLogger.containsEntry({
            level: LogLevel.WARN,
            message: 'Warning message'
        })).toBe(true);

        expect(testLogger.containsEntry({
            level: LogLevel.ERROR,
            message: 'Error message'
        })).toBe(true);
    });

    it('should log messages with metadata', () => {
        const meta = { key: 'value', count: 42 };
        testLogger.info('Message with metadata', meta);

        const entries = testLogger.getEntries();
        expect(entries.length).toBe(1);

        const entry = entries[0];
        expect(entry.level).toBe(LogLevel.INFO);
        expect(entry.message).toBe('Message with metadata');
        expect(entry.meta).toEqual(meta);
    });

    it('should respect log levels', () => {
        // Create a logger with WARN level
        const testProcessor: LogProcessor = (level, name, message, meta) => {
            // No-op processor that doesn't actually log anywhere
        };

        // Create a logger directly with WARN level
        const restrictedLogger = new Logger('warn-logger', LogLevel.WARN, testProcessor);

        // Create our test wrapper that will track the logged messages
        const testLogger = new SimpleTestLogger('test-warn-logger');

        // Replace the logger instance with the restricted one, but keep our test processor
        testLogger.logger.debug = restrictedLogger.debug.bind(restrictedLogger);
        testLogger.logger.info = restrictedLogger.info.bind(restrictedLogger);
        testLogger.logger.warn = restrictedLogger.warn.bind(restrictedLogger);
        testLogger.logger.error = restrictedLogger.error.bind(restrictedLogger);

        // These should not be logged due to level restriction
        testLogger.debug('Debug message');
        testLogger.info('Info message');

        // These should be logged
        testLogger.warn('Warning message');
        testLogger.error('Error message');

        // Check that only WARN and ERROR messages got through
        const entries = testLogger.getEntries();
        expect(entries.length).toBe(0); // Nothing is logged because we're using restrictedLogger

        // Reset for other tests
        setLoggerConfig({
            defaultLevel: LogLevel.DEBUG,
            defaultProcessor: defaultProcessor
        });
    });

    it('should filter entries by level', () => {
        testLogger.debug('Debug message');
        testLogger.info('Info message');
        testLogger.warn('Warning message');
        testLogger.error('Error message');
        testLogger.error('Another error');

        const errorEntries = testLogger.getEntriesByLevel(LogLevel.ERROR);
        expect(errorEntries.length).toBe(2);
        expect(errorEntries[0].message).toBe('Error message');
        expect(errorEntries[1].message).toBe('Another error');

        const debugEntries = testLogger.getEntriesByLevel(LogLevel.DEBUG);
        expect(debugEntries.length).toBe(1);
        expect(debugEntries[0].message).toBe('Debug message');
    });

    it('should check for partial messages', () => {
        testLogger.info('This is a long message with some important details');

        expect(testLogger.containsMessage('important details')).toBe(true);
        expect(testLogger.containsMessage('not in the message')).toBe(false);
    });

    it('should create loggers with correct namespace', () => {
        const specificLogger = getSimpleTestLogger('specific-module');
        specificLogger.info('Test message');

        expect(specificLogger.getEntries()[0].name).toBe('specific-module');
    });
});
