/**
 * VerifyExpression builder for Testy verification system.
 *
 * This module is responsible for assembling SourceChain and expression
 * nodes into the final VerifyExpression structure.
 */

import { SourceChain } from './chain-parser.js';
import { ExprNodes, ExprNode, TestyError } from './expr-generator.js';

// Error classes for verification building
export class VerifyBuilderError extends TestyError {}

export class UserError extends VerifyBuilderError {
    constructor(details: Record<string, any>) {
        super(details.message || 'User error in verification chain', details);
        this.code = details.code || 'USER_ERROR';
    }
}

export class InternalError extends VerifyBuilderError {
    constructor(details: Record<string, any>) {
        super(details.message || 'Internal error in builder implementation', details);
        this.code = details.code || 'INTERNAL_ERROR';
    }
}

// Define VerifyExpression locally to avoid import issues
export interface VerifyExpression {
    verify: {
        code: string;
        loc: [number, number];
        nodes: ExprNodes;
    };
    msg?: {
        template: string;
        loc: [number, number];
    };
    with: Array<{
        name: string;
        code: string;
        loc: [number, number];
        nodes: ExprNodes;
    }>;
    throws?: {
        errorType: any;
        loc?: [number, number];
    };
    enabled?: boolean;
}

/**
 * Simple debugging logger
 */
function log(message: string, obj?: any): void {
    console.log(`[L4-VERIFY-BUILDER] ${message}`);
    if (obj !== undefined) {
        if (typeof obj === 'object') {
            console.log(JSON.stringify(obj, null, 2));
        } else {
            console.log(obj);
        }
    }
}

/**
 * Generate a VerifyExpression from a SourceChain and expression nodes.
 *
 * @param sourceChain SourceChain from chain parser
 * @param verifyExprNodes Expression nodes for verify expression
 * @param withExprNodes Expression nodes for with expressions
 * @param suppressErrors Whether to suppress errors or throw them (default: false)
 * @returns Final VerifyExpression structure
 */
export function generateVerifyExpression(
    sourceChain: SourceChain,
    verifyExprNodes: ExprNodes,
    withExprNodes: ExprNodes[],
    suppressErrors: boolean = false
): VerifyExpression {
    try {
        log('Generating VerifyExpression');
        // Validate inputs
        validateInputs(sourceChain, verifyExprNodes, withExprNodes);

        // Build verify expression
        const verifyExpr: VerifyExpression = {
            verify: {
                code: sourceChain.verify.expression,
                loc: sourceChain.verify.loc,
                nodes: verifyExprNodes
            },
            with: []
        };

        // Add message if present
        if (sourceChain.msg) {
            verifyExpr.msg = {
                template: sourceChain.msg.template,
                loc: sourceChain.msg.loc
            };
        }

        // Add with expressions
        sourceChain.with.forEach((withItem, index) => {
            verifyExpr.with.push({
                name: withItem.name,
                code: withItem.expression,
                loc: withItem.loc,
                nodes: withExprNodes[index]
            });
        });

        // Add throws if present
        if (sourceChain.throws) {
            verifyExpr.throws = {
                errorType: sourceChain.throws.errorType,
                loc: sourceChain.throws.loc
            };
        }

        // Add enabled flag if present
        if (sourceChain.enabled !== undefined) {
            verifyExpr.enabled = sourceChain.enabled;
        }

        // Final validation of the complete structure
        validateFinalStructure(verifyExpr);

        log('VerifyExpression generated successfully');
        return verifyExpr;
    } catch (err: unknown) {
        // Handle builder errors based on type and configuration
        return handleBuilderError(err, sourceChain, suppressErrors);
    }
}

/**
 * Validate inputs to the builder.
 *
 * @param sourceChain SourceChain to validate
 * @param verifyExprNodes Verify expression nodes
 * @param withExprNodes With expression nodes
 * @throws Error if inputs are invalid
 */
