import { declare } from '@babel/helper-plugin-utils';
import { NodePath } from '@babel/traverse';
import {
    arrowFunctionExpression,
    blockStatement,
    CallExpression,
    callExpression,
    Expression,
    identifier,
    isArrowFunctionExpression,
    isFunctionExpression,
    numericLiteral,
    returnStatement,
    unaryExpression
} from '@babel/types';
import { ChainParseError } from './chain-parser.js';
import { handleError, transformVerifyChain } from './transformation.js';
import { TesyBabelPluginOptions } from './types.js';

const DEFAULT_OPTIONS: Required<TesyBabelPluginOptions> = {
    disableInProduction: true,
    runtimeName: '_testy_verify',
    verifyNames: ['verify', 'assert', 'expect', 'testy'],
    sourceMaps: true,
    cache: true
};

function logPluginState(title: string, opts: Required<TesyBabelPluginOptions>) {
    console.log('\n[Plugin State]', title);
    console.log('- NODE_ENV:', process.env.NODE_ENV);
    console.log('- Options:', {
        disableInProduction: opts.disableInProduction,
        runtimeName: opts.runtimeName,
        verifyNames: opts.verifyNames
    });
}

export default declare<TesyBabelPluginOptions>((api: any, options: TesyBabelPluginOptions = {}) => {
    api.assertVersion(7);

    const opts: Required<TesyBabelPluginOptions> = {
        ...DEFAULT_OPTIONS,
        ...options,
        verifyNames: options.verifyNames || DEFAULT_OPTIONS.verifyNames,
        runtimeName: options.runtimeName || DEFAULT_OPTIONS.runtimeName
    };

    logPluginState('Plugin Initialization', opts);

    return {
        name: 'testy-transform',
        visitor: {
            CallExpression(path: NodePath<CallExpression>) {
                try {
                    // Return early if not a verify call
                    const callee = path.get('callee');
                    if (!callee.isIdentifier() || !opts.verifyNames.includes(callee.node.name)) {
                        return;
                    }

                    // Remove verify calls in production if configured
                    if (opts.disableInProduction && process.env.NODE_ENV === 'production') {
                        console.log('[Production Mode] Found verify call:', path.toString());
                        console.log('- Removing verify call entirely');

                        // Replace with void 0 (undefined)
                        path.replaceWith(
                            unaryExpression('void', numericLiteral(0))
                        );
                        path.skip();
                        return;
                    }

                    // Transform the verify chain
                    console.log('\n[Transform] Processing verify call:', path.toString());
                    console.log('- Verify name:', callee.node.name);
                    console.log('- Runtime name:', opts.runtimeName);

                    // Check if the expression is already a function
                    const expression = path.node.arguments[0] as Expression;
                    const isAlreadyLazy = isArrowFunctionExpression(expression) || isFunctionExpression(expression);
                    console.log('- Expression is', isAlreadyLazy ? 'already lazy' : 'not lazy');

                    if (!isAlreadyLazy) {
                        // Transform to lazy function
                        const lazyFn = arrowFunctionExpression(
                            [],
                            blockStatement([returnStatement(expression)])
                        );
                        path.node.arguments[0] = lazyFn;
                        console.log('- Transformed to lazy function');
                    }

                    // Transform the verify chain
                    console.log('- Transforming verify chain');
                    const transformed = transformVerifyChain(path, opts);
                    if (!transformed) {
                        console.log('- Chain transformation failed');
                        return;
                    }

                    // Replace with runtime call
                    const runtimeCall = callExpression(
                        identifier(opts.runtimeName),
                        [transformed.evaluationFn, transformed.metadata]
                    );
                    console.log('- Final transformation:', runtimeCall.toString());

                    // In development mode, transform the verify call
                    path.replaceWith(runtimeCall);
                } catch (error: unknown) {
                    if (error instanceof ChainParseError) {
                        console.log('\n[Error] Chain parse error:', error.message);
                        throw error.path.buildCodeFrameError(error.message);
                    }
                    console.log('\n[Error] Transformation error:', error);
                    handleError(path, error);
                }
            }
        }
    };
});
