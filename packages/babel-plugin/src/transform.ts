import * as t from '@babel/types';
import { parse } from '@babel/parser';
import traverse, { NodePath } from '@babel/traverse';
import { Expression, CallExpression, MemberExpression, Identifier } from '@babel/types';
import { Transform, RuntimeConfig, ChainMetadata, ExpressionMetadata } from './transform-types.js';

/**
 * Transform implementation for converting expressions to metadata
 */
export class BabelTransform implements Transform {
    transformExpression(code: string, config: RuntimeConfig): ChainMetadata {
        // Parse the code into an AST
        const ast = parse(code);

        // Track expression metadata
        let mainExpression: ExpressionMetadata | undefined;
        const withExpressions: ChainMetadata['withExpressions'] = [];
        let evaluationOrder = 0;

        // Traverse the AST to build metadata
        traverse.default(ast, {
            CallExpression: {
                enter: (path: NodePath<CallExpression>) => {
                    const callee = path.node.callee;
                    if (t.isIdentifier(callee) && callee.name === config.verifyName) {
                        // Found verify() call
                        mainExpression = this.createExpressionMetadata(
                            path.node.arguments[0],
                            evaluationOrder++
                        );
                    }
                }
            },
            MemberExpression: {
                enter: (path: NodePath<MemberExpression>) => {
                    if (t.isIdentifier(path.node.property) && path.node.property.name === 'with') {
                        // Found with() call
                        const callExpr = path.parent;
                        if (t.isCallExpression(callExpr) && callExpr.arguments.length >= 2) {
                            const [nameArg, valueArg] = callExpr.arguments;
                            if (t.isStringLiteral(nameArg)) {
                                withExpressions.push({
                                    name: nameArg.value,
                                    expression: this.createExpressionMetadata(
                                        valueArg,
                                        evaluationOrder++
                                    ),
                                    dependencies: []
                                });
                            }
                        }
                    }
                }
            }
        });

        if (!mainExpression) {
            throw new Error('No verify() call found');
        }

        return {
            mainExpression,
            withExpressions,
            evaluationOrder: this.buildEvaluationOrder(mainExpression, withExpressions)
        };
    }

    private createExpressionMetadata(
        node: t.Node,
        order: number
    ): ExpressionMetadata {
        const id = `expr_${order}`;
        const children: ExpressionMetadata[] = [];
        const dependencies: string[] = [];

        // Traverse the expression to build metadata
        traverse.default(t.file(t.program([t.expressionStatement(node as Expression)])), {
            Identifier: {
                enter: (path: NodePath<Identifier>) => {
                    // Track dependencies on context variables
                    if (!path.scope.hasBinding(path.node.name)) {
                        dependencies.push(path.node.name);
                    }
                }
            },
            Expression: {
                enter: (path: NodePath<Expression>) => {
                    if (path.node !== node) {
                        // Add child expressions
                        children.push(this.createExpressionMetadata(
                            path.node,
                            order + children.length + 1
                        ));
                    }
                }
            }
        });

        return {
            id,
            type: node.type,
            code: this.generateCode(node),
            children,
            evaluationOrder: order,
            dependencies,
            location: {
                start: node.loc ? { line: node.loc.start.line, column: node.loc.start.column } : { line: 0, column: 0 },
                end: node.loc ? { line: node.loc.end.line, column: node.loc.end.column } : { line: 0, column: 0 }
            }
        };
    }

    private generateCode(node: t.Node): string {
        // Simple code generation for now
        // In practice, we'd use @babel/generator
        return node.type === 'StringLiteral' ? `"${node.value}"` :
            node.type === 'NumericLiteral' ? String(node.value) :
            node.type === 'BooleanLiteral' ? String(node.value) :
            node.type === 'Identifier' ? node.name :
            node.type === 'BinaryExpression' ? `${this.generateCode(node.left)} ${node.operator} ${this.generateCode(node.right)}` :
            node.type === 'CallExpression' ? `${this.generateCode(node.callee)}(${node.arguments.map(arg => this.generateCode(arg)).join(', ')})` :
            '/* unsupported */';
    }

    private buildEvaluationOrder(
        main: ExpressionMetadata,
        withExprs: ChainMetadata['withExpressions']
    ): string[] {
        const order: string[] = [];

        // Add with expressions in order
        for (const withExpr of withExprs) {
            order.push(withExpr.expression.id);
            order.push(...this.collectChildIds(withExpr.expression));
        }

        // Add main expression and its children
        order.push(main.id);
        order.push(...this.collectChildIds(main));

        return order;
    }

    private collectChildIds(expr: ExpressionMetadata): string[] {
        const ids: string[] = [];
        for (const child of expr.children) {
            ids.push(child.id);
            ids.push(...this.collectChildIds(child));
        }
        return ids;
    }
}

/**
 * Create a new transform instance
 */
export function createTransform(): Transform {
    return new BabelTransform();
}
