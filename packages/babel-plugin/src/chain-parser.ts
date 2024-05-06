import { NodePath } from '@babel/traverse';
import { CallExpression, Expression, Identifier, MemberExpression, StringLiteral } from '@babel/types';
import {
    ParsedVerifyChain,
    isChainCall,
    isValidChainMethod,
    isVerifyCall
} from './types.js';

// Chain states and transitions
type ChainState = 'verify' | 'msg' | 'with' | 'type';

interface StateTransition {
    nextState: ChainState;
    handler: (path: NodePath<CallExpression>, chain: ParsedVerifyChain) => void;
}

interface StateConfig {
    allowedMethods: {
        [method: string]: StateTransition;
    };
}

const chainStateConfig: Record<ChainState, StateConfig> = {
    verify: {
        allowedMethods: {
            msg: {
                nextState: 'msg',
                handler: handleMsgMethod
            },
            with: {
                nextState: 'with',
                handler: handleWithMethod
            },
            matches: {
                nextState: 'type',
                handler: handleTypeMethod
            },
            startsWith: {
                nextState: 'type',
                handler: handleTypeMethod
            },
            endsWith: {
                nextState: 'type',
                handler: handleTypeMethod
            },
            includes: {
                nextState: 'type',
                handler: handleTypeMethod
            },
            length: {
                nextState: 'type',
                handler: handleTypeMethod
            },
            contains: {
                nextState: 'type',
                handler: handleTypeMethod
            },
            every: {
                nextState: 'type',
                handler: handleTypeMethod
            },
            some: {
                nextState: 'type',
                handler: handleTypeMethod
            },
            hasProperty: {
                nextState: 'type',
                handler: handleTypeMethod
            },
            hasProperties: {
                nextState: 'type',
                handler: handleTypeMethod
            },
            resolves: {
                nextState: 'type',
                handler: handleTypeMethod
            },
            rejects: {
                nextState: 'type',
                handler: handleTypeMethod
            },
            eventually: {
                nextState: 'type',
                handler: handleTypeMethod
            },
            satisfies: {
                nextState: 'type',
                handler: handleTypeMethod
            }
        }
    },
    msg: {
        allowedMethods: {
            with: {
                nextState: 'with',
                handler: handleWithMethod
            },
            satisfies: {
                nextState: 'type',
                handler: handleTypeMethod
            }
        }
    },
    with: {
        allowedMethods: {
            with: {
                nextState: 'with',
                handler: handleWithMethod
            },
            matches: {
                nextState: 'type',
                handler: handleTypeMethod
            },
            startsWith: {
                nextState: 'type',
                handler: handleTypeMethod
            },
            endsWith: {
                nextState: 'type',
                handler: handleTypeMethod
            },
            includes: {
                nextState: 'type',
                handler: handleTypeMethod
            },
            length: {
                nextState: 'type',
                handler: handleTypeMethod
            },
            contains: {
                nextState: 'type',
                handler: handleTypeMethod
            },
            every: {
                nextState: 'type',
                handler: handleTypeMethod
            },
            some: {
                nextState: 'type',
                handler: handleTypeMethod
            },
            hasProperty: {
                nextState: 'type',
                handler: handleTypeMethod
            },
            hasProperties: {
                nextState: 'type',
                handler: handleTypeMethod
            },
            resolves: {
                nextState: 'type',
                handler: handleTypeMethod
            },
            rejects: {
                nextState: 'type',
                handler: handleTypeMethod
            },
            eventually: {
                nextState: 'type',
                handler: handleTypeMethod
            },
            satisfies: {
                nextState: 'type',
                handler: handleTypeMethod
            }
        }
    },
    type: {
        allowedMethods: {}  // No methods allowed after type-specific methods
    }
};

// Error handling
export class ChainParseError extends Error {
    constructor(message: string, public path: NodePath<CallExpression>) {
        super(message);
        this.name = 'ChainParseError';
    }
}

// Chain state tracking
interface ChainContext {
    state: ChainState;
    hasMsg: boolean;
    currentPath: NodePath<CallExpression>;
    chain: ParsedVerifyChain;
}

// Method handlers
function handleMsgMethod(path: NodePath<CallExpression>, chain: ParsedVerifyChain) {
    chain.msgCall = {
        path,
        template: getStringLiteralValue(path.node.arguments[0])
    };
}

function handleWithMethod(path: NodePath<CallExpression>, chain: ParsedVerifyChain) {
    chain.withCalls.push({
        path,
        name: getStringLiteralValue(path.node.arguments[0]),
        expression: path.node.arguments[1] as Expression
    });
}

function handleTypeMethod(path: NodePath<CallExpression>, chain: ParsedVerifyChain) {
    const callee = path.node.callee as MemberExpression;
    const property = callee.property as Identifier;
    chain.methodCalls.push({
        path,
        name: property.name,
        args: path.node.arguments as Expression[]
    });
}

