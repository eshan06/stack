import { readFileSync } from 'node:fs';
import { join } from 'node:path';

import catalogJson from '../../../catalog/catalog.json';
import golden from '../__fixtures__/golden.json';
import supplementPins from '../__fixtures__/supplement-golden.json';
import { RULES } from '../__fixtures__/rules';
import { normalizeBarcode } from '../barcode';
import { catalogProduct, parseCatalog, storeDomain, type Catalog, type FoodEntry, type FoodLabel } from '../catalog';
import { computeClean, type CleanResult } from '../clean';
import type { DsldLabel } from '../dsld';
import { bandFor, computeGains, type GainsResult } from '../gains';
import type { Product } from '../product';
import type { ProteinSourceId } from '../proteinSources';
import { dropRows, findFoodSwaps, findPreworkoutSwaps, proteinFormOf, swapCategoryFor } from '../swaps';
import { parseDsldSupplement } from '../supplement';

const TODAY = new Date(2026, 11, 7);

function shipped(): Catalog {
  const parsed = parseCatalog(catalogJson);
  if (!parsed.ok) throw new Error('catalog/catalog.json is invalid');
  return parsed.catalog;
}
const CATALOG = shipped();

const of = (...ids: ProteinSourceId[]) => proteinFormOf({ sources: ids.map((id) => ({ id })) });

describe('proteinFormOf', () => {
  it('is dairy when any source is a milk protein, even after a plant one (soy, then whey)', () => {
    expect(of('soy', 'whey')).toBe('dairy');
    expect(of('whey', 'egg')).toBe('dairy');
    expect(of('pea', 'casein')).toBe('dairy');
  });

  it('is plant only when every source is plant (pea and rice)', () => {
    expect(of('pea', 'rice')).toBe('plant');
    expect(of('soy')).toBe('plant');
  });

  it('is other for egg, beef or collagen with no milk protein, plant or not', () => {
    expect(of('egg', 'collagen')).toBe('other');
    expect(of('beef')).toBe('other');
    expect(of('soy', 'egg')).toBe('other');
  });

  it('is unknown when the label names no protein source', () => {
    expect(of()).toBeNull();
  });
});

describe('swapCategoryFor', () => {
  it('compares bars with bars, powders with powders, and a drink with shakes', () => {
    expect(swapCategoryFor({ category: 'bar', name: 'Bar', servingLabel: '1 bar' })).toBe('bar');
    expect(swapCategoryFor({ category: 'powder', name: 'Whey', servingLabel: '1 scoop' })).toBe('powder');
    expect(swapCategoryFor({ category: 'other', name: 'Protein Shake', servingLabel: '1 bottle' })).toBe('shake');
    expect(swapCategoryFor({ category: 'other', name: 'Chocolate Milk', servingLabel: '11 fl oz' })).toBe('shake');
    expect(swapCategoryFor({ category: 'other', name: 'Protein Chips', servingLabel: '1 bag (32 g)' })).toBeNull();
  });
});

// ------------------------------------------------------------------ ranking

/** A clean whey bar label; each test changes what it is about. */
const LABEL: FoodLabel = {
  proteinG: 20,
  kcal: 200,
  addedSugarG: 1,
  satFatG: 1,
  sodiumMg: 100,
  sugarAlcoholG: 0,
  ingredients: 'Whey protein isolate, almonds, cocoa',
};

function bar(code: string, over: Partial<FoodLabel> = {}, price: Partial<FoodEntry['price']> = {}, store = 'store.example'): FoodEntry {
  return {
    code,
    brand: 'Brand',
    name: `Bar ${code}`,
    category: 'bar',
    proteinForm: 'dairy',
    serving: '1 bar (60 g)',
    source: { kind: 'usda', fdcId: Number(code) },
    label: { ...LABEL, ...over },
    price: { amount: 20, currency: 'USD', servings: 10, unit: 'bar', pack: 'Box of 10', checked: '2026-12-07', inStock: true, ...price },
    store: { name: store, url: `https://${store}/${code}` },
    affiliate: { enabled: false, program: null },
  };
}

const catalogOf = (...products: FoodEntry[]): Catalog => ({ ...CATALOG, products });

