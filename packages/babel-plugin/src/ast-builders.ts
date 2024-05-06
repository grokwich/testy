import {
    arrowFunctionExpression,
    blockStatement,
    returnStatement,
    objectExpression,
    objectProperty,
    identifier,
    stringLiteral,
    numericLiteral,
    Expression,
    ObjectProperty,
    callExpression,
    memberExpression,
    assignmentExpression,
    expressionStatement
} from '@babel/types';
import { EvaluationStep } from './types.js';

/**
 * Create a simple property node
 */
function createProperty(name: string, value: Expression): ObjectProperty {
    return objectProperty(identifier(name), value);
}

/**
 * Create a string literal property
 */
function createStringProperty(name: string, value: string): ObjectProperty {
    return createProperty(name, stringLiteral(value));
}

/**
 * Create a numeric literal property
 */
function createNumberProperty(name: string, value: number): ObjectProperty {
    return createProperty(name, numericLiteral(value));
}

/**
 * Create a location object
 */
function createLocationObject(location: any): Expression {
    return objectExpression([
        createProperty('start', objectExpression([
            createNumberProperty('line', location?.start?.line || 0),
            createNumberProperty('column', location?.start?.column || 0)
        ])),
        createProperty('end', objectExpression([
            createNumberProperty('line', location?.end?.line || 0),
            createNumberProperty('column', location?.end?.column || 0)
        ]))
    ]);
}

/**
 * Create a step object from raw step data
 */
function createStepObject(step: EvaluationStep): ObjectProperty {
    // Create an eval call to get the result
    const evalCall = callExpression(identifier('eval'), [stringLiteral(step.code)]);

    return createProperty(
        step.resultId,
        objectExpression([
            createStringProperty('type', step.type),
            createStringProperty('code', step.code),
            createProperty('value', evalCall)
        ])
    );
}

import {
    variableDeclaration,
    variableDeclarator,
    Statement
} from '@babel/types';

/**
 * Create a variable declaration statement
 */
function createVariableDeclaration(name: string, value: Expression): Statement {
    return variableDeclaration(
        'const',
        [variableDeclarator(identifier(name), value)]
    );
}

/**
 * Create steps object from multiple steps
 */
function createStepsObject(steps: EvaluationStep[]): Expression {
    return objectExpression(
        steps.map(step => createStepObject(step))
    );
}

/**
 * Create a single with result object
 */
function createWithResultObject(name: string, metadata: {
    steps: EvaluationStep[];
    withContext?: { definedNames: string[]; evaluationOrder: string[] };
}): ObjectProperty {
    const lastStep = metadata.steps[metadata.steps.length - 1];
    // Create an eval call to get the result
    const evalCall = callExpression(identifier('eval'), [stringLiteral(lastStep.code)]);

    return createProperty(
        name,
        objectExpression([
            createProperty('result', evalCall),
            createProperty('steps', createStepsObject(metadata.steps)),
            createProperty('resolvesFromContext', metadata.withContext ?
                objectExpression(metadata.withContext.definedNames.map(name =>
                    createStringProperty(name, name)
                )) :
                objectExpression([])
            )
        ])
    );
}

/**
 * Create with results object from multiple with expressions
 */
function createWithResultsObject(withMetas: Array<{ name: string; metadata: any }>): Expression {
    return objectExpression(
        withMetas.map(({ name, metadata }) => createWithResultObject(name, metadata))
    );
}

/**
 * Create main expression metadata object
 */
function createMainExpressionMetadata(mainMeta: any): Expression {
    return objectExpression([
        createStringProperty('code', mainMeta.code),
        createProperty('location', createLocationObject(mainMeta.location))
    ]);
}

/**
 * Create with expression metadata object
 */
function createWithExpressionMetadata(name: string, metadata: any): ObjectProperty {
    return createProperty(
        name,
        objectExpression([
            createStringProperty('code', metadata.code),
            createProperty('location', createLocationObject(metadata.location))
        ])
    );
}

/**
 * Create with expressions metadata object from multiple with expressions
 */
function createWithExpressionsMetadata(withMetas: Array<{ name: string; metadata: any }>): Expression {
    return objectExpression(
        withMetas.map(({ name, metadata }) => createWithExpressionMetadata(name, metadata))
    );
}

/**
 * Create an evaluation function AST node
 */
export function createEvaluationFunction(
    mainMeta: any,
    withMetas: Array<{ name: string; metadata: any }>
): Expression {
    const lastStep = mainMeta.steps[mainMeta.steps.length - 1];
    // Create an eval call to get the result
    const evalCall = callExpression(identifier('eval'), [stringLiteral(lastStep.code)]);

    const statements = [
        // Create initial empty context
        createVariableDeclaration(
            'context',
            objectExpression([])
        ),

        // First evaluate with expressions in order, building context progressively
        ...withMetas.flatMap(({ name, metadata }) => {
            const lastWithStep = metadata.steps[metadata.steps.length - 1];
            return [
                // Evaluate the with expression
                createVariableDeclaration(
                    `_with_${name}`,
                    callExpression(identifier('eval'), [stringLiteral(lastWithStep.code)])
                ),
                // Update context by assigning new value
                expressionStatement(
                    assignmentExpression(
                        '=',
                        memberExpression(
                            identifier('context'),
                            identifier(name),
                            false
                        ),
                        identifier(`_with_${name}`)
                    )
                )
            ];
        }),

        // Return final result with all metadata
        returnStatement(
            objectExpression([
                createProperty('result', evalCall),
                createProperty('steps', createStepsObject(mainMeta.steps)),
                createProperty('withResults', createWithResultsObject(withMetas)),
                createProperty('context', identifier('context')),
                createProperty('evaluationOrder', objectExpression([
                    createProperty('withNames', objectExpression(
                        withMetas.map(({ name: withName }) => createStringProperty(withName, withName))
                    )),
                    createProperty('sequence', objectExpression(
                        mainMeta.steps.map((step: EvaluationStep) => createStringProperty(step.resultId, step.code))
                    ))
                ]))
            ])
        )
    ];

    return arrowFunctionExpression([], blockStatement(statements));
}

/**
 * Create a metadata object AST node
 */
export function createMetadataObject(
    mainMeta: any,
    withMetas: Array<{ name: string; metadata: any }>
): Expression {
    return objectExpression([
        createProperty('mainExpression', createMainExpressionMetadata(mainMeta)),
        createProperty('withExpressions', createWithExpressionsMetadata(withMetas)),
        createProperty('evaluationOrder', objectExpression([
            createProperty('withNames', objectExpression(
                withMetas.map(({ name: withName }) => createStringProperty(withName, withName))
            )),
            createProperty('sequence', objectExpression(
                mainMeta.steps.map((step: EvaluationStep) => createStringProperty(step.resultId, step.code))
            ))
        ]))
    ]);
}
