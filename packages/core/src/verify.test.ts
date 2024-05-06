import { describe, test, expect } from 'vitest';
import { createVerify } from './verify.js';
import { VerifyConfig, StringVerifyChain, ArrayVerifyChain, ObjectVerifyChain, PromiseVerifyChain } from './types.js';

describe('verify', () => {
    const config: VerifyConfig = {
        name: 'test',
        enabled: true
    };

    test('evaluates truthy expressions', () => {
        const verify = createVerify(config);
        expect(() => verify(true)).not.toThrow();
        expect(() => verify(1)).not.toThrow();
        expect(() => verify('test')).not.toThrow();
        expect(() => verify({})).not.toThrow();
        expect(() => verify([])).not.toThrow();
    });

    test('throws on falsy expressions', () => {
        const verify = createVerify(config);
        expect(() => verify(false)).toThrow();
        expect(() => verify(0)).not.toThrow(); // 0 is not considered falsy for verification
        expect(() => verify('')).not.toThrow(); // empty string is not considered falsy
        expect(() => verify(null)).toThrow();
        expect(() => verify(undefined)).toThrow();
    });

    test('supports lazy evaluation', () => {
        const verify = createVerify(config);
        let evaluated = false;

        verify(() => {
            evaluated = true;
            return true;
        });

        expect(evaluated).toBe(true);
    });

    test('disabled verify is no-op', () => {
        const verify = createVerify({ ...config, enabled: false });
        expect(() => verify(false)).not.toThrow();
        expect(() => verify(null)).not.toThrow();
        expect(() => verify(undefined)).not.toThrow();
    });

    test('supports with expressions', () => {
        const verify = createVerify(config);
        const chain = verify(true)
            .with('x', 1)
            .with('y', 2);

        expect(() => chain.satisfies(() => true)).not.toThrow();
    });

    test('with expressions can reference previous values', () => {
        const verify = createVerify(config);
        const chain = verify(true)
            .with('x', 1)
            .with('y', (ctx: any) => ctx.x + 1)
            .with('z', (ctx: any) => ctx.y + 1);

        expect(() => chain.satisfies(() => true)).not.toThrow();
    });

    test('supports custom messages', () => {
        const verify = createVerify(config);
        const message = 'Custom error message';

        expect(() => {
            verify(false).msg(message);
        }).toThrow();

        try {
            verify(false).msg(message);
        } catch (error: any) {
            expect(error.options.message).toBe(message);
        }
    });

    test('supports context description', () => {
        const verify = createVerify(config);
        const context = 'Test context';

        expect(() => {
            verify(false).context(context);
        }).toThrow();

        try {
            verify(false).context(context);
        } catch (error: any) {
            expect(error.options.context).toBe(context);
        }
    });

    test('maintains chain order', () => {
        const verify = createVerify(config);
        const operations: string[] = [];

        verify(true)
            .msg('test')
            .with('x', () => {
                operations.push('with:x');
                return 1;
            })
            .with('y', () => {
                operations.push('with:y');
                return 2;
            })
            .satisfies(() => {
                operations.push('satisfies');
                return true;
            });

        expect(operations).toEqual(['with:x', 'with:y', 'satisfies']);
    });

    test('runtime type detection for strings', () => {
        const verify = createVerify(config);
        const chain = verify('test') as StringVerifyChain<string>;

        expect(() => chain.matches(/test/)).not.toThrow();
        expect(() => chain.startsWith('te')).not.toThrow();
        expect(() => chain.endsWith('st')).not.toThrow();
        expect(() => chain.includes('es')).not.toThrow();
        expect(() => chain.length(4)).not.toThrow();
    });

    test('runtime type detection for arrays', () => {
        const verify = createVerify(config);
        const chain = verify([1, 2, 3]) as ArrayVerifyChain<number[]>;

        expect(() => chain.includes(2)).not.toThrow();
        expect(() => chain.length(3)).not.toThrow();
        expect(() => chain.contains(x => x > 1)).not.toThrow();
        expect(() => chain.every(x => x > 0)).not.toThrow();
        expect(() => chain.some(x => x > 2)).not.toThrow();
    });

    test('runtime type detection for objects', () => {
        const verify = createVerify(config);
        const chain = verify({ x: 1, y: 2 }) as ObjectVerifyChain<{ x: number, y: number }>;

        expect(() => chain.hasProperty('x')).not.toThrow();
        expect(() => chain.hasProperty('x', 1)).not.toThrow();
        expect(() => chain.hasProperties({ x: 1, y: 2 })).not.toThrow();
    });

    test('runtime type detection for promises', async () => {
        const verify = createVerify(config);
        const resolveChain = verify(Promise.resolve(42)) as PromiseVerifyChain<Promise<number>, number>;
        const rejectChain = verify(Promise.reject(new Error('test'))) as PromiseVerifyChain<Promise<Error>, Error>;

        await expect(resolveChain.resolves()).resolves.toBeDefined();
        await expect(rejectChain.rejects()).resolves.toBeDefined();
        await expect(resolveChain.eventually()).resolves.toBeDefined();
    });
});
