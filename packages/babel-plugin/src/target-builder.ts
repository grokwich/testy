/**
 * TestyTarget builder for Testy validation system.
 *
 * This module is responsible for assembling TestyAST and expression
 * nodes into the final TestyTarget structure.
 */

import {
    TestyTarget,
    ErrorCodes,
    DslSyntaxError,
    ExpressionSyntaxError,
    ContextError,
    TransformationError,
    NodeEvaluationError,
    BadValidationExpressionError,
    UnexpectedError,
    TestyError,
    TestyAST
} from '@cmdr-dev/testy-core';
import { getLogger } from '@cmdr-dev/testy-shared';
import { ExprNode, ExprNodes, buildExpressionNodes } from './expr-generator.js';
import { parse } from '@babel/parser';
import traverse from '@babel/traverse';
import * as t from '@babel/types';
import { parseTestyDSL } from './dsl-parser.js';

// Module logger
const logger = getLogger('babel-plugin:testy-builder');

// Re-export types for tests
export { TestyTarget, TestyError };

/**
 * Error for validation builder failures.
 * This is a module-specific internal error type.
 */
class TestyBuilderError extends TransformationError {
    constructor(message: string, cause?: unknown, details: Record<string, any> = {}) {
        super(message, { cause, details });
        this.name = 'TestyBuilderError';
    }
}

/**
 * Compiles JavaScript code containing a Testy DSL expression directly into a TestyTarget.
 *
 * This function handles the complete process from source code to TestyTarget:
 * 1. Parses the JavaScript code into a Babel AST
 * 2. Extracts the TestyAST structure
 * 3. Builds Expression Nodes for all expressions
 * 4. Assembles the final TestyTarget
 *
 * @param code JavaScript code string containing a Testy DSL expression
 * @param suppressErrors Whether to suppress errors and return a placeholder (default: false)
 * @returns The compiled TestyTarget
 */
export function compileJavascript(
    code: string,
    suppressErrors: boolean = false
): TestyTarget {
    try {
        logger.debug('Compiling JavaScript to TestyTarget');

        // Parse the JavaScript code into a Babel AST
        const parsedAST = parse(code, {
            sourceType: 'module',
            plugins: ['typescript']
        });

        // Extract the TestyAST structure directly from the AST
        const testyAST = extractTestyAST(parsedAST);

        if (!testyAST) {
            throw new Error('Failed to extract TestyAST from code');
        }

        // Use our existing compileTestyAST function
        return compileTestyAST(testyAST, suppressErrors);
    } catch (err) {
        if (suppressErrors) {
            logger.error('Error compiling JavaScript:', { error: err });
            return createPlaceholderExpression();
        }

        // Rethrow with more context
        if (err instanceof TestyError) {
            throw err;
        }

        const error = err instanceof Error ? err : new Error(String(err));
        throw new TransformationError(
            `Failed to compile JavaScript: ${error.message}`,
            {
                cause: error,
                details: { code }
            }
        );
    }
}

/**
 * Extract a TestyAST structure from a Babel AST.
 * This function directly extracts the TestyAST structure from the AST
 * without relying on the NodePath API.
 *
 * @param ast Babel AST
 * @returns TestyAST structure or null if not a valid DSL expression
 */
