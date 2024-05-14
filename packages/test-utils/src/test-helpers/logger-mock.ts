/**
 * Mocked logger functionality for testing.
 */

// Simple types mirroring the shared package
export enum LogLevel {
    DEBUG = 'debug',
    INFO = 'info',
    WARN = 'warn',
    ERROR = 'error'
}

export type LogProcessor = (
    level: LogLevel,
    name: string,
    message: string,
    meta?: Record<string, any>
) => void;

// Mock implementation of the original Logger class
export class Logger {
    constructor(
        private name: string,
        private level: LogLevel,
        private processor: LogProcessor
    ) {}

    debug(message: string, meta?: Record<string, any>): void {
        this.log(LogLevel.DEBUG, message, meta);
    }

    info(message: string, meta?: Record<string, any>): void {
        this.log(LogLevel.INFO, message, meta);
    }

    warn(message: string, meta?: Record<string, any>): void {
        this.log(LogLevel.WARN, message, meta);
    }

    error(message: string, meta?: Record<string, any>): void {
        this.log(LogLevel.ERROR, message, meta);
    }

    private log(level: LogLevel, message: string, meta?: Record<string, any>): void {
        // Skip if level is below configured level
        if (this.shouldLog(level)) {
            this.processor(level, this.name, message, meta);
        }
    }

    private shouldLog(level: LogLevel): boolean {
        const levels = Object.values(LogLevel);
        return levels.indexOf(level) >= levels.indexOf(this.level);
    }
}

// Mock console-based logger processor
export const defaultProcessor: LogProcessor = (level, name, message, meta) => {
    // No-op for tests
};

// Factory function
export function getLogger(
    name: string,
    level: LogLevel = LogLevel.DEBUG,
    processor: LogProcessor = defaultProcessor
): Logger {
    return new Logger(name, level, processor);
}
