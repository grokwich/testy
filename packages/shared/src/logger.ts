/**
 * Simple logger utility for debugging and tracing.
 */

export type LogLevel = 'debug' | 'info' | 'warn' | 'error';

export interface LoggerOptions {
    namespace: string;
    enabled?: boolean;
    level?: LogLevel;
}

export class Logger {
    private namespace: string;
    private enabled: boolean;
    private level: LogLevel;

    private static levels: Record<LogLevel, number> = {
        debug: 0,
        info: 1,
        warn: 2,
        error: 3
    };

    constructor(options: LoggerOptions) {
        this.namespace = options.namespace;
        this.enabled = options.enabled ?? true; // Default to enabled
        this.level = options.level ?? 'debug'; // Default to debug level
    }

    debug(message: string, data?: any): void {
        this.log('debug', message, data);
    }

    info(message: string, data?: any): void {
        this.log('info', message, data);
    }

    warn(message: string, data?: any): void {
        this.log('warn', message, data);
    }

    error(message: string, data?: any): void {
        this.log('error', message, data);
    }

    private log(level: LogLevel, message: string, data?: any): void {
        if (!this.enabled || Logger.levels[level] < Logger.levels[this.level]) {
            return;
        }

        const timestamp = new Date().toISOString();
        const prefix = `[${timestamp}] [${level.toUpperCase()}] [${this.namespace}]`;

        console.log(`${prefix} ${message}`);

        if (data !== undefined) {
            console.log(this.formatData(data));
        }
    }

    private formatData(data: any): string {
        return JSON.stringify(data, null, 2);
    }
}

/**
 * Create a logger instance for a specific namespace.
 */
export const createLogger = (namespace: string, options: Partial<LoggerOptions> = {}) => {
    return new Logger({ namespace, ...options });
};
