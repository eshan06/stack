/**
 * The golden file: 100 real bars and powders from USDA FoodData Central, each scored by hand.
 * Expected values come from an independent worksheet (protein sources read off each label by
 * a person, arithmetic and ingredient matching redone from the method text), not from this
 * code. The everyday foods' expected values come from a separate script that applies the
 * published Nutri-Score 2023 tables, written for the rules 1.3 review. The companion table
 * with every number is in docs/golden-set.md.
 */
import golden from '../__fixtures__/golden.json';
import { RULES } from '../__fixtures__/rules';
import { computeClean, EMPTY_AVOID_LIST, type CleanResult } from '../clean';
import { computeGains, isUnscorable, type ProductCategory } from '../gains';
import { labelRound, perServingFrom100g, type FoodKind, type Per100g } from '../product';

type GoldenProduct = {
  name: string;
  barcode: string;
  source: string;
  category: ProductCategory;
  servingSize: string;
  proteinG: number;
  kcal: number;
  ingredients: string;
  /** Per 100 g, as FoodData Central stores them. */
  per100: { addedSugar: number | null; satFat: number | null; sodium: number | null; sugarAlcohol: number | null };
  addedSugarG: number | null;
  satFatG: number | null;
  sodiumMg: number | null;
  sugarAlcoholG: number | null;
  servingG: number;
  /** Per 100 g, as FoodData Central stores them, for the everyday score. */
  per100g: Per100g;
  kind: FoodKind;
  expected: {
    mainSource: string | null;
    quality: number;
    raw: number;
    capped: boolean;
    score: number;
    clean: {
      score: number;
      deductions: Record<string, number>;
      avoid: Record<string, string[]>;
      /** Everyday foods only: the formula's points (lower is better) and where they land on 0 to 100. */
      everyday?: { kind: FoodKind; points: number; base: number };
    };
  };
};

const products = golden as GoldenProduct[];
const AVOID_ALL = { picked: ['C8', 'C9', 'C10', 'C11'], switchedOff: [] };

it('holds 100 real products, bars and powders, covering every default Clean rule', () => {
  expect(products).toHaveLength(100);
  expect(new Set(products.map((p) => p.barcode)).size).toBe(100);
  expect(products.filter((p) => p.category === 'bar').length).toBeGreaterThanOrEqual(30);
  expect(products.filter((p) => p.category === 'powder').length).toBeGreaterThanOrEqual(30);
  for (const rule of ['C1', 'C2', 'C3', 'C4', 'C5', 'C6', 'C7']) {
    expect(products.filter((p) => rule in p.expected.clean.deductions).length).toBeGreaterThanOrEqual(3);
  }
  for (const rule of ['C8', 'C9', 'C10', 'C11']) {
    expect(products.filter((p) => rule in p.expected.clean.avoid).length).toBeGreaterThanOrEqual(3);
  }
});

describe.each(products.map((p) => [`${p.name} (${p.barcode})`, p] as const))('%s', (_label, product) => {
  const gains = computeGains(product, RULES.gains);
  if (isUnscorable(gains)) throw new Error(`unscorable: ${gains.unscorable}`);
  const clean = computeClean(product, RULES.clean) as CleanResult;
  const serving = Number(product.servingSize.split(' ')[0]);

  it('rounds the label numbers from FoodData Central as a US label does', () => {
    const round = (per100: number | null, rounder: (v: number) => number) => {
      const v = perServingFrom100g(per100, serving);
      return v === null ? null : rounder(v);
    };
    expect(round(product.per100.addedSugar, labelRound.grams)).toBe(product.addedSugarG);
    expect(round(product.per100.satFat, labelRound.fat)).toBe(product.satFatG);
    expect(round(product.per100.sodium, labelRound.sodium)).toBe(product.sodiumMg);
    expect(round(product.per100.sugarAlcohol, labelRound.grams)).toBe(product.sugarAlcoholG);
    // The everyday score reads the same record.
    expect([product.per100g.satFatG, product.per100g.sodiumMg]).toEqual([product.per100.satFat, product.per100.sodium]);
    expect(product.servingG).toBe(serving);
  });

  it('finds the hand-read main protein source and quality factor', () => {
    expect(gains.sources[0]?.id ?? null).toBe(product.expected.mainSource);
    expect(gains.quality).toBeCloseTo(product.expected.quality, 3);
  });

  it('matches the hand-worked raw score and cap', () => {
    expect(Math.round(gains.raw * 10) / 10).toBe(product.expected.raw);
    expect(gains.capReasons.length > 0).toBe(product.expected.capped);
  });

  it(`scores Gains ${product.expected.score}`, () => {
    expect(gains.score).toBe(product.expected.score);
  });

  it(`scores Clean ${product.expected.clean.score}, with the hand-found deductions`, () => {
    const deducted = Object.fromEntries(
      clean.findings
        .filter((f) => f.status === 'deducts' && f.standardPoints > 0)
        .map((f) => [f.rule.id, f.standardPoints]),
    );
    expect(deducted).toEqual(product.expected.clean.deductions);
    expect(clean.score).toBe(product.expected.clean.score);
  });

  const everyday = product.expected.clean.everyday;
  it(everyday ? `is an everyday food: ${everyday.points} formula points, ${everyday.base} before ingredients` : 'is a protein food', () => {
    expect(clean.track).toBe(everyday ? 'everyday' : 'protein');
    if (!everyday) return;
    expect(clean.everyday?.kind).toBe(everyday.kind);
    expect(clean.everyday?.points.total).toBe(everyday.points);
    expect(clean.everyday?.base).toBe(everyday.base);
  });

  it('finds the same avoid-list matches, and leaves them out of the standard score', () => {
    const mine = computeClean(product, RULES.clean, AVOID_ALL) as CleanResult;
    const matched = Object.fromEntries(
      mine.findings
        .filter((f) => f.rule.applies === 'opt-in' && f.status === 'deducts')
        .map((f) => [f.rule.id, f.rule.kind === 'nutrient-min' ? [`${f.amount} g`] : f.found]),
    );
    expect(matched).toEqual(product.expected.clean.avoid);
    const picks = Object.keys(product.expected.clean.avoid).length;
    expect(mine.score).toBe(product.expected.clean.score);
    expect(mine.yourScore).toBe(Math.max(0, product.expected.clean.score - 5 * picks));
    expect((computeClean(product, RULES.clean, EMPTY_AVOID_LIST) as CleanResult).yourScore).toBe(clean.score);
  });
});