function validateInputs(
    sourceChain: SourceChain,
    verifyExprNodes: ExprNodes,
    withExprNodes: ExprNodes[]
): void {
    // Verify expression is required
    if (!sourceChain.verify || !sourceChain.verify.expression) {
        throw new UserError({
            code: 'MISSING_VERIFICATION_EXPRESSION',
            message: 'Missing verification expression',
            details: { sourceChain }
        });
    }

    // Verify expression nodes are required
    if (!verifyExprNodes || Object.keys(verifyExprNodes).length === 0) {
        throw new InternalError({
            code: 'MISSING_VERIFY_NODES',
            message: 'Missing verify expression nodes',
            details: {
                sourceChain,
                verifyExprNodes
            }
        });
    }

    // With expression nodes must match with expressions
    if (sourceChain.with.length !== withExprNodes.length) {
        throw new InternalError({
            code: 'WITH_NODES_MISMATCH',
            message: 'With expression nodes count mismatch',
            details: {
                sourceWithCount: sourceChain.with.length,
                nodesWithCount: withExprNodes.length,
                sourceChain,
                withExprNodes
            }
        });
    }
}

/**
 * Validate the final VerifyExpression structure.
 *
 * @param verifyExpr VerifyExpression to validate
 * @throws Error if structure is invalid
 */
