/**
 * ANSI utilities for testing formatted output
 */

export function stripAnsi(text: string): string {
    // Remove ANSI escape codes for content testing
    return text.replace(/\u001b\[[0-9;]*m/g, '');
}

export function hasAnsiColors(text: string): boolean {
    // Test if string contains ANSI color codes
    return /\u001b\[[0-9;]*m/.test(text);
}

export function extractAnsiCodes(text: string): string[] {
    // Extract all ANSI codes from text
    const matches = text.match(/\u001b\[[0-9;]*m/g);
    return matches || [];
}