/** Your bar: whey, a lot to drop (added sugar, saturated fat, a dye and a sweetener). */
const YOURS: Product = {
  code: '000000000017',
  name: 'Your Bar',
  brand: 'Test',
  category: 'bar',
  servingLabel: '1 bar (60 g)',
  proteinG: 20,
  kcal: 220,
  addedSugarG: 14,
  satFatG: 7,
  sodiumMg: 250,
  sugarAlcoholG: 0,
  ingredients: 'Whey protein isolate, sugar, palm kernel oil, sucralose, red 40',
  source: 'usda',
};

describe('findFoodSwaps', () => {
  it('ranks cleaner picks with the same protein by price per gram of protein, cheapest first', () => {
    const swaps = findFoodSwaps(
      YOURS,
      catalogOf(
        bar('1', {}, { amount: 30 }), // $0.15/g
        bar('2', { proteinG: 25, kcal: 230 }, { amount: 30 }), // $0.12/g: more protein, same price
        bar('3', {}, { amount: 20 }), // $0.10/g
      ),
      RULES,
      TODAY,
    )!;
    expect(swaps.picks.map((p) => p.entry.code)).toEqual(['3', '2', '1']);
    expect(swaps.picks.map((p) => p.perGram)).toEqual([0.1, 0.12, 0.15]);
    for (const p of swaps.picks) expect(p.clean.yourScore).toBeGreaterThan(swaps.yours.clean!.yourScore);
  });

  it('never offers another protein form: a plant bar is not a swap for a whey bar', () => {
    const plant = { ...bar('4', { ingredients: 'Pea protein, almonds' }), proteinForm: 'plant' as const };
    const swaps = findFoodSwaps(YOURS, catalogOf(plant, bar('5')), RULES, TODAY)!;
    expect(swaps.form).toBe('dairy');
    expect(swaps.picks.map((p) => p.entry.code)).toEqual(['5']);
    expect(swaps.checked).toBe(1);
  });

  it('never offers another category: a powder is not a swap for a bar', () => {
    const powder = { ...bar('6'), category: 'powder' as const, serving: '1 scoop (30 g)' };
    expect(findFoodSwaps(YOURS, catalogOf(powder), RULES, TODAY)!.picks).toEqual([]);
  });

  it('never suggests a worse product: lower Gains, Clean not higher, or Clean under 50 are all left out', () => {
    const lessProtein = bar('7', { proteinG: 12, kcal: 200 }); // cleaner, but Gains drops
    const sameJunk = bar('8', { addedSugarG: 14, satFatG: 7, sodiumMg: 250, ingredients: YOURS.ingredients! }); // Clean not higher
    const swaps = findFoodSwaps(YOURS, catalogOf(lessProtein, sameJunk), RULES, TODAY)!;
    expect(swaps.picks).toEqual([]);
    expect(swaps.checked).toBe(2);
    expect(swaps.passClean).toBe(1);
    expect(swaps.passSecond).toBe(1);

    // A product a little cleaner than a very bad one, but still bad itself, is not the fix either.
    const awful: Product = { ...YOURS, addedSugarG: 30, satFatG: 12, ingredients: `${YOURS.ingredients}, yellow 5, blue 1, aspartame` };
    const stillBad = bar('9', { addedSugarG: 14, satFatG: 7, ingredients: YOURS.ingredients! });
    const vsAwful = findFoodSwaps(awful, catalogOf(stillBad), RULES, TODAY)!;
    const theirs = (computeClean({ ...YOURS, ...stillBad.label }, RULES.clean) as CleanResult).yourScore;
    expect(theirs).toBeLessThan(CATALOG.rules.minClean);
    expect(theirs).toBeGreaterThan(vsAwful.yours.clean!.yourScore);
    expect(vsAwful.picks).toEqual([]);
  });

  it('leaves out a product out of stock, or with a price checked more than 60 days ago', () => {
    const swaps = findFoodSwaps(
      YOURS,
      catalogOf(bar('10', {}, { inStock: false }), bar('11', {}, { checked: '2026-10-07' }), bar('12', {}, { checked: '2026-10-08' })),
      RULES,
      TODAY,
    )!;
    expect(swaps.picks.map((p) => [p.entry.code, p.age])).toEqual([['12', 'old']]);
  });

  it('breaks a price tie by Clean, then Gains', () => {
    const swaps = findFoodSwaps(YOURS, catalogOf(bar('13', { addedSugarG: 5 }), bar('14')), RULES, TODAY)!;
    expect(swaps.picks.map((p) => p.entry.code)).toEqual(['14', '13']);
  });

  it('applies your avoid list to every pick: avoiding carrageenan costs the bar that has it 5 points', () => {
    const carrageenan = { picked: ['C11'], switchedOff: [] };
    const withIt = bar('15', { ingredients: `${LABEL.ingredients}, carrageenan` });
    const plain = findFoodSwaps(YOURS, catalogOf(withIt), RULES, TODAY)!;
    const avoided = findFoodSwaps(YOURS, catalogOf(withIt), RULES, TODAY, carrageenan)!;
    expect(avoided.picks[0].clean.yourScore).toBe(plain.picks[0].clean.yourScore - 5);
  });

  it('shows your own price per gram when your product is in the catalog, and never offers it back', () => {
    const own = bar(YOURS.code, { ...YOURS, ingredients: YOURS.ingredients! }, { amount: 25 });
    const swaps = findFoodSwaps(YOURS, catalogOf(own, bar('16')), RULES, TODAY)!;
    expect(swaps.yours.perGram).toBeCloseTo(0.125);
    expect(swaps.picks.map((p) => p.entry.code)).toEqual(['16']);
  });

  it('finds a scanned catalog product by the code its barcode scans as', () => {
    const entry = CATALOG.products.find((e) => e.category === 'bar')! as FoodEntry;
    const scanned = { ...catalogProduct(entry), code: normalizeBarcode(entry.code.slice(1))!.code };
    const swaps = findFoodSwaps(scanned, CATALOG, RULES, TODAY)!;
    expect(swaps.yours.perGram).not.toBeNull();
    expect(swaps.picks.map((p) => p.entry.code)).not.toContain(entry.code);
  });

  it('has no swaps for a food that is not a bar, powder or shake', () => {
    expect(findFoodSwaps({ ...YOURS, category: 'other', name: 'Jerky', servingLabel: '1 oz' }, CATALOG, RULES, TODAY)).toBeNull();
  });
});