function extractTestyAST(ast: t.File): TestyAST | null {
    // Find the testy() call
    let testyCallNode: t.CallExpression | null = null;

    // Use traverse to find the testy() call
    (traverse as unknown as (ast: any, visitors: any) => void)(ast, {
        CallExpression(path: any) {
            const node = path.node;
            if (t.isIdentifier(node.callee) && node.callee.name === 'testy') {
                testyCallNode = node;
                path.stop();
            }
        }
    });

    if (!testyCallNode || testyCallNode.arguments.length === 0) {
        return null;
    }

    // Extract the validation expression
    const validationExpr = testyCallNode.arguments[0];
    let validationStr = '';

    if (t.isStringLiteral(validationExpr)) {
        validationStr = validationExpr.value;
    } else if (t.isNumericLiteral(validationExpr)) {
        validationStr = String(validationExpr.value);
    } else if (t.isBinaryExpression(validationExpr)) {
        const left = t.isNumericLiteral(validationExpr.left)
            ? validationExpr.left.value
            : t.isIdentifier(validationExpr.left)
                ? validationExpr.left.name
                : 'unknown';

        const right = t.isNumericLiteral(validationExpr.right)
            ? validationExpr.right.value
            : t.isIdentifier(validationExpr.right)
                ? validationExpr.right.name
                : 'unknown';

        validationStr = `${left} ${validationExpr.operator} ${right}`;
    } else if (t.isIdentifier(validationExpr)) {
        validationStr = validationExpr.name;
    } else {
        validationStr = 'unknown';
    }

    // Create the TestyAST structure
    const testyAST: TestyAST = {
        validation: {
            expression: validationStr,
            loc: [0, 0] // Default location
        },
        with: []
    };

    // Use the parseTestyDSL function to extract the full TestyAST
    // This is a workaround to avoid dealing with the complex AST traversal
    const mockPath = createMockPath(testyCallNode);
    const fullTestyAST = parseTestyDSL(mockPath);

    if (fullTestyAST && fullTestyAST.with && fullTestyAST.with.length > 0) {
        testyAST.with = fullTestyAST.with;
    }

    if (fullTestyAST && fullTestyAST.msg) {
        testyAST.msg = fullTestyAST.msg;
    }

    if (fullTestyAST && fullTestyAST.throws) {
        testyAST.throws = fullTestyAST.throws;
    }

    return testyAST;
}

/**
 * Create a mock NodePath for a Babel AST node.
 * This is used by extractTestyAST to create a path for parseTestyDSL.
 *
 * @param node Babel AST node
 * @returns Mock NodePath
 */
function createMockPath(node: t.Node): any {
    // Basic mock of NodePath properties used by the TestyDSL parser
    const mockPath: any = {
        node,
        isCallExpression: () => t.isCallExpression(node),
        get: (prop: string) => {
            if (prop === 'callee' && t.isCallExpression(node)) {
                return createMockPath(node.callee);
            }
            if (prop === 'arguments' && t.isCallExpression(node)) {
                return node.arguments.map(arg => createMockPath(arg));
            }
            if (prop === 'property' && t.isMemberExpression(node)) {
                return createMockPath(node.property);
            }
            if (prop === 'object' && t.isMemberExpression(node)) {
                return createMockPath(node.object);
            }
            return null;
        },
        toString: () => {
            if (t.isStringLiteral(node)) {
                return JSON.stringify(node.value);
            }
            if (t.isIdentifier(node)) {
                return node.name;
            }
            if (t.isBinaryExpression(node)) {
                const left = createMockPath(node.left).toString();
                const right = createMockPath(node.right).toString();
                return `${left} ${node.operator} ${right}`;
            }
            if (t.isNumericLiteral(node)) {
                return String(node.value);
            }
            return 'unknown';
        },
        isIdentifier: () => t.isIdentifier(node),
        isMemberExpression: () => t.isMemberExpression(node),
        isStringLiteral: () => t.isStringLiteral(node),
        isBinaryExpression: () => t.isBinaryExpression(node),
        isNumericLiteral: () => t.isNumericLiteral(node),
        parentPath: null,
        stop: () => {},
        parent: null
    };

    return mockPath;
}


/**
 * Compiles a TestyAST directly into a TestyTarget.
 *
 * This function handles the complete transformation process from a TestyAST
 * to a fully formed TestyTarget, including generating expression nodes for
 * all validation and with expressions.
 *
 * @param testyAST The TestyAST structure to compile
 * @param suppressErrors Whether to suppress errors or throw them (default: false)
 * @returns The compiled TestyTarget
 */
