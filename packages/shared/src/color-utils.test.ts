import { afterEach, describe, expect, it } from 'vitest';
import { colors } from './color-utils.js';
import { overrideTestyConfig, resetConfig } from './config.js';

const ANSI = /\u001b\[\d+m/;

describe('colors', () => {
    afterEach(() => resetConfig());

    it('always emits ANSI codes when colors is true, even without a TTY', () => {
        overrideTestyConfig({ format: { colors: true } });
        expect(colors.red('x')).toMatch(ANSI);
    });

    it('never emits ANSI codes when colors is false', () => {
        overrideTestyConfig({ format: { colors: false } });
        expect(colors.red('x')).toBe('x');
    });

    it('returns the text unchanged apart from optional color codes in auto mode', () => {
        overrideTestyConfig({ format: { colors: 'auto' } });
        expect(colors.red('x').replace(/\u001b\[\d+m/g, '')).toBe('x');
    });
});
