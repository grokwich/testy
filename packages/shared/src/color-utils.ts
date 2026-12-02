/**
 * Conditional chalk utilities for Testy formatting
 *
 * Honors the `format.colors` runtime setting:
 * - 'auto' (default): detect support on stderr, where reporters print (TTY, NO_COLOR, FORCE_COLOR)
 * - true: always emit ANSI colors, even when output is not a TTY
 * - false: never emit colors
 */

import chalk, { Chalk, chalkStderr } from 'chalk';
import { getRuntimeConfig } from './config.js';

type ColorName = 'red' | 'blue' | 'yellow' | 'gray' | 'green';

// Used when colors are explicitly enabled: at least basic 16-color support
const forcedChalk = new Chalk({ level: Math.max(chalk.level, chalkStderr.level, 1) as 1 | 2 | 3 });

function colorize(color: ColorName, text: string): string {
    const setting = getRuntimeConfig().format?.colors ?? 'auto';
    if (setting === false) {
        return text;
    }
    return (setting === true ? forcedChalk : chalkStderr)[color](text);
}

export const colors = {
    red: (text: string) => colorize('red', text),
    blue: (text: string) => colorize('blue', text),
    yellow: (text: string) => colorize('yellow', text),
    gray: (text: string) => colorize('gray', text),
    green: (text: string) => colorize('green', text)
};