describe('dropRows', () => {
  it('lists what the pick drops, and the rows add up to the difference in Clean score', () => {
    const swaps = findFoodSwaps(YOURS, catalogOf(bar('17')), RULES, TODAY)!;
    const yours = swaps.yours.clean as CleanResult;
    const pick = swaps.picks[0].clean;
    const rows = dropRows(yours, pick);
    expect(rows.length).toBeGreaterThan(0);
    expect(rows.reduce((s, r) => s + r.points, 0)).toBe(pick.yourScore - yours.yourScore);
    for (let i = 1; i < rows.length; i++) expect(Math.abs(rows[i - 1].points)).toBeGreaterThanOrEqual(Math.abs(rows[i].points));
  });
  it('folds sugar, fat and salt into one row when one side is an everyday food, and still adds up', () => {
    // A candy-like bar: 4 g protein in 200 kcal, so it is scored per 100 g.
    const candy: Product = {
      ...YOURS,
      proteinG: 4,
      kcal: 200,
      ingredients: 'Sugar, corn syrup, palm oil, whey protein isolate, Red 40',
      servingG: 45,
      per100g: { kcal: 444, sugarsG: 50, satFatG: 9, fatG: 18, carbsG: 66, sodiumMg: 200, fiberG: 1, proteinG: 9 },
      kind: 'food',
    };
    const yours = computeClean(candy, RULES.clean) as CleanResult;
    const pick = computeClean(catalogProduct(bar('17')), RULES.clean) as CleanResult;
    expect([yours.track, pick.track]).toEqual(['everyday', 'protein']);
    const rows = dropRows(yours, pick);
    expect(rows[0]).toEqual({ ruleId: 'nutrition', title: 'Calories, sugar, fat and salt', points: 100 - yours.everyday!.base });
    expect(rows.map((r) => r.ruleId)).toEqual(['nutrition', 'C4']);
    expect(rows.reduce((sum, r) => sum + r.points, 0)).toBe(pick.yourScore - yours.yourScore);
  });
});

// ------------------------------------------------------------------ pre-workouts

const dsld = (id: number) =>
  JSON.parse(readFileSync(join(__dirname, '../__fixtures__/supplements', `dsld-${id}.json`), 'utf8')) as DsldLabel;