// Helper functions
function getStringLiteralValue(node: any): string {
    if (!node || node.type !== 'StringLiteral') {
        throw new Error('Expected string literal argument');
    }
    return (node as StringLiteral).value;
}

function validateInitialCall(path: NodePath<CallExpression>, verifyNames: string[]): void {
    console.log('\n[Chain Parser] Starting chain parse');
    console.log('- Initial path:', path.toString());

    if (!isVerifyCall(path, verifyNames)) {
        console.log('- Error: Not a verify call');
        throw new ChainParseError('Chain must start with verify()', path);
    }
    console.log('- Verified starting call');
}

function initializeChainContext(path: NodePath<CallExpression>): ChainContext {
    const chain: ParsedVerifyChain = {
        verifyCall: {
            path,
            expression: path.node.arguments[0] as Expression
        },
        withCalls: [],
        methodCalls: [],
        rootPath: path
    };

    return {
        state: 'verify',
        hasMsg: false,
        currentPath: path,
        chain
    };
}

function validateMethodTransition(
    context: ChainContext,
    methodName: string,
    path: NodePath<CallExpression>
): StateTransition {
    console.log('\n  Processing method:', methodName);
    console.log('  Current state:', context.state);
    console.log('  Has msg:', context.hasMsg);

    // Check if method is allowed in current state
    const stateConfig = chainStateConfig[context.state];
    const transition = stateConfig.allowedMethods[methodName];

    if (!transition) {
        if (methodName === 'msg' && context.hasMsg) {
            console.log('  Error: Duplicate msg() call');
            throw new ChainParseError('Invalid method \'msg\' after msg()', path);
        }

        if (methodName === 'msg') {
            console.log(`  Error: msg() not allowed after ${context.state}`);
            throw new ChainParseError(`Invalid method 'msg' after ${context.state}()`, path);
        }

        if (methodName === 'with') {
            if (context.state === 'type') {
                console.log('  Error: with() not allowed after type-specific methods');
                throw new ChainParseError('Invalid method \'with\' after type-specific methods', path);
            }
            console.log(`  Error: with() not allowed after ${context.state}`);
            throw new ChainParseError(`Invalid method 'with' after ${context.state}()`, path);
        }

        console.log(`  Error: Invalid method after ${context.state}`);
        throw new ChainParseError(
            `Invalid method '${methodName}' after ${context.state}()`,
            path
        );
    }

    // Special handling for msg state
    if (methodName === 'msg') {
        context.hasMsg = true;
    }

    console.log(`  -> Transitioning to ${transition.nextState} state`);
    return transition;
}

function processChainStep(context: ChainContext): boolean {
    const { currentPath } = context;
    const parentPath = currentPath.parentPath;

    // Check if we have a parent
    if (!parentPath) {
        console.log('  Breaking chain walk - no parent');
        return false;
    }

    // Check if parent is a member expression
    if (parentPath.isMemberExpression()) {
        const grandParentPath = parentPath.parentPath;
        if (!grandParentPath?.isCallExpression()) {
            console.log('  Breaking chain walk - member expression not followed by call');
            return false;
        }

        const { isChain, methodName } = isChainCall(grandParentPath as NodePath<CallExpression>);
        if (!isChain || !methodName) {
            console.log('  Breaking chain walk - not a chain method');
            return false;
        }

        // Validate method is allowed
        if (!isValidChainMethod(methodName)) {
            console.log('  Error: Invalid chain method');
            throw new ChainParseError(
                `Invalid chain method: ${methodName}`,
                grandParentPath as NodePath<CallExpression>
            );
        }

        // Handle state transition
        const transition = validateMethodTransition(context, methodName, grandParentPath as NodePath<CallExpression>);
        transition.handler(grandParentPath as NodePath<CallExpression>, context.chain);
        context.state = transition.nextState;

        // Update chain root and current path
        context.chain.rootPath = grandParentPath as NodePath<CallExpression>;
        context.currentPath = grandParentPath as NodePath<CallExpression>;

        return true;
    }

    // Not a chain method
    console.log('  Breaking chain walk - not a member expression');
    return false;
}

/**
 * Parses and validates a verify chain starting from a verify() call
 */
export function parseVerifyChain(
    path: NodePath<CallExpression>,
    verifyNames: string[]
): ParsedVerifyChain {
    // Validate initial verify call
    validateInitialCall(path, verifyNames);

    // Initialize chain context
    const context = initializeChainContext(path);
    console.log('- Starting chain walk');
    console.log('  Initial state:', context.state);

    // Process chain steps
    while (processChainStep(context)) {
        // Continue walking up the chain
    }

    // Reverse with() calls to match evaluation order
    context.chain.withCalls.reverse();

    console.log('\n[Chain Parser] Finished parsing');
    console.log('- Final state:', context.state);
    console.log('- Chain structure:', {
        hasMsg: !!context.chain.msgCall,
        withCallCount: context.chain.withCalls.length,
        methodCallCount: context.chain.methodCalls.length
    });

    return context.chain;
}
