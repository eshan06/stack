/**
 * The golden file: 30 real bars and powders from USDA FoodData Central, each scored by hand.
 * Expected values come from an independent worksheet (protein sources read off each label by
 * a person, arithmetic redone from the method text), not from this code. The companion table
 * with every step written out is in docs/gains-score.md.
 */
import golden from '../__fixtures__/golden.json';
import { computeGains, isUnscorable, type ProductCategory } from '../gains';

type GoldenProduct = {
  name: string;
  barcode: string;
  source: string;
  category: ProductCategory;
  servingSize: string;
  proteinG: number;
  kcal: number;
  ingredients: string;
  expected: { mainSource: string | null; quality: number; raw: number; capped: boolean; score: number };
};

const products = golden as GoldenProduct[];

it('holds 30 real products: bars and powders', () => {
  expect(products).toHaveLength(30);
  expect(new Set(products.map((p) => p.barcode)).size).toBe(30);
  expect(products.filter((p) => p.category === 'bar').length).toBeGreaterThanOrEqual(10);
  expect(products.filter((p) => p.category === 'powder').length).toBeGreaterThanOrEqual(10);
});

describe.each(products.map((p) => [`${p.name} (${p.barcode})`, p] as const))('%s', (_label, product) => {
  const result = computeGains({
    proteinG: product.proteinG,
    kcal: product.kcal,
    ingredients: product.ingredients,
    category: product.category,
  });
  if (isUnscorable(result)) throw new Error(`unscorable: ${result.unscorable}`);

  it('finds the hand-read main protein source and quality factor', () => {
    expect(result.sources[0]?.source.id ?? null).toBe(product.expected.mainSource);
    expect(result.quality).toBeCloseTo(product.expected.quality, 3);
  });

  it('matches the hand-worked raw score and cap', () => {
    expect(Math.round(result.raw * 10) / 10).toBe(product.expected.raw);
    expect(result.capReasons.length > 0).toBe(product.expected.capped);
  });

  it(`scores ${product.expected.score}`, () => {
    expect(result.score).toBe(product.expected.score);
  });
});
