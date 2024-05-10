import { describe, it, expect } from 'vitest';
import { transformSync } from '@babel/core';
import plugin from './index';

describe('Babel Plugin', () => {
    function transform(code: string) {
        return transformSync(code, {
            plugins: [plugin],
            parserOpts: {
                sourceType: 'module'
            }
        })?.code;
    }

    it('should transform verify() call into _testy_verify() call', () => {
        const code = `
            verify(user.age >= minAge)
                .msg('User age #{age} must be at least #{required}')
                .with('age', user.profile.age)
                .with('required', config.minAge);
        `;

        const result = transform(code);

        // Verify basic structure
        expect(result).toContain('_testy_verify({');
        expect(result).toContain('"code": "user.age >= minAge"');
        expect(result).toContain('"template": "User age #{age} must be at least #{required}"');
        expect(result).toContain('"name": "age"');
        expect(result).toContain('"name": "required"');

        // Verify AST structure
        expect(result).toContain('"nodes":');
        expect(result).toContain('"rootNode":');
        expect(result).toContain('"evalOrder":');

        // Verify evaluators
        expect(result).toContain('"main":');
        expect(result).toContain('"withExpressions":');
    });

    it('should handle simple expressions', () => {
        const code = `verify(x > 5);`;
        const result = transform(code);

        expect(result).toContain('_testy_verify({');
        expect(result).toContain('"code": "x > 5"');
    });

    it('should handle member expressions', () => {
        const code = `verify(user.profile.age);`;
        const result = transform(code);

        expect(result).toContain('_testy_verify({');
        expect(result).toContain('"code": "user.profile.age"');
    });

    it('should handle call expressions', () => {
        const code = `verify(array.includes(value));`;
        const result = transform(code);

        expect(result).toContain('_testy_verify({');
        expect(result).toContain('"code": "array.includes(value)"');
    });
});
