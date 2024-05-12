/**
 * Runtime verification system for Testy.
 */

import { VerifyExpression, VerificationError } from "./types.js";
import { formatMessage, buildEvaluationSteps, findRootNode } from "./utils.js";

/**
 * Evaluates a VerifyExpression and throws an error if verification fails.
 *
 * @param verifyExpr The VerifyExpression to evaluate
 * @param context Optional context object with values
 * @returns true if verification succeeds, never returns false (throws instead)
 * @throws VerificationError if verification fails
 */
export function _testy_verify(verifyExpr: VerifyExpression, context: Record<string, any> = {}): boolean {
    // Skip if disabled
    if (verifyExpr.enabled === false) {
        return true;
    }

    try {
        // First evaluate with expressions to build context
        const withContext = buildWithContext(verifyExpr, context);

        // Then evaluate main expression
        const result = evaluateExpression(verifyExpr.verify.nodes, withContext);

        // Check result
        if (!result) {
            throw new VerificationError({
                message: formatErrorMessage(verifyExpr, withContext),
                context: withContext,
                result: false
            });
        }

        return true;
    } catch (err: unknown) {
        // Enhance error with verification details
        if (err instanceof VerificationError) {
            throw err;
        }

        const error = err instanceof Error ? err : new Error(String(err));

        throw new VerificationError({
            message: error.message,
            error,
            context,
            verifyExpr
        });
    }
}

/**
 * Build context from with expressions.
 *
 * @param verifyExpr The VerifyExpression
 * @param outerContext Outer context object
 * @returns Combined context object
 */
function buildWithContext(verifyExpr: VerifyExpression, outerContext: Record<string, any>): Record<string, any> {
    const context = { ...outerContext };

    // Evaluate each with expression
    for (const withExpr of verifyExpr.with) {
        try {
            const result = evaluateExpression(withExpr.nodes, context);
            context[withExpr.name] = result;
        } catch (err: unknown) {
            // Enhance error with with expression details
            const error = err instanceof Error ? err : new Error(String(err));

            throw new VerificationError({
                message: error.message,
                withExpression: withExpr.name,
                error
            });
        }
    }

    return context;
}

/**
 * Evaluate an expression using its nodes.
 *
 * @param nodes Expression nodes
 * @param context Context object
 * @returns Evaluation result
 */
function evaluateExpression(nodes: Record<number, any>, context: Record<string, any>): any {
    // Track results for each node
    const results: Record<number, any> = {};

    // Find root node
    const rootId = findRootNode(nodes);

    if (rootId === null) {
        throw new Error("No root node found");
    }

    // Evaluate from root (recursively evaluates children first)
    return evaluateNode(rootId, nodes, context, results);
}

/**
 * Evaluate a node and its dependencies.
 *
 * @param nodeId Node ID to evaluate
 * @param nodes All nodes
 * @param context Context object
 * @param results Results cache
 * @returns Evaluation result
 */
function evaluateNode(
    nodeId: number,
    nodes: Record<number, any>,
    context: Record<string, any>,
    results: Record<number, any>
): any {
    // Return cached result if available
    if (nodeId in results) {
        return results[nodeId];
    }

    const node = nodes[nodeId];

    // First evaluate child nodes (any node that has this node as parent)
    const children = Object.entries(nodes)
        .filter(([_, n]) => n.parent === nodeId)
        .map(([id]) => Number(id));

    for (const childId of children) {
        results[childId] = evaluateNode(childId, nodes, context, results);
    }

    try {
        // Evaluate this node
        results[nodeId] = node.eval(context, results);
        return results[nodeId];
    } catch (err: unknown) {
        // Enhance error with node information
        const error = err instanceof Error ? err : new Error(String(err));

        throw new VerificationError({
            message: error.message,
            failedNode: nodeId,
            nodeCode: node.code,
            evaluationSteps: buildEvaluationSteps(results, nodes)
        });
    }
}

/**
 * Format error message from VerifyExpression and context.
 *
 * @param verifyExpr The VerifyExpression
 * @param context Context object
 * @returns Formatted error message
 */
function formatErrorMessage(verifyExpr: VerifyExpression, context: Record<string, any>): string {
    if (!verifyExpr.msg) {
        return "Verification failed";
    }

    return formatMessage(verifyExpr.msg.template, context);
}
