/**
 * Layer 3: Expression Generation
 *
 * This layer is responsible for generating expression nodes from source expressions,
 * with parent references and evaluator functions.
 */

import {
    ExprNode,
    ExprNodeGenerator
} from './expr-generator.js';

// Re-export types directly
export {
    ExpressionSyntaxError, ExprNode, InternalError, NodeEvaluationError,
    NodeGenerationError, TestyError,
    UserError, ExprNodeGenerator
} from './expr-generator.js';
export { ExprNodes };

// Re-export ExprNodes type
import { ExprNodes } from '@cmdr-dev/testy-core';

/**
 * Build expression nodes from a source expression.
 * This is the main entry point for expression node generation.
 *
 * @param source Source expression string
 * @param options Options including isContextArrow flag
 * @returns Object with nodes and root node ID
 */
export function buildExpressionNodes(source: string, options: { isContextArrow?: boolean } = {}): {
    nodes: Record<number, ExprNode>;
    rootId: number;
} {
    const generator = new ExprNodeGenerator();
    return generator.generateNodes(source, options);
}
