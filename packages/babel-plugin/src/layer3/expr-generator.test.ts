import { describe, it, expect } from 'vitest';
import { ExprNodeGenerator, ExprNode } from './expr-generator.js';
import * as t from '@babel/types';
import { generate } from '@babel/generator';


describe('ExprNodeGenerator', () => {
  const generator = new ExprNodeGenerator();

  // Helper function to convert Babel AST to readable code
  function astToString(node: t.Node): string {
    try {
      return generate(node).code;
    } catch (e) {
      return `[Failed to generate: ${e instanceof Error ? e.message : String(e)}]`;
    }
  }

  // Helper to visualize evaluator expressions
  function visualizeEvaluator(evalExpr: t.ArrowFunctionExpression): string {
    const params = evalExpr.params.map(p => (p as t.Identifier).name).join(', ');
    const body = astToString(evalExpr.body);
    return `(${params}) => ${body}`;
  }

  function visualizeNodes(nodes: Record<number, any>, rootId: number): string {
    let result = '';

    // First show the root node
    result += `Root Node (ID: ${rootId}):\n`;
    const rootNode = nodes[rootId];
    result += `- code: "${rootNode.code}"\n`;
    result += `- parent: ${rootNode.parent}\n`;
    result += `- nodeType: ${rootNode.nodeType}\n`;

    // Show metadata
    if (Object.keys(rootNode.meta || {}).length > 0) {
      result += `- meta: ${JSON.stringify(rootNode.meta)}\n`;
    }

    // Show evaluator function as string
    if (rootNode.evaluatorExpr) {
      result += `- evaluator: ${visualizeEvaluator(rootNode.evaluatorExpr)}\n`;
    }

    result += '\n';

    // Then show all nodes in order
    result += 'All Nodes:\n';
    Object.entries(nodes)
      .sort(([idA], [idB]) => Number(idA) - Number(idB))
      .forEach(([id, node]) => {
        result += `Node ID: ${id}\n`;
        result += `- code: "${node.code}"\n`;
        result += `- parent: ${node.parent}\n`;
        result += `- nodeType: ${node.nodeType}\n`;

        // Show location if available
        if (node.loc) {
          result += `- loc: [${node.loc[0]}, ${node.loc[1]}]\n`;
        }

        // Show metadata
        if (Object.keys(node.meta || {}).length > 0) {
          result += `- meta: ${JSON.stringify(node.meta)}\n`;
        }

        // Show evaluator function as string
        if (node.evaluatorExpr) {
          result += `- evaluator: ${visualizeEvaluator(node.evaluatorExpr)}\n`;
        }

        result += '\n';
      });

    return result;
  }

  // Test cases with simple expressions
  const testCases = [
    "age >= minAge",
    "x > 5",
    "user.age > 18 && user.isActive",
    "items.length === 0 ? 'Empty' : 'Has Items'",
    "a + b * c",
    // Parentheses for expression ordering
    "(a + b) * c",
    "a * (b + c)",
    "a && (b || c)",
    // Function calling
    "Math.max(a, b)",
    "items.filter(x => x > 10).length",
    "calculate(a + b, c * d)"
  ];

  // Context arrow test cases
  const contextTestCases = [
    "ctx.age >= minAge",
    "user.age > ctx.minAge",
    "ctx.x > 5 && ctx.y < 10"
  ];

  // Run tests for standard expressions
  testCases.forEach(expr => {
    it(`should generate nodes for: ${expr}`, () => {
      const { nodes, rootId } = generator.generateNodes(expr);

      // Log the visualized nodes for inspection
      console.log(`\n=== EXPRESSION: ${expr} ===\n`);
      console.log(visualizeNodes(nodes, rootId));

      // Simple validation that something was generated
      expect(Object.keys(nodes).length).toBeGreaterThan(0);
      expect(rootId).toBeGreaterThan(0);
    });
  });

  // Run tests for context arrow expressions
  contextTestCases.forEach(expr => {
    it(`should generate nodes for context arrow: ${expr}`, () => {
      const { nodes, rootId } = generator.generateNodes(expr, { isContextArrow: true });

      // Log the visualized nodes for inspection
      console.log(`\n=== CONTEXT ARROW EXPRESSION: ${expr} ===\n`);
      console.log(visualizeNodes(nodes, rootId));

      // Simple validation that something was generated
      expect(Object.keys(nodes).length).toBeGreaterThan(0);
      expect(rootId).toBeGreaterThan(0);

      // 'ctx' is a leaf node (the context parameter) under each ctx.<name> member node
      const ctxIds = Object.entries(nodes).filter(([, n]: [string, ExprNode]) => n.code === 'ctx').map(([id]) => Number(id));
      expect(ctxIds.length).toBe((expr.match(/\bctx\b/g) || []).length);
      for (const id of ctxIds) {
        expect(Object.values(nodes).some((n: ExprNode) => n.parent === id)).toBe(false);
        expect(nodes[nodes[id].parent as number].code).toMatch(/^ctx\./);
      }
    });
  });

  // Test expressions with parentheses and function calls
  it('should handle parentheses for expression ordering', () => {
    const expr = "(x + y) * z";
    const { nodes, rootId } = generator.generateNodes(expr);

    console.log(`\n=== PARENTHESES EXPRESSION: ${expr} ===\n`);
    console.log(visualizeNodes(nodes, rootId));

    expect(Object.keys(nodes).length).toBeGreaterThan(0);
    expect(rootId).toBeGreaterThan(0);
  });

  it('should handle function calls with multiple arguments', () => {
    const expr = "Math.max(a, b, c + d)";
    const { nodes, rootId } = generator.generateNodes(expr);

    console.log(`\n=== FUNCTION CALL EXPRESSION: ${expr} ===\n`);
    console.log(visualizeNodes(nodes, rootId));

    expect(Object.keys(nodes).length).toBeGreaterThan(0);
    expect(rootId).toBeGreaterThan(0);
  });

  it('should handle method chaining', () => {
    const expr = "items.filter(x => x > 10).map(x => x * 2)";
    const { nodes, rootId } = generator.generateNodes(expr);

    console.log(`\n=== METHOD CHAINING EXPRESSION: ${expr} ===\n`);
    console.log(visualizeNodes(nodes, rootId));

    expect(Object.keys(nodes).length).toBeGreaterThan(0);
    expect(rootId).toBeGreaterThan(0);
  });

  // Test a more complex expression
  it('should handle a complex expression with multiple operators', () => {
    const expr = "user.age >= 18 && (user.role === 'admin' || user.permissions.includes('edit'))";
    const { nodes, rootId } = generator.generateNodes(expr);

    console.log(`\n=== COMPLEX EXPRESSION: ${expr} ===\n`);
    console.log(visualizeNodes(nodes, rootId));

    expect(Object.keys(nodes).length).toBeGreaterThan(0);
    expect(rootId).toBeGreaterThan(0);
  });
});
