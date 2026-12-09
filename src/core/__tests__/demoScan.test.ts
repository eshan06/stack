import { RULES } from '../__fixtures__/rules';
import { catchLine, demoScan, DEMO_PRODUCT, DEMO_VERDICT } from '../demoScan';

describe("onboarding's demo scan", () => {
  it('scores golden-set product 31 as a real scan would', () => {
    const demo = demoScan(RULES);
    expect(demo).not.toBeNull();
    // docs/golden-set.md, product 31: Clean 37, Gains 71.
    expect(demo?.clean.score).toBe(37);
    expect(demo?.gains.score).toBe(71);
    expect(DEMO_PRODUCT.code).toBe('0748927055726');
  });

  it('shows the three biggest deductions, biggest first', () => {
    const demo = demoScan(RULES);
    const points = demo?.catch.map((f) => f.standardPoints) ?? [];
    expect(points).toHaveLength(3);
    expect([...points].sort((a, b) => b - a)).toEqual(points);
    expect(demo?.catch.map((f) => f.rule.id)).toEqual(['C5', 'C2', 'C1']);
  });
});

describe("the demo's lines", () => {
  it('reads as board 2 does', () => {
    const demo = demoScan(RULES)!;
    expect(demo.catch.map(catchLine)).toEqual(['Artificial dye', 'High per serving', 'Medium per serving']);
    expect(DEMO_VERDICT[demo.clean.band]).toBe('Not your daily bar.');
  });
});
