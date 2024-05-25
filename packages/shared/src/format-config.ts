/**
 * Configuration for Testy output formatting
 */

interface FormatConfig {
    enableColors: boolean;
}

const config: FormatConfig = {
    // Only explicit override, no auto-disable for tests
    enableColors: process.env.TESTY_COLORS !== 'false'
};

export function getFormatConfig(): FormatConfig {
    return config;
}

export function setColorEnabled(enabled: boolean): void {
    config.enableColors = enabled;
}

export function isColorEnabled(): boolean {
    return config.enableColors;
}
