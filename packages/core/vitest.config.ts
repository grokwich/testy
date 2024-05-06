import { defineConfig } from 'vitest/config';

export default defineConfig({
    test: {
        globals: true,
        environment: 'node',
        include: ['src/**/*.test.ts'],
        coverage: {
            provider: 'v8',
            reporter: ['text', 'json', 'html'],
            include: ['src/**/*.ts'],
            exclude: ['src/**/*.test.ts', 'src/**/*.spec.ts'],
            branches: 90,
            functions: 90,
            lines: 90,
            statements: 90
        },
        reporters: ['default', 'html'],
        outputFile: {
            html: './reports/test-results.html'
        }
    }
});
