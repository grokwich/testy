/**
 * Shared logger implementation for the Testy validation system.
 */

/**
 * Log levels supported by the logger.
 */
export enum LogLevel {
    DEBUG = 'debug',
    INFO = 'info',
    WARN = 'warn',
    ERROR = 'error'
}

/**
 * Formatter interface for formatting log messages
 */
export interface LogFormatter {
    format(level: LogLevel, name: string, message: string, meta?: Record<string, any>): string;
}

/**
 * Default formatter implementation
 */
export const defaultFormatter: LogFormatter = {
    format(level: LogLevel, name: string, message: string, _meta?: Record<string, any>): string {
        return `[${level.toUpperCase()}] [${name}] ${message}`;
    }
};

/**
 * Writer interface for outputting log messages
 */
export interface LogWriter {
    write(formatted: string, level: LogLevel, meta?: Record<string, any>): void;
}

/**
 * Console writer implementation
 */
export const consoleWriter: LogWriter = {
    write(formatted: string, level: LogLevel, meta?: Record<string, any>): void {
        const consoleMethod = (console[level as keyof Console] as (...args: unknown[]) => void) || console.log;

        // Details go to the same stream as the message (stderr for warn and error)
        if (meta) {
            consoleMethod(formatted, meta);
        } else {
            consoleMethod(formatted);
        }
    }
};

/**
 * Default log level for loggers created without an explicit level.
 * Reads TESTY_LOG_LEVEL (debug | info | warn | error); defaults to 'warn' so
 * library internals stay quiet in consumer applications.
 */
export function getDefaultLogLevel(): LogLevel {
    // `process` does not exist in browser bundles
    const fromEnv = typeof process !== 'undefined' ? process.env?.TESTY_LOG_LEVEL?.toLowerCase() : undefined;
    const levels = Object.values(LogLevel) as string[];
    return fromEnv && levels.includes(fromEnv) ? (fromEnv as LogLevel) : LogLevel.WARN;
}

/**
 * Logger class for handling log entries.
 */
export class Logger {
    constructor(
        private name: string,
        private level: LogLevel = getDefaultLogLevel(),
        private formatter: LogFormatter = defaultFormatter,
        private writer: LogWriter = consoleWriter
    ) {}

    /**
     * Log a debug message.
     */
    debug(message: string, meta?: Record<string, any>): void {
        this.log(LogLevel.DEBUG, message, meta);
    }

    /**
     * Log an info message.
     */
    info(message: string, meta?: Record<string, any>): void {
        this.log(LogLevel.INFO, message, meta);
    }

    /**
     * Log a warning message.
     */
    warn(message: string, meta?: Record<string, any>): void {
        this.log(LogLevel.WARN, message, meta);
    }

    /**
     * Log an error message.
     */
    error(message: string, meta?: Record<string, any>): void {
        this.log(LogLevel.ERROR, message, meta);
    }

    /**
     * Internal method to handle logging.
     */
    private log(level: LogLevel, message: string, meta?: Record<string, any>): void {
        // Skip if level is below configured level
        if (this.shouldLog(level)) {
            const formatted = this.formatter.format(level, this.name, message, meta);
            this.writer.write(formatted, level, meta);
        }
    }

    /**
     * Check if a log level should be logged.
     */
    private shouldLog(level: LogLevel): boolean {
        const levels = Object.values(LogLevel);
        return levels.indexOf(level) >= levels.indexOf(this.level);
    }
}

/**
 * Create a logger instance.
 */
export function getLogger(
    name: string,
    level?: LogLevel,
    formatter?: LogFormatter,
    writer?: LogWriter
): Logger {
    return new Logger(name, level, formatter, writer);
}
