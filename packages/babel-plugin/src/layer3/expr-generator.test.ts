import { describe, it, expect } from 'vitest';
import { ExprNodeGenerator, ExprNode } from './expr-generator.js';


describe('ExprNodeGenerator', () => {
  const generator = new ExprNodeGenerator();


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


      // Simple validation that something was generated
      expect(Object.keys(nodes).length).toBeGreaterThan(0);
      expect(rootId).toBeGreaterThan(0);
    });
  });

  // Run tests for context arrow expressions
  contextTestCases.forEach(expr => {
    it(`should generate nodes for context arrow: ${expr}`, () => {
      const { nodes, rootId } = generator.generateNodes(expr, { isContextArrow: true });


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


    expect(Object.keys(nodes).length).toBeGreaterThan(0);
    expect(rootId).toBeGreaterThan(0);
  });

  it('should handle function calls with multiple arguments', () => {
    const expr = "Math.max(a, b, c + d)";
    const { nodes, rootId } = generator.generateNodes(expr);


    expect(Object.keys(nodes).length).toBeGreaterThan(0);
    expect(rootId).toBeGreaterThan(0);
  });

  it('should handle method chaining', () => {
    const expr = "items.filter(x => x > 10).map(x => x * 2)";
    const { nodes, rootId } = generator.generateNodes(expr);


    expect(Object.keys(nodes).length).toBeGreaterThan(0);
    expect(rootId).toBeGreaterThan(0);
  });

  // Test a more complex expression
  it('should handle a complex expression with multiple operators', () => {
    const expr = "user.age >= 18 && (user.role === 'admin' || user.permissions.includes('edit'))";
    const { nodes, rootId } = generator.generateNodes(expr);


    expect(Object.keys(nodes).length).toBeGreaterThan(0);
    expect(rootId).toBeGreaterThan(0);
  });
});
