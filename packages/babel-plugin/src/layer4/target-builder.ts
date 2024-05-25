/**
 * TestyTarget builder for Testy validation system.
 *
 * This module is responsible for assembling TestyAST and expression
 * nodes into the final TestyTarget structure.
 */

import {
    TestyTarget,
    TestyAST,
    TransformationError,
    TestyError
} from '@cmdr-dev/testy-core';
import { getLogger } from '@cmdr-dev/testy-shared';
import { buildExpressionNodes, ExprNodeGenerator } from '../layer3/index.js';
import { validateInputs, validateFinalStructure } from './target-validator.js';
import { handleBuilderError, createPlaceholderExpression } from './error-handling.js';

// Module logger
const logger = getLogger('babel-plugin:target-builder');

/**
 * Compiles a TestyAST directly into a TestyTarget.
 *
 * This function handles the complete transformation process from a TestyAST
 * to a fully formed TestyTarget, including generating expression nodes for
 * all validation and with expressions using a single generator to ensure
 * global ID uniqueness.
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
        logger.debug('Compiling TestyAST to TestyTarget with global ID sequencing');

        // Create a single generator instance for global ID sequencing
        const generator = new ExprNodeGenerator();

        // Generate expression nodes for the main validation expression
        const { nodes: testyNodes } = generator.generateNodes(
            testyAST.validation.expression,
            { isContextArrow: testyAST.validation.isContextArrow }
        );

        // Generate expression nodes for with expressions using the same generator
        const withNodes = testyAST.with.map(w => {
            const { nodes } = generator.generateNodes(
                w.expression,
                { isContextArrow: w.isContextArrow }
            );
            return nodes;
        });

        // Use the existing _buildTestyTarget function to assemble the final TestyTarget
        return buildTestyTarget(testyAST, testyNodes, withNodes, suppressErrors);
    } catch (err: unknown) {
        // If suppressErrors is true, pass through to buildTestyTarget
        // which will handle error logging and return a placeholder
        if (suppressErrors) {
            return buildTestyTarget(testyAST, {}, [], true);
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
 * Build a TestyTarget from a TestyAST and expression nodes.
 *
 * @param TestyAST TestyAST from TestyDSL parser
 * @param testyExprNodes Expression nodes for testy expression
 * @param withExprNodes Expression nodes for with expressions
 * @param suppressErrors Whether to suppress errors or throw them (default: false)
 * @returns Final TestyTarget structure
 */
export function buildTestyTarget(
    TestyAST: TestyAST,
    testyExprNodes: Record<number, any>,
    withExprNodes: Record<number, any>[],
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
                nodes: testyExprNodes,
                isContextArrow: TestyAST.validation.isContextArrow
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
                nodes: withExprNodes[index],
                isContextArrow: withItem.isContextArrow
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
