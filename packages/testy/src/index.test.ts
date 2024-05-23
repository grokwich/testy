/**
 * Tests for the main testy package exports and default instances.
 */

import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import { assert, testy, createTesty, TestyFunction } from './index.js';

describe('@cmdr-dev/testy package', () => {
    describe('default instances', () => {
        it('should export assert instance with correct configuration', () => {
            expect(assert).toBeDefined();
            expect(typeof assert).toBe('function');
            expect(assert.config).toBeDefined();
            expect(assert.config.name).toBe('assert');
            expect(assert.config.enabled).toBe(true);
        });

        it('should export testy instance with correct configuration', () => {
            expect(testy).toBeDefined();
            expect(typeof testy).toBe('function');
            expect(testy.config).toBeDefined();
            expect(testy.config.name).toBe('testy');
            // Should be enabled in test environment (NODE_ENV !== 'production')
            expect(testy.config.enabled).toBe(true);
        });

        it('should export createTesty factory function', () => {
            expect(createTesty).toBeDefined();
            expect(typeof createTesty).toBe('function');
        });
    });

    describe('default instance behavior', () => {
        it('assert should return DSL object with fluent methods', () => {
            const dsl = assert(true);
            expect(dsl).toBeDefined();
            expect(typeof dsl.msg).toBe('function');
            expect(typeof dsl.with).toBe('function');
            expect(typeof dsl.throws).toBe('function');
        });

        it('testy should return DSL object with fluent methods', () => {
            const dsl = testy(true);
            expect(dsl).toBeDefined();
            expect(typeof dsl.msg).toBe('function');
            expect(typeof dsl.with).toBe('function');
            expect(typeof dsl.throws).toBe('function');
        });

        it('should allow method chaining', () => {
            const dsl = assert(true)
                .msg("Test message")
                .with("test", "value");

            expect(dsl).toBeDefined();
            expect(typeof dsl.throws).toBe('function');
        });
    });

    describe('custom instances via createTesty', () => {
        it('should allow creating custom instances', () => {
            const customAssert = createTesty({
                name: 'custom',
                enabled: false
            });

            expect(customAssert).toBeDefined();
            expect(customAssert.config.name).toBe('custom');
            expect(customAssert.config.enabled).toBe(false);
        });

        it('should create instances with different configurations', () => {
            const apiAssert = createTesty({
                name: 'api-assert',
                enabled: true
            });

            const dbAssert = createTesty({
                name: 'db-assert',
                enabled: true
            });

            expect(apiAssert.config.name).toBe('api-assert');
            expect(dbAssert.config.name).toBe('db-assert');
            expect(apiAssert).not.toBe(dbAssert);
        });
    });

    describe('environment behavior', () => {
        let originalNodeEnv: string | undefined;

        beforeEach(() => {
            originalNodeEnv = process.env.NODE_ENV;
        });

        afterEach(() => {
            if (originalNodeEnv === undefined) {
                delete process.env.NODE_ENV;
            } else {
                process.env.NODE_ENV = originalNodeEnv;
            }
        });

        it('should respect NODE_ENV for testy default', () => {
            // Note: This test shows the principle, but the actual instance
            // is created at module load time, so this won't change the
            // existing testy instance behavior
            process.env.NODE_ENV = 'production';

            const productionTesty = createTesty({
                name: 'production-test',
                enabled: process.env.NODE_ENV !== 'production'
            });

            expect(productionTesty.config.enabled).toBe(false);
        });
    });
});
