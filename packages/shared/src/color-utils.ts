/**
 * Conditional chalk utilities for Testy formatting
 */

import chalk from 'chalk';
import { getRuntimeConfig } from './config.js';

function conditionalChalk(colorFn: Function, text: string): string {
    const config = getRuntimeConfig();
    return config.format?.colors ? colorFn(text) : text;
}

export const colors = {
    red: (text: string) => conditionalChalk(chalk.red, text),
    blue: (text: string) => conditionalChalk(chalk.blue, text),
    yellow: (text: string) => conditionalChalk(chalk.yellow, text),
    gray: (text: string) => conditionalChalk(chalk.gray, text),
    green: (text: string) => conditionalChalk(chalk.green, text)
};
