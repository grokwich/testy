/**
 * Tests for the logger utilities.
 */

import { describe, it, expect, beforeEach } from 'vitest';
// Import from our local mock implementation
import { LogLevel } from './test-helpers/logger-mock.js';
import { TestLogger, getTestLogger } from './logger-utils.js';

describe('TestLogger', () => {
    let testLogger: TestLogger;

    beforeEach(() => {
        testLogger = getTestLogger('test-logger');
        testLogger.clear();
    });

    it('should create a logger with the specified name', () => {
        expect(testLogger.getEntries()).toHaveLength(0);
        testLogger.info('Test message');

        const entries = testLogger.getEntries();
        expect(entries).toHaveLength(1);
        expect(entries[0].name).toBe('test-logger');
    });

    it('should capture logs at different levels', () => {
        testLogger.debug('Debug message');
        testLogger.info('Info message');
        testLogger.warn('Warning message');
        testLogger.error('Error message');

        const entries = testLogger.getEntries();
        expect(entries).toHaveLength(4);

        expect(entries[0].level).toBe(LogLevel.DEBUG);
        expect(entries[0].message).toBe('Debug message');

        expect(entries[1].level).toBe(LogLevel.INFO);
        expect(entries[1].message).toBe('Info message');

        expect(entries[2].level).toBe(LogLevel.WARN);
        expect(entries[2].message).toBe('Warning message');

        expect(entries[3].level).toBe(LogLevel.ERROR);
        expect(entries[3].message).toBe('Error message');
    });

    it('should store metadata with log entries', () => {
        const meta = { user: 'test', id: 123 };
        testLogger.info('Message with metadata', meta);

        const entries = testLogger.getEntries();
        expect(entries).toHaveLength(1);
        expect(entries[0].meta).toEqual(meta);
    });

    it('should filter entries by level', () => {
        testLogger.debug('Debug message');
        testLogger.info('Info message');
        testLogger.warn('Warning message');
        testLogger.error('Error message 1');
        testLogger.error('Error message 2');

        const debugEntries = testLogger.getEntriesByLevel(LogLevel.DEBUG);
        expect(debugEntries).toHaveLength(1);
        expect(debugEntries[0].message).toBe('Debug message');

        const errorEntries = testLogger.getEntriesByLevel(LogLevel.ERROR);
        expect(errorEntries).toHaveLength(2);
        expect(errorEntries[0].message).toBe('Error message 1');
        expect(errorEntries[1].message).toBe('Error message 2');
    });

    it('should check for message content', () => {
        testLogger.info('This message contains important details');

        expect(testLogger.containsMessage('important details')).toBe(true);
        expect(testLogger.containsMessage('not in the message')).toBe(false);
    });

    it('should find entries by criteria', () => {
        testLogger.info('User login', { userId: 123, success: true });
        testLogger.warn('Failed attempt', { userId: 456, success: false });

        expect(testLogger.containsEntry({
            level: LogLevel.INFO,
            message: 'User login'
        })).toBe(true);

        expect(testLogger.containsEntry({
            level: LogLevel.WARN,
            message: 'Failed',
            meta: { success: false }
        })).toBe(true);

        expect(testLogger.containsEntry({
            level: LogLevel.ERROR,
            message: 'Not logged'
        })).toBe(false);

        expect(testLogger.containsEntry({
            level: LogLevel.INFO,
            meta: { userId: 999 }
        })).toBe(false);
    });

    it('should clear entries', () => {
        testLogger.info('Message 1');
        testLogger.info('Message 2');
        expect(testLogger.getEntries()).toHaveLength(2);

        testLogger.clear();
        expect(testLogger.getEntries()).toHaveLength(0);
    });
});