describe('findPreworkoutSwaps', () => {
  it('offers only pre-workouts with Clean not lower, more checks passed and no banned stimulant, cheapest a serving first', () => {
    const jack3d = parseDsldSupplement('000000000055', dsld(3416));
    const swaps = findPreworkoutSwaps(jack3d, CATALOG, RULES, TODAY)!;
    expect(swaps.kind).toBe('preworkout');
    expect(swaps.picks.length).toBeGreaterThan(0);
    for (const p of swaps.picks) {
      expect(p.clean.yourScore).toBeGreaterThanOrEqual(Math.max(CATALOG.rules.minClean, swaps.yours.clean?.yourScore ?? 0));
      expect(p.safety!.passed).toBeGreaterThan(swaps.yours.safety!.passed);
      expect(p.safety!.checks.find((c) => c.id === 'stimulants')!.status).not.toBe('fail');
    }
    const perServing = swaps.picks.map((p) => p.perServing);
    expect(perServing).toEqual([...perServing].sort((a, b) => a - b));
  });

  it('is not offered for a supplement that is not a pre-workout', () => {
    // Momentous Essential whey protein isolate, from the supplement golden set.
    const label = parseDsldSupplement(null, dsld(323024));
    expect(findPreworkoutSwaps(label, CATALOG, RULES, TODAY)).toBeNull();
  });
});

// ------------------------------------------------------------------ golden sets

/**
 * The milestone 4 done test. "Low-scoring" is the bad band every score shares: Clean under 50
 * ("Better as a treat."). Every such golden product must get at least one better priced swap,
 * and the catalog keeps at least two picks from two different stores for each, so one sold-out
 * product or one missed price check cannot break it.
 */
describe('golden swaps', () => {
  type Golden = Product & { barcode: string; servingSize: string };
  const foods = (golden as unknown as Golden[]).map((g) => ({ ...g, code: g.barcode, servingLabel: g.servingSize, source: 'usda' as const }));
  const bad = foods.filter((p) => bandFor((computeClean(p, RULES.clean) as CleanResult).yourScore) === 'bad');
  // Swaps keep the protein form, so a food that lists no protein source has none to compare.
  const formless = (p: Product) => proteinFormOf(computeGains(p, RULES.gains) as GainsResult) === null;
  const low = bad.filter((p) => !formless(p));

  it('has low-scoring foods to test', () => {
    expect(low.length).toBeGreaterThanOrEqual(10);
  });

  it('has no Swaps screen for a low-scoring food that lists no protein source (Larabar)', () => {
    expect(bad.filter(formless).map((p) => p.barcode)).toEqual(['021908122854']);
    expect(findFoodSwaps(bad.find(formless)!, CATALOG, RULES, TODAY)).toBeNull();
  });

  it.each(low.map((p) => [p.name, p] as const))('%s gets a better swap, from two stores', (_name, product) => {
    const swaps = findFoodSwaps(product, CATALOG, RULES, TODAY)!;
    expect(swaps).not.toBeNull();
    expect(swaps.picks.length).toBeGreaterThanOrEqual(2);
    expect(new Set(swaps.picks.map((p) => storeDomain(p.entry.store.url))).size).toBeGreaterThanOrEqual(2);
  });

  // No golden pre-workout is in the bad Clean band; the worst ones are those with a stimulant
  // FDA has acted on, and each that reads as a pre-workout must get a safer swap. (Tiger Claw
  // and Alpha Mood name too few pre-workout ingredients to be one, so they have no Swaps screen.)
  const pins = supplementPins as { dsld: number; name: string; checks: Record<string, { status: string }> }[];
  const banned = pins
    .filter((pin) => pin.checks.stimulants?.status === 'fail')
    .map((pin) => ({ pin, swaps: findPreworkoutSwaps(parseDsldSupplement(null, dsld(pin.dsld)), CATALOG, RULES, TODAY) }))
    .filter((x) => x.swaps !== null);

  it('has golden pre-workouts with a banned stimulant to test', () => {
    expect(banned.map((x) => x.pin.dsld).sort((a, b) => a - b)).toEqual([3416, 204923, 210046]);
  });

  it.each(banned.map((x) => [x.pin.name, x.swaps!] as const))('%s, with a banned stimulant, gets a safer swap', (_name, swaps) => {
    expect(swaps.picks.length).toBeGreaterThan(0);
  });
});