export function compileTestyAST(
    testyAST: TestyAST,
    suppressErrors: boolean = false
): TestyTarget {
    try {
        logger.debug('Compiling TestyAST to TestyTarget');

        // Generate expression nodes for the main validation expression
        const { nodes: testyNodes } = buildExpressionNodes(testyAST.validation.expression);

        // Generate expression nodes for with expressions
        const withNodes = testyAST.with.map(w => {
            const { nodes } = buildExpressionNodes(w.expression);
            return nodes;
        });

        // Use the existing _buildTestyTarget function to assemble the final TestyTarget
        return _buildTestyTarget(testyAST, testyNodes, withNodes, suppressErrors);
    } catch (err: unknown) {
        // If suppressErrors is true, pass through to _buildTestyTarget
        // which will handle error logging and return a placeholder
        if (suppressErrors) {
            return _buildTestyTarget(testyAST, {}, [], true);
        }

        // Otherwise, handle errors and rethrow
        if (err instanceof TestyError) {
            throw err;
        }

        // Wrap other errors
        const error = err instanceof Error ? err : new Error(String(err));
        throw new TransformationError(
            `Failed to compile TestyAST: ${error.message}`,
            {
                cause: error,
                details: {
                    testyAST,
                    originalError: error
                }
            }
        );
    }
}

/**
 * @internal
 * Low-level TestyTarget builder. For general use, prefer compileTestyAST.
 *
 * @param TestyAST TestyAST from TestyDSL parser
 * @param testyExprNodes Expression nodes for testy expression
 * @param withExprNodes Expression nodes for with expressions
 * @param suppressErrors Whether to suppress errors or throw them (default: false)
 * @returns Final TestyTarget structure
 */
export function _buildTestyTarget(
    TestyAST: TestyAST,
    testyExprNodes: ExprNodes,
    withExprNodes: ExprNodes[],
    suppressErrors: boolean = false
): TestyTarget {
    try {
        logger.debug('Generating TestyTarget');
        // Validate inputs
        validateInputs(TestyAST, testyExprNodes, withExprNodes);

        // Build testy target
        const testyTarget: TestyTarget = {
            validation: {
                code: TestyAST.validation.expression,
                loc: TestyAST.validation.loc,
                nodes: testyExprNodes
            },
            with: []
        };

        // Add message if present
        if (TestyAST.msg) {
            testyTarget.msg = {
                template: TestyAST.msg.template,
                loc: TestyAST.msg.loc
            };
        }

        // Add with expressions
        TestyAST.with.forEach((withItem, index) => {
            testyTarget.with.push({
                name: withItem.name,
                code: withItem.expression,
                loc: withItem.loc,
                nodes: withExprNodes[index]
            });
        });

        // Add throws if present
        if (TestyAST.throws) {
            testyTarget.throws = {
                errorType: TestyAST.throws.errorType,
                loc: TestyAST.throws.loc
            };
        }

        // Add enabled flag if present
        if (TestyAST.enabled !== undefined) {
            testyTarget.enabled = TestyAST.enabled;
        }

        // Final validation of the complete structure
        validateFinalStructure(testyTarget);

        logger.debug('TestyTarget generated successfully');
        return testyTarget;
    } catch (err: unknown) {
        // Handle builder errors based on type and configuration
        return handleBuilderError(err, TestyAST, suppressErrors);
    }
}

/**
 * Validate inputs to the builder.
 *
 * @param TestyAST TestyAST to validate
 * @param testyExprNodes Testy expression nodes
 * @param withExprNodes With expression nodes
 * @throws Error if inputs are invalid
 */