function validateFinalStructure(verifyExpr: VerifyExpression): void {
    // Template variables must match with expression names
    if (verifyExpr.msg) {
        const templateVars = extractTemplateVariables(verifyExpr.msg.template);

        for (const variable of templateVars) {
            const found = verifyExpr.with.some(w => w.name === variable);

            if (!found) {
                throw new UserError({
                    code: 'MISSING_TEMPLATE_VARIABLE',
                    message: `Message template variable not found: ${variable}`,
                    details: {
                        variable,
                        template: verifyExpr.msg.template,
                        withVariables: verifyExpr.with.map(w => w.name)
                    }
                });
            }
        }
    }

    // All nodes must have evaluators
    validateAllNodesHaveEvaluators(verifyExpr);

    // Check for cycles and root nodes
    checkForNodeCycles(verifyExpr);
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
 * @param verifyExpr VerifyExpression to validate
 * @throws Error if any node is missing an evaluator
 */
function validateAllNodesHaveEvaluators(verifyExpr: VerifyExpression): void {
    // Check verify expression nodes
    Object.entries(verifyExpr.verify.nodes).forEach(([id, node]) => {
        if (!node.eval) {
            throw new InternalError({
                code: 'MISSING_EVALUATOR',
                message: `Missing evaluator for node ${id}`,
                details: { nodeId: id, node }
            });
        }
    });

    // Check with expression nodes
    verifyExpr.with.forEach(withExpr => {
        Object.entries(withExpr.nodes).forEach(([id, node]) => {
            if (!node.eval) {
                throw new InternalError({
                    code: 'MISSING_EVALUATOR',
                    message: `Missing evaluator for with node ${id}`,
                    details: {
                        withName: withExpr.name,
                        nodeId: id,
                        node
                    }
                });
            }
        });
    });
}

/**
 * Check for cycles in expression nodes.
 *
 * @param verifyExpr VerifyExpression to check
 * @throws Error if cycles are detected
 */
function checkForNodeCycles(verifyExpr: VerifyExpression): void {
    // Validate verify expression nodes
    validateNodeStructure(verifyExpr.verify.nodes, "verify expression", 'MISSING_VERIFY_ROOT',
        'Verify expression missing root node', { verifyExpr });

    // Validate with expression nodes
    verifyExpr.with.forEach(withExpr => {
        validateNodeStructure(withExpr.nodes, `with expression '${withExpr.name}'`, 'MISSING_WITH_ROOT',
            `With expression ${withExpr.name} missing root node`, { withExpr });
    });
}

/**
 * Validate nodes structure - checks for both cycles and missing root
 *
 * @param nodes Nodes to validate
 * @param contextName Description for error messages
 * @param missingRootCode Error code for missing root
 * @param missingRootMessage Error message for missing root
 * @param missingRootDetails Additional details for missing root error
 * @throws InternalError if structure is invalid
 */
function validateNodeStructure(
    nodes: ExprNodes,
    contextName: string,
    missingRootCode: string,
    missingRootMessage: string,
    missingRootDetails: Record<string, any>
): void {
    // First explicitly check for cycles
    checkNodesForCycles(nodes, contextName);

    // Only if no cycles were found, check for a root node
    const rootNode = findRootNode(nodes);
    if (!rootNode) {
        throw new InternalError({
            code: missingRootCode,
            message: missingRootMessage,
            details: missingRootDetails
        });
    }
}

/**
 * Check a set of nodes for cycles.
 *
 * @param nodes The nodes to check for cycles
 * @param contextName Human-readable name of this node context (for error messages)
 * @throws InternalError if a cycle is detected
 */
function checkNodesForCycles(nodes: ExprNodes, contextName: string): void {
    // Create a graph representation (with correct child->parent direction)
    const graph: Record<number, number[]> = {};

    // Build the graph (child->parent adjacency list)
    Object.entries(nodes).forEach(([idStr, node]) => {
        const id = Number(idStr);
        const parentId = node.parent;

        // Initialize if not exists
        if (!graph[id]) {
            graph[id] = [];
        }

        // Add edge from child to parent (following actual node structure)
        if (parentId !== null) {
            graph[id].push(parentId);

            // Check for direct cycle (A -> B -> A)
            if (nodes[parentId]?.parent === id) {
                throw new InternalError({
                    code: 'CYCLE_DETECTED',
                    message: `Direct cycle detected in ${contextName} between nodes ${id} and ${parentId}`,
                    details: {
                        nodeId: id,
                        parentId,
                        nodes
                    }
                });
            }
        }
    });

    // Track visited nodes and current recursion path
    const visited = new Set<number>();
    const recursionStack = new Set<number>();

    // DFS-based cycle detection
    function detectCycle(nodeId: number): void {
        // Already in recursion stack means we found a cycle
        if (recursionStack.has(nodeId)) {
            throw new InternalError({
                code: 'CYCLE_DETECTED',
                message: `Cycle detected in ${contextName} at node ${nodeId}`,
                details: {
                    nodeId,
                    nodes,
                    path: Array.from(recursionStack)
                }
            });
        }

        // Skip if already visited through another path
        if (visited.has(nodeId)) {
            return;
        }

        // Mark as visited and add to current path
        visited.add(nodeId);
        recursionStack.add(nodeId);

        // Visit all adjacent nodes (following parent links)
        for (const parentId of graph[nodeId] || []) {
            detectCycle(parentId);
        }

        // Remove from current path as we backtrack
        recursionStack.delete(nodeId);
    }

    // Start DFS from each node (to handle disconnected components)
    Object.keys(nodes).map(Number).forEach(nodeId => {
        if (!visited.has(nodeId)) {
            detectCycle(nodeId);
        }
    });
}

/**
 * Handle errors during building.
 *
 * @param error Error that occurred
 * @param sourceChain Source chain being processed
 * @param suppressErrors Whether to suppress errors
 * @returns Placeholder expression if errors are suppressed
 * @throws Original error if not suppressed
 */
function handleBuilderError(
    error: unknown,
    sourceChain: SourceChain,
    suppressErrors: boolean
): VerifyExpression {
    if (!suppressErrors) {
        // Rethrow the error if we're not suppressing
        if (error instanceof TestyError) {
            throw error;
        }

        // Wrap other errors
        const wrappedError = error instanceof Error ? error : new Error(String(error));
        throw new InternalError({
            code: 'BUILDER_FAILED',
            message: `Failed to generate VerifyExpression: ${wrappedError.message}`,
            details: {
                sourceChain,
                originalError: wrappedError
            }
        });
    }

    // Log the error but don't throw
    if (error instanceof UserError) {
        console.error('Testy Usage Error:', {
            message: error.message,
            code: error.code,
            details: error.details
        });
    } else {
        const unexpectedError = error instanceof InternalError
            ? error
            : new InternalError({
                code: 'UNEXPECTED_ERROR',
                message: 'An unexpected error occurred during expression building',
                details: {
                    originalError: error,
                    sourceChain
                }
            });

        console.error('Testy Internal Error:', {
            message: unexpectedError.message,
            code: unexpectedError.code,
            details: unexpectedError.details,
            stack: unexpectedError instanceof Error ? unexpectedError.stack : undefined
        });
    }

    // Return a placeholder expression that will pass verification
    return createPlaceholderExpression();
}

/**
 * Create a placeholder expression that will pass verification.
 *
 * @returns Simple VerifyExpression that always returns true
 */
function createPlaceholderExpression(): VerifyExpression {
    // Create a minimal expression that will pass verification
    return {
        verify: {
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
            checkForNodeCycles,
            checkNodesForCycles,
            handleBuilderError,
            createPlaceholderExpression
        }[name];

        return fn;
    };
}
