// @ts-check
import js from '@eslint/js';
import globals from 'globals';
import tseslint from 'typescript-eslint';

export default tseslint.config(
    {
        ignores: ['**/dist/**', '**/coverage/**', '**/reports/**', '**/node_modules/**']
    },
    js.configs.recommended,
    ...tseslint.configs.recommended,
    {
        languageOptions: {
            ecmaVersion: 2022,
            sourceType: 'module',
            globals: { ...globals.node }
        },
        rules: {
            // Babel AST nodes and arbitrary user values flow through most of the pipeline;
            // tightening these to `unknown` is a deliberate follow-up refactor, not a lint fix.
            '@typescript-eslint/no-explicit-any': 'off',
            // Allow intentionally unused values when prefixed with `_`
            '@typescript-eslint/no-unused-vars': [
                'error',
                { argsIgnorePattern: '^_', varsIgnorePattern: '^_', caughtErrorsIgnorePattern: '^_' }
            ]
        }
    },
    {
        // Tests and fixtures: loose typing, DSL callback signatures such as `(res, ctx) => ...`,
        // and ANSI escape regexes are all intentional here
        files: ['**/*.test.ts', '**/test-fixtures/**', '**/test-utils/**', '**/test-integration/**'],
        rules: {
            '@typescript-eslint/no-explicit-any': 'off',
            '@typescript-eslint/no-unused-expressions': 'off',
            '@typescript-eslint/no-unused-vars': [
                'error',
                { args: 'none', varsIgnorePattern: '^_', caughtErrors: 'none' }
            ],
            'no-control-regex': 'off'
        }
    },
    {
        // DSL fixtures are sample inputs for the transform: constant conditions and CommonJS are deliberate
        files: ['**/test-fixtures/src/**', '**/test-integration/src/fixtures/**'],
        rules: {
            'no-constant-binary-expression': 'off',
            'no-constant-condition': 'off',
            '@typescript-eslint/no-require-imports': 'off',
            '@typescript-eslint/no-unused-vars': 'off'
        }
    }
);