function validateInputs(
    TestyAST: TestyAST,
    testyExprNodes: ExprNodes,
    withExprNodes: ExprNodes[]
): void {
    // Testy AST is required
    if (!TestyAST.validation || !TestyAST.validation.expression) {
        throw new DslSyntaxError(
            'Missing validation expression',
            { details: { TestyAST } }
        );
    }

    // Testy expression nodes are required
    if (!testyExprNodes || Object.keys(testyExprNodes).length === 0) {
        throw new TransformationError(
            'Missing testy expression nodes',
            { details: { TestyAST, testyExprNodes } }
        );
    }

    // With expression nodes must match with expressions
    if (TestyAST.with.length !== withExprNodes.length) {
        throw new TransformationError(
            'With expression nodes count mismatch',
            {
                details: {
                    sourceWithCount: TestyAST.with.length,
                    nodesWithCount: withExprNodes.length,
                    TestyAST,
                    withExprNodes
                }
            }
        );
    }
}

/**
 * Validate the final TestyTarget structure.
 *
 * @param testyTarget TestyTarget to validate
 * @throws Error if structure is invalid
 */
function validateFinalStructure(testyTarget: TestyTarget): void {
    // Template variables must match with expression names
    if (testyTarget.msg) {
        const templateVars = extractTemplateVariables(testyTarget.msg.template);

        for (const variable of templateVars) {
            const found = testyTarget.with.some(w => w.name === variable);

            if (!found) {
                throw new ContextError(
                    `Message template variable not found: ${variable}`,
                    {
                        details: {
                            variable,
                            template: testyTarget.msg.template,
                            withVariables: testyTarget.with.map(w => w.name)
                        }
                    }
                );
            }
        }
    }

    // All nodes must have evaluators
    validateAllNodesHaveEvaluators(testyTarget);

    // Check for invalid structure and cycles
    validateExpressionStructure(testyTarget);
}

/**
 * Find the root node in an expression.
 *
 * @param nodes Expression nodes
 * @returns Root node or undefined if not found
 */
function findRootNode(nodes: ExprNodes): ExprNode | undefined {
    return Object.values(nodes).find(node => node.parent === null);
}

/**
 * Extract variable names from a template string.
 *
 * @param template Template string
 * @returns Array of variable names
 */
