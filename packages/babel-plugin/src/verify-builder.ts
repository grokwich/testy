/**
 * VerifyExpression builder for Testy verification system.
 *
 * This module is responsible for assembling SourceChain and expression
 * nodes into the final VerifyExpression structure.
 */

import { SourceChain } from './chain-parser.js';
import { ExprNodes, generateExpressionNodes, generateExpressionEvaluator } from './expr-generator.js';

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
 * Generate a VerifyExpression from a SourceChain.
 *
 * @param chain Source chain from chain parser
 * @returns Final VerifyExpression structure
 */
export function generateVerifyExpression(chain: SourceChain): VerifyExpression {
    try {
        // Generate expression nodes for the main verification expression
        const { nodes: verifyNodes, rootId: verifyRootId } = generateExpressionNodes(chain.verify.expression);

        // Process with expressions
        const withExpressions = chain.with.map((w: {name: string; expression: string; loc: [number, number]}) => {
            const { nodes, rootId } = generateExpressionNodes(w.expression);
            return {
                name: w.name,
                code: w.expression,
                loc: w.loc,
                nodes,
                rootId
            };
        });

        // Assemble the final structure
        const verifyExpr: VerifyExpression = {
            verify: {
                code: chain.verify.expression,
                loc: chain.verify.loc,
                nodes: verifyNodes
            },
            with: withExpressions.map((w: {name: string; code: string; loc: [number, number]; nodes: ExprNodes}) => ({
                name: w.name,
                code: w.code,
                loc: w.loc,
                nodes: w.nodes
            }))
        };

        // Add optional fields if present
        if (chain.msg) {
            verifyExpr.msg = {
                template: chain.msg.template,
                loc: chain.msg.loc
            };
        }

        if (chain.throws) {
            verifyExpr.throws = {
                errorType: chain.throws.errorType,
                loc: chain.throws.loc
            };
        }

        if (chain.enabled !== undefined) {
            verifyExpr.enabled = chain.enabled;
        }

        // Validate the final structure
        validateVerifyExpression(verifyExpr);

        return verifyExpr;
    } catch (err: unknown) {
        const error = err instanceof Error ? err : new Error(String(err));
        throw new Error(`Failed to generate VerifyExpression: ${error.message}`);
    }
}

/**
 * Validate a VerifyExpression structure.
 *
 * @param expr VerifyExpression to validate
 * @throws Error if the structure is invalid
 */
function validateVerifyExpression(expr: VerifyExpression): void {
    // Must have verification expression
    if (!expr.verify || !expr.verify.code || !expr.verify.nodes) {
        throw new Error('Missing verification expression');
    }

    // With expressions must have name and nodes
    for (const w of expr.with) {
        if (!w.name) {
            throw new Error('With expression missing name');
        }
        if (!w.code) {
            throw new Error(`With expression "${w.name}" missing code`);
        }
        if (!w.nodes) {
            throw new Error(`With expression "${w.name}" missing nodes`);
        }
    }

    // Message template must have a value
    if (expr.msg && !expr.msg.template) {
        throw new Error('Message missing template');
    }

    // Throws must have an error type
    if (expr.throws && !expr.throws.errorType) {
        throw new Error('Throws missing error type');
    }
}

/**
 * Generate a runtime evaluator function for a VerifyExpression.
 *
 * @param expr VerifyExpression to evaluate
 * @returns Evaluator function
 */
export function generateRuntimeEvaluator(expr: VerifyExpression): (ctx: any) => boolean {
    // Generate evaluator for the main expression
    const mainEvaluator = generateMainEvaluator(expr.verify.nodes);

    // Generate evaluators for with expressions
    const withEvaluators = expr.with.map((w: {name: string; nodes: ExprNodes}) => ({
        name: w.name,
        evaluate: generateWithEvaluator(w.nodes)
    }));

    // Return a function that combines them all
    return (ctx: any) => {
        // Create a context with with expressions
        const context = { ...ctx };

        // Evaluate with expressions first
        for (const withEval of withEvaluators) {
            context[withEval.name] = withEval.evaluate(context);
        }

        // Then evaluate the main expression
        return mainEvaluator(context);
    };
}

/**
 * Generate an evaluator for the main expression.
 *
 * @param nodes Expression nodes
 * @returns Evaluator function
 */
function generateMainEvaluator(nodes: ExprNodes): (ctx: any) => boolean {
    // Find the root node
    const rootEntries = Object.entries(nodes).filter(([_, node]) => {
        const typedNode = node as {parent: number | null};
        return typedNode.parent === null;
    });

    if (rootEntries.length !== 1) {
        throw new Error(`Expected exactly one root node, found ${rootEntries.length}`);
    }

    const rootId = parseInt(rootEntries[0][0], 10);

    // Create an evaluator that returns a boolean
    return (ctx: any) => {
        // Create a results cache
        const results: Record<number, any> = {};

        // Evaluate the root node and all dependencies
        const evaluateNode = (nodeId: number): any => {
            // Return cached result if available
            if (nodeId in results) {
                return results[nodeId];
            }

            const node = nodes[nodeId];

            // First evaluate child nodes (any node that has this node as parent)
            const children = Object.entries(nodes)
                .filter(([_, n]) => {
                    const typedNode = n as {parent: number | null};
                    return typedNode.parent === nodeId;
                })
                .map(([id]) => parseInt(id, 10));

            for (const childId of children) {
                results[childId] = evaluateNode(childId);
            }

            // Evaluate this node
            results[nodeId] = node.eval(ctx, results);
            return results[nodeId];
        };

        // Start evaluation from root
        return Boolean(evaluateNode(rootId));
    };
}

/**
 * Generate an evaluator for a with expression.
 *
 * @param nodes Expression nodes
 * @returns Evaluator function
 */
function generateWithEvaluator(nodes: ExprNodes): (ctx: any) => any {
    // Find the root node
    const rootEntries = Object.entries(nodes).filter(([_, node]) => {
        const typedNode = node as {parent: number | null};
        return typedNode.parent === null;
    });

    if (rootEntries.length !== 1) {
        throw new Error(`Expected exactly one root node, found ${rootEntries.length}`);
    }

    const rootId = parseInt(rootEntries[0][0], 10);

    // Create an evaluator
    return (ctx: any) => {
        // Create a results cache
        const results: Record<number, any> = {};

        // Evaluate the root node and all dependencies
        const evaluateNode = (nodeId: number): any => {
            // Return cached result if available
            if (nodeId in results) {
                return results[nodeId];
            }

            const node = nodes[nodeId];

            // First evaluate child nodes (any node that has this node as parent)
            const children = Object.entries(nodes)
                .filter(([_, n]) => {
                    const typedNode = n as {parent: number | null};
                    return typedNode.parent === nodeId;
                })
                .map(([id]) => parseInt(id, 10));

            for (const childId of children) {
                results[childId] = evaluateNode(childId);
            }

            // Evaluate this node
            results[nodeId] = node.eval(ctx, results);
            return results[nodeId];
        };

        // Start evaluation from root
        return evaluateNode(rootId);
    };
}
