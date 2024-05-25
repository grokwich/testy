/**
 * TestyTarget validator for Testy validation system.
 *
 * This module is responsible for validating TestyAST and TestyTarget structures.
 */

import {
    TestyTarget,
    TestyAST,
    DslSyntaxError,
    ContextError,
    TransformationError,
    NodeEvaluationError,
    BadValidationExpressionError
} from '@cmdr-dev/testy-core';
import { getLogger } from '@cmdr-dev/testy-shared';
import { ExprNode, ExprNodes } from '../layer3/index.js';

// Module logger
const logger = getLogger('babel-plugin:target-validator');

/**
 * Validate inputs to the builder.
 *
 * @param TestyAST TestyAST to validate
 * @param testyExprNodes Testy expression nodes
 * @param withExprNodes With expression nodes
 * @throws Error if inputs are invalid
 */
export function validateInputs(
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
export function validateFinalStructure(testyTarget: TestyTarget): void {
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
export function findRootNode(nodes: ExprNodes): ExprNode | undefined {
    return Object.values(nodes).find(node => node.parent === null);
}

/**
 * Extract variable names from a template string and validate they are valid identifiers.
 *
 * @param template Template string
 * @returns Array of variable names
 * @throws DslSyntaxError if any variable is not a valid identifier
 */
export function extractTemplateVariables(template: string): string[] {
    const matches = template.match(/#{([^}]+)}/g) || [];
    const variables = matches.map(match => match.substring(2, match.length - 1));

    // Validate each variable is a valid JavaScript identifier
    const identifierRegex = /^[a-zA-Z_$][a-zA-Z0-9_$]*$/;

    for (const variable of variables) {
        if (!identifierRegex.test(variable)) {
            throw new DslSyntaxError(
                `Template variable '${variable}' must be a valid identifier. Use .with("${variable.replace(/\./g, '_')}", ${variable}) to alias complex expressions.`,
                {
                    details: {
                        variable,
                        template,
                        suggestion: variable.includes('.')
                            ? `Use .with("${variable.replace(/\./g, '_')}", ${variable})`
                            : 'Use only letters, numbers, underscore, and dollar sign'
                    }
                }
            );
        }
    }

    return variables;
}

/**
 * Validate all nodes have required properties.
 *
 * @param testyTarget TestyTarget to validate
 * @throws Error if any node is missing required properties
 */
function validateAllNodesHaveEvaluators(testyTarget: TestyTarget): void {
    // Check testy expression nodes
    Object.entries(testyTarget.validation.nodes).forEach(([id, node]) => {
        if (!node.code || node.parent === undefined) {
            throw new NodeEvaluationError(
                `Invalid node structure for node ${id}`,
                { details: { nodeId: id, node } }
            );
        }
    });

    // Check with expression nodes
    testyTarget.with.forEach(withExpr => {
        Object.entries(withExpr.nodes).forEach(([id, node]) => {
            if (!node.code || node.parent === undefined) {
                throw new NodeEvaluationError(
                    `Invalid node structure for with node ${id}`,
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