function extractTemplateVariables(template: string): string[] {
    const matches = template.match(/#{([^}]+)}/g) || [];
    return matches.map(match => match.substring(2, match.length - 1));
}

/**
 * Validate all nodes have evaluator functions.
 *
 * @param testyTarget TestyTarget to validate
 * @throws Error if any node is missing an evaluator
 */
function validateAllNodesHaveEvaluators(testyTarget: TestyTarget): void {
    // Check testy expression nodes
    Object.entries(testyTarget.validation.nodes).forEach(([id, node]) => {
        if (!node.eval) {
            throw new NodeEvaluationError(
                `Missing evaluator for node ${id}`,
                { details: { nodeId: id, node } }
            );
        }
    });

    // Check with expression nodes
    testyTarget.with.forEach(withExpr => {
        Object.entries(withExpr.nodes).forEach(([id, node]) => {
            if (!node.eval) {
                throw new NodeEvaluationError(
                    `Missing evaluator for with node ${id}`,
                    {
                        details: {
                            withName: withExpr.name,
                            nodeId: id,
                            node
                        }
                    }
                );
            }
        });
    });
}

/**
 * Validate node structure and with() references
 *
 * @param testyTarget TestyTarget to validate
 * @throws Error if structure is invalid
 */
function validateExpressionStructure(testyTarget: TestyTarget): void {
    // Validate testy expression has a root node
    const testyExpr = testyTarget.validation
    const testyRootNode = findRootNode(testyExpr.nodes);
    if (!testyRootNode) {
        throw new BadValidationExpressionError(
            'Testy expression missing',
            { details: { testyTarget } }
        );
    }

    // Validate each with() expression has a root node
    testyTarget.with.forEach(withExpr => {
        const withRootNode = findRootNode(withExpr.nodes);
        if (!withRootNode) {
            throw new BadValidationExpressionError(
                `With expression ${withExpr.name} missing`,
                { details: { testyTarget } }
            );
        }
    });

    // Validate with() reference ordering
    validateWithReferences(testyTarget);
}

/**
 * Validate that with() expressions only reference previous with() expressions
 * This enforces a topological ordering which inherently prevents cycles
 *
 * @param testyTarget TestyTarget to validate
 * @throws UserError if a with() references a later with()
 */
function validateWithReferences(testyTarget: TestyTarget): void {
    // Build map of with() variable names to their position
    const withPositions = new Map<string, number>();
    testyTarget.with.forEach((w, idx) => {
        withPositions.set(w.name, idx);
    });

    // For each with expression, find all references to other with variables
    // and validate they only reference previous with() expressions
    for (let i = 0; i < testyTarget.with.length; i++) {
        const withExpr = testyTarget.with[i];
        const withCode = withExpr.code;

        // Check for references to other with variables in the code
        for (const [otherWithName, otherWithPos] of withPositions.entries()) {
            // Skip checking against itself
            if (otherWithName === withExpr.name) continue;

            // Check if this with() refers to the other with() variable
            // This is a simple check looking for the variable name in the code
            // Implements the constraint that a with() variable _must_ only reference previous with() variables.
            if (withCode.includes(otherWithName) && otherWithPos >= i) {
                throw new ContextError(
                    `with('${withExpr.name}') references '${otherWithName}' which is defined later in the chain`,
                    {
                        details: {
                            withExpr,
                            referencedName: otherWithName,
                            position: i,
                            referencedPosition: otherWithPos
                        }
                    }
                );
            }
        }
    }
}

/**
 * Handle errors during building.
 *
 * @param error Error that occurred
 * @param TestyAST AST being processed
 * @param suppressErrors Whether to suppress errors
 * @returns Placeholder expression if errors are suppressed
 * @throws Original error if not suppressed
 */
function handleBuilderError(
    error: unknown,
    TestyAST: TestyAST,
    suppressErrors: boolean
): TestyTarget {
    if (!suppressErrors) {
        // Rethrow the error if we're not suppressing
        if (error instanceof TestyError) {
            throw error;
        }

        // Wrap other errors
        const wrappedError = error instanceof Error ? error : new Error(String(error));
        throw new TestyBuilderError(
            `Failed to generate TestyTarget: ${wrappedError.message}`,
            wrappedError,
            {
                TestyAST,
                originalError: wrappedError
            }
        );
    }

    // Log the error but don't throw
    if (error instanceof ContextError || error instanceof DslSyntaxError || error instanceof ExpressionSyntaxError) {
        logger.error('Testy Usage Error:', {
            message: error instanceof Error ? error.message : String(error),
            code: 'USER_ERROR',
            details: error instanceof TestyError ? error.details : { error }
        });
    } else {
        const unexpectedError = error instanceof TestyError
            ? error
            : new UnexpectedError(
                'An unexpected error occurred during expression building',
                {
                    cause: error,
                    details: {
                        originalError: error,
                        TestyAST
                    }
                }
            );

        logger.error('Testy Internal Error:', {
            message: unexpectedError.message,
            code: unexpectedError.code,
            details: unexpectedError.details,
            stack: unexpectedError instanceof Error ? unexpectedError.stack : undefined
        });
    }

    // Return a placeholder expression that will pass validation
    return createPlaceholderExpression();
}

/**
 * Create a placeholder expression that will pass validation.
 *
 * @returns Simple TestyTarget that always returns true
 */
function createPlaceholderExpression(): TestyTarget {
    // Create a minimal expression that will pass validation
    return {
        validation: {
            code: 'true',
            loc: [0, 0],
            nodes: {
                0: {
                    code: 'true',
                    parent: null,
                    eval: () => true
                }
            }
        },
        with: []
    };
}


// Add function extraction support for testing
if (typeof global !== 'undefined') {
    (global as any).__extractPrivateFunction = (name: string) => {
        const fn = {
            findRootNode,
            extractTemplateVariables,
            validateInputs,
            validateFinalStructure,
            validateAllNodesHaveEvaluators,
            validateExpressionStructure,
            validateWithReferences,
            handleBuilderError,
            createPlaceholderExpression
        }[name];

        return fn;
    };
}
