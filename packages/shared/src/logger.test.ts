/**
 * Tests for the shared logger implementation.
 */

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
    Logger,
    LogLevel,
    LogFormatter,
    LogWriter,
    defaultFormatter,
    consoleWriter,
    getLogger
} from './logger.js';

describe('Logger', () => {
    // Mock console methods
    beforeEach(() => {
        vi.spyOn(console, 'debug').mockImplementation(() => {});
        vi.spyOn(console, 'info').mockImplementation(() => {});
        vi.spyOn(console, 'warn').mockImplementation(() => {});
        vi.spyOn(console, 'error').mockImplementation(() => {});
        vi.spyOn(console, 'log').mockImplementation(() => {});
        vi.spyOn(console, 'dir').mockImplementation(() => {});
    });

    afterEach(() => {
        vi.restoreAllMocks();
    });

    it('should create a logger with default settings', () => {
        const logger = new Logger('test');
        expect(logger).toBeInstanceOf(Logger);
    });

    it('should log messages at different levels', () => {
        const logger = new Logger('test');

        logger.debug('Debug message');
        logger.info('Info message');
        logger.warn('Warning message');
        logger.error('Error message');

        expect(console.debug).toHaveBeenCalledWith('[DEBUG] [test] Debug message');
        expect(console.info).toHaveBeenCalledWith('[INFO] [test] Info message');
        expect(console.warn).toHaveBeenCalledWith('[WARN] [test] Warning message');
        expect(console.error).toHaveBeenCalledWith('[ERROR] [test] Error message');
    });

    it('should respect log level filtering', () => {
        const logger = new Logger('test', LogLevel.WARN);

        logger.debug('Debug message');
        logger.info('Info message');
        logger.warn('Warning message');
        logger.error('Error message');

        expect(console.debug).not.toHaveBeenCalled();
        expect(console.info).not.toHaveBeenCalled();
        expect(console.warn).toHaveBeenCalledWith('[WARN] [test] Warning message');
        expect(console.error).toHaveBeenCalledWith('[ERROR] [test] Error message');
    });

    it('should log messages with metadata', () => {
        const logger = new Logger('test');
        const meta = { key: 'value', count: 42 };

        logger.info('Message with metadata', meta);

        expect(console.info).toHaveBeenCalledWith('[INFO] [test] Message with metadata');
        expect(console.dir).toHaveBeenCalledWith(meta, { depth: null });
    });

    it('should use custom formatter', () => {
        const customFormatter: LogFormatter = {
            format: (level, name, message, meta) => {
                return `${name} - ${level}: ${message}`;
            }
        };

        const logger = new Logger('test', LogLevel.DEBUG, customFormatter);
        logger.info('Custom format');

        expect(console.info).toHaveBeenCalledWith('test - info: Custom format');
    });

    it('should use custom writer', () => {
        const mockWrite = vi.fn();
        const customWriter: LogWriter = {
            write: mockWrite
        };

        const logger = new Logger('test', LogLevel.DEBUG, defaultFormatter, customWriter);
        logger.info('Custom writer');

        expect(mockWrite).toHaveBeenCalledWith('[INFO] [test] Custom writer', LogLevel.INFO, undefined);
        expect(console.info).not.toHaveBeenCalled();
    });

    it('should create logger with factory function', () => {
        const logger = getLogger('factory-test');
        logger.info('Factory created');

        expect(console.info).toHaveBeenCalledWith('[INFO] [factory-test] Factory created');
    });

    it('should create logger with custom settings via factory', () => {
        const customFormatter: LogFormatter = {
            format: (level, name, message) => `${name}/${level}: ${message}`
        };

        const mockWrite = vi.fn();
        const customWriter: LogWriter = {
            write: mockWrite
        };

        const logger = getLogger('custom-factory', LogLevel.ERROR, customFormatter, customWriter);
        logger.warn('Should not log');
        logger.error('Should log');

        expect(mockWrite).toHaveBeenCalledTimes(1);
        expect(mockWrite).toHaveBeenCalledWith('custom-factory/error: Should log', LogLevel.ERROR, undefined);
    });
});
