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
 * Function type for processing log entries.
 */
export type LogProcessor = (
    level: LogLevel,
    name: string,
    message: string,
    meta?: Record<string, any>
) => void;

/**
 * Global logger configuration interface.
 */
export interface LoggerConfig {
    defaultLevel: LogLevel;
    defaultProcessor: LogProcessor;
}

/**
 * Default logger processor that writes to the console.
 */
export const defaultProcessor: LogProcessor = (level, name, message, meta) => {
    // Convert LogLevel to corresponding console method
    const consoleMethod = (console[level as keyof Console] as Function) || console.log;

    if (meta) {
        // const jsonString = JSON.stringify(meta, null, 4)
        // const jsonFormatted = jsonString.replace(/\\n/g, '\n');
        // consoleMethod(`[${level.toUpperCase()}] [${name}] ${message}...`, jsonFormatted);
        consoleMethod(`[${level.toUpperCase()}] [${name}] ${message}...`);
        console.dir(meta, {depth: null})
    } else {
        consoleMethod(`[${level.toUpperCase()}] [${name}] ${message}`);
    }
};

/**
 * Global logger configuration.
 */
let loggerConfig: LoggerConfig = {
    defaultLevel: LogLevel.DEBUG,
    defaultProcessor: defaultProcessor
};

/**
 * Set the global logger configuration.
 */
export function setLoggerConfig(config: Partial<LoggerConfig>): void {
    loggerConfig = {
        ...loggerConfig,
        ...config
    };
}

/**
 * Logger class for handling log entries.
 */
export class Logger {
    constructor(
        private name: string,
        private level: LogLevel = loggerConfig.defaultLevel,
        private processor: LogProcessor = loggerConfig.defaultProcessor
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
            this.processor(level, this.name, message, meta);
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
    processor?: LogProcessor
): Logger {
    return new Logger(name, level, processor);
}
