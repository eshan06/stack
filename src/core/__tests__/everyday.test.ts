/**
 * The everyday track of the Clean score (rules 1.3): foods under 5 g of protein per 100 kcal
 * are scored per 100 g with the Nutri-Score 2023 formula, then lose points for additives.
 * The products that started it are pinned on their USDA records, saved as fixtures, so the
 * numbers do not depend on a live lookup.
 */
import { RULES } from '../__fixtures__/rules';
import cheetosSearch from '../__fixtures__/upstream/usda-search-028400589895.json';
import spriteSearch from '../__fixtures__/upstream/usda-search-049000054552.json';
import welchsSearch from '../__fixtures__/upstream/usda-search-0034856840688.json';
import { cleanTrack, computeClean, EMPTY_AVOID_LIST, everydayLevels, type AvoidList, type CleanInput, type CleanResult } from '../clean';
import cheetosOff from '../__fixtures__/upstream/off-0028400769228.json';
import { computeGains, isUnscorable, type GainsResult } from '../gains';
import { scoreLogged } from '../logged';
import { parseOffResponse, type OffResponse } from '../openFoodFacts';
import type { Per100g, Product } from '../product';
import { parseFdcFood, pickFdcFood, type FdcSearchResponse } from '../usda';

function fromUsda(code: string, search: unknown): Product {
  const food = pickFdcFood(code, search as FdcSearchResponse);
  if (!food) throw new Error(`no food for ${code}`);
  const parsed = parseFdcFood(code, food);
  if (parsed.kind !== 'product') throw new Error(`incomplete: ${code}`);
  return parsed.product;
}

function scored(input: CleanInput, avoid?: AvoidList): CleanResult {
  const result = computeClean(input, RULES.clean, avoid);
  if (isUnscorable(result)) throw new Error(`unscorable: ${JSON.stringify(result)}`);
  return result;
}

function gains(product: Product): GainsResult {
  const result = computeGains(product, RULES.gains);
  if (isUnscorable(result)) throw new Error(`unscorable: ${JSON.stringify(result)}`);
  return result;
}

const CHEETOS = fromUsda('0028400589895', cheetosSearch);
const WELCHS = fromUsda('0034856840688', welchsSearch);
const SPRITE = fromUsda('0049000054552', spriteSearch);

const PER100: Per100g = { kcal: 400, sugarsG: 10, satFatG: 2, fatG: 10, carbsG: 60, sodiumMg: 300, fiberG: 2, proteinG: 5 };

/** A plain everyday food: 2 g protein in 200 kcal, scored on its per-100 g values. */
const SNACK: CleanInput = {
  addedSugarG: 4,
  satFatG: 1,
  sodiumMg: 150,
  sugarAlcoholG: null,
  ingredients: 'Corn, sunflower oil, salt',
  proteinG: 2,
  kcal: 200,
  servingG: 50,
  per100g: PER100,
  kind: 'food',
};

describe('the products that started it, on their USDA records', () => {
  it("scores Flamin' Hot Cheetos 11, not 82: high calories, saturated fat and salt per 100 g, and dyes", () => {
    const clean = scored(CHEETOS);
    expect(clean.track).toBe('everyday');
    expect(clean.score).toBe(11);
    expect(clean.band).toBe('bad');
    expect(clean.everyday).toMatchObject({
      kind: 'food',
      points: { energy: 7, sugars: 0, satFat: 5, salt: 11, fiber: 1, protein: 1, proteinCounts: false, total: 22 },
      base: 21,
      levels: { kcal: 'high', sugarsG: 'low', satFatG: 'high', saltG: 'high' },
    });
    // Sugar, saturated fat and sodium per serving are the formula's job now, not C1 to C3.
    expect(clean.findings.map((f) => f.rule.id)).not.toEqual(expect.arrayContaining(['C1', 'C2', 'C3']));
    const dyes = clean.findings.find((f) => f.rule.id === 'C4')!;
    expect(dyes).toMatchObject({ status: 'deducts', standardPoints: 10 });
    expect(dyes.found).toEqual(['Red 40', 'Yellow 6', 'Yellow 5']);
  });

  it("scores Welch's Mixed Fruit Fruit Snacks 22, not 90: 44 g sugar per 100 g, and dyes", () => {
    const clean = scored(WELCHS);
    expect(clean.track).toBe('everyday');
    expect(clean.score).toBe(22);
    expect(clean.everyday).toMatchObject({ points: { sugars: 12, total: 16 }, base: 32, levels: { sugarsG: 'high' } });
    // The record has no saturated fat line, but no fat at all, so none.
    expect(clean.everyday!.per100.satFatG).toBe(0);
  });

  it('gives a 0 g protein drink a score, with Gains 0, instead of the error screen', () => {
    expect(SPRITE.proteinG).toBe(0);
    const clean = scored(SPRITE);
    expect(clean.track).toBe('everyday');
    expect(clean.everyday!.kind).toBe('beverage');
    expect(clean.score).toBe(21);
    expect(gains(SPRITE)).toMatchObject({ score: 0, band: 'bad' });
  });
});

describe('which track a product is on', () => {
  const at = (proteinG: number, kcal: number) => cleanTrack({ ...SNACK, proteinG, kcal }, RULES.clean);

  it('makes 5 g of protein per 100 kcal or more a protein food, scored per serving as before', () => {
    expect(at(10, 200)).toBe('protein');
    expect(at(9.9, 200)).toBe('everyday');
    expect(at(0, 0)).toBe('everyday');
    expect(at(0, 140)).toBe('everyday');
  });

  it('scores a supplement label, which has no calories or protein, as a protein food', () => {
    const { proteinG, kcal, ...label } = SNACK;
    expect([proteinG, kcal]).toEqual([2, 200]);
    expect(cleanTrack(label, RULES.clean)).toBe('protein');
  });

  it('keeps a protein food on the per-serving rules', () => {
    const bar = scored({ ...SNACK, proteinG: 20, kcal: 200, addedSugarG: 12 });
    expect(bar.track).toBe('protein');
    expect(bar.everyday).toBeNull();
    expect(bar.findings.find((f) => f.rule.id === 'C1')).toMatchObject({ status: 'deducts', standardPoints: 25, level: 'high' });
  });

  it('counts total sugars on a protein food with no added-sugar line, and says so', () => {
    const powder = scored({ ...SNACK, proteinG: 25, kcal: 130, addedSugarG: null, servingG: 32, per100g: { ...PER100, sugarsG: 12.5 } });
    const sugar = powder.findings.find((f) => f.rule.id === 'C1')!;
    expect(sugar).toMatchObject({ amount: 4, level: 'medium', totalSugars: true, standardPoints: 10 });
  });

  it('leaves added sugars unknown on a protein food with neither line', () => {
    const powder = scored({ ...SNACK, proteinG: 25, kcal: 130, addedSugarG: null, per100g: null });
    expect(powder.findings.find((f) => f.rule.id === 'C1')!.status).toBe('unknown');
    expect(powder.gaps).toContain('addedSugarG');
  });
});

describe("the owner's Flamin' Hot Cheetos, on Open Food Facts with no sugars", () => {
  const parsed = parseOffResponse('0028400769228', cheetosOff as OffResponse);
  if (parsed.kind !== 'product') throw new Error('incomplete: 0028400769228');
  const product = parsed.product;

  it('has calories, saturated fat and sodium per 100 g, but no sugars', () => {
    expect(product.per100g).toMatchObject({ sugarsG: null, satFatG: 5.35714285714286, sodiumMg: 750 });
    expect(product.per100g!.kcal).toBeCloseTo(571.4, 1);
  });

  it('is scored on what is on file, with the sugars counted as no points and named as missing', () => {
    const clean = scored(product);
    expect(clean.track).toBe('everyday');
    expect(clean.everyday).toMatchObject({
      missing: ['sugarsG'],
      per100: { sugarsG: null, satFatG: 5.35714285714286, sodiumMg: 750 },
      points: { energy: 7, sugars: 0, satFat: 5, salt: 9 },
      levels: { kcal: 'high', sugarsG: null, satFatG: 'high', saltG: 'high' },
    });
    // Dyes still take their 10 points off.
    expect(clean.findings.find((f) => f.rule.id === 'C4')).toMatchObject({ status: 'deducts', standardPoints: 10 });
    expect(clean.score).toBe(clean.everyday!.base - 10);
  });

  it('picks up that score where it was saved or scanned before, since saved products are scored again on the phone', () => {
    expect(scoreLogged('food', product, RULES, EMPTY_AVOID_LIST)).toMatchObject({ clean: 12 });
  });
});

describe('an everyday food with missing label data', () => {
  const lacking = (missing: Partial<Per100g>): CleanInput => ({ ...SNACK, per100g: { ...PER100, ...missing } });
  const without = (missing: Partial<Per100g>) => computeClean(lacking(missing), RULES.clean);

  it('is not scored without calories, or without all of sugars, saturated fat and sodium, and names what is missing', () => {
    expect(without({ kcal: null })).toEqual({ unscorable: 'missing-data', missing: ['kcal'] });
    expect(without({ kcal: null, satFatG: null })).toEqual({ unscorable: 'missing-data', missing: ['kcal', 'satFatG'] });
    expect(without({ sugarsG: null, satFatG: null, sodiumMg: null })).toEqual({
      unscorable: 'missing-data',
      missing: ['sugarsG', 'satFatG', 'sodiumMg'],
    });
    expect(computeClean({ ...SNACK, per100g: undefined }, RULES.clean)).toEqual({
      unscorable: 'missing-data',
      missing: ['kcal', 'sugarsG', 'satFatG', 'sodiumMg'],
    });
  });

  it('scores calories and any of the three without the rest, each missing one counting for no points', () => {
    const full = scored(lacking({}));
    expect(full.everyday!.missing).toEqual([]);
    const noSodium = scored(lacking({ sodiumMg: null }));
    expect(noSodium.everyday).toMatchObject({ missing: ['sodiumMg'], per100: { sodiumMg: null, saltG: null }, points: { salt: 0 }, levels: { saltG: null } });
    // Missing values can only make the score look better than the label would.
    expect(noSodium.score).toBeGreaterThan(full.score);
    const onlySugars = scored(lacking({ satFatG: null, sodiumMg: null }));
    expect(onlySugars.everyday).toMatchObject({ missing: ['satFatG', 'sodiumMg'], points: { satFat: 0, salt: 0 }, levels: { satFatG: null, saltG: null } });
    expect(onlySugars.everyday!.points.sugars).toBe(full.everyday!.points.sugars);
  });

  it('scores a fat without its saturated fat with no energy or saturated fat points, which the formula takes from it', () => {
    const oil = scored({ ...SNACK, kind: 'fat', per100g: { ...PER100, kcal: 884, fatG: 100, satFatG: null } });
    expect(oil.everyday).toMatchObject({ missing: ['satFatG'], points: { energy: 0, satFat: 0 } });
  });

  it('reads no fat as no saturated fat, and no carbohydrate as no sugars', () => {
    expect(scored(lacking({ satFatG: null, fatG: 0 })).everyday!.missing).toEqual([]);
    expect(scored(lacking({ sugarsG: null, carbsG: 0 })).everyday!.missing).toEqual([]);
    expect(scored(lacking({ satFatG: null, fatG: 3 })).everyday!.missing).toEqual(['satFatG']);
  });

  it('counts missing fiber as none, which can only lower the score', () => {
    const withFiber = scored({ ...SNACK, per100g: { ...PER100, fiberG: 8 } });
    const noFiber = scored({ ...SNACK, per100g: { ...PER100, fiberG: null } });
    expect(noFiber.everyday!.per100.fiberG).toBe(0);
    expect(noFiber.score).toBeLessThan(withFiber.score);
  });

  it('works protein per 100 g out from the serving when the record lacks it', () => {
    const r = scored({ ...SNACK, proteinG: 4, kcal: 200, servingG: 50, per100g: { ...PER100, proteinG: null } });
    expect(r.everyday!.per100.proteinG).toBe(8);
  });

  it('lists only a missing ingredient list as a gap: the formula needs no per-serving lines', () => {
    const r = scored({ ...SNACK, ingredients: null, addedSugarG: null, satFatG: null, sodiumMg: null });
    expect(r.gaps).toEqual(['ingredients']);
  });
});

describe('drinks', () => {
  const DIET: CleanInput = {
    addedSugarG: 0,
    satFatG: 0,
    sodiumMg: 40,
    sugarAlcoholG: null,
    ingredients: 'Carbonated water, caramel color, aspartame, phosphoric acid, potassium benzoate, natural flavors, citric acid, caffeine',
    proteinG: 0,
    kcal: 0,
    servingG: 355,
    per100g: { kcal: 0, sugarsG: 0, satFatG: null, fatG: 0, carbsG: 0, sodiumMg: 11, fiberG: null, proteinG: 0 },
    kind: 'beverage',
  };

  it('counts a diet drink’s sweeteners twice: in the formula and as the sweetener rule', () => {
    const diet = scored(DIET);
    expect(diet.everyday!.points).toMatchObject({ sweeteners: 4, total: 4 });
    expect(diet.everyday!.base).toBe(69);
    expect(diet.findings.find((f) => f.rule.id === 'C7')).toMatchObject({ status: 'deducts', standardPoints: 5 });
    expect(diet.score).toBe(64);

    const plain = scored({ ...DIET, ingredients: 'Carbonated water, natural flavors, citric acid' });
    expect(plain.everyday!.points.sweeteners).toBe(0);
    expect(plain.score).toBe(87);
  });

  it('keeps the formula’s sweetener points when the sweetener rule is switched off', () => {
    const r = scored(DIET, { picked: [], switchedOff: ['C7'] });
    expect(r.everyday!.points.sweeteners).toBe(4);
    expect(r.score).toBe(64);
    expect(r.yourScore).toBe(69);
  });

  it('gives plain water 100', () => {
    const water = scored({ ...DIET, ingredients: 'Purified water, magnesium sulfate', kind: 'water' });
    expect(water.score).toBe(100);
  });
});

describe('everyday foods and the avoid list', () => {
  it('takes your opt-in picks off your score only', () => {
    const avoid: AvoidList = { picked: ['C10'], switchedOff: [] };
    const r = scored({ ...SNACK, ingredients: 'Corn, canola oil, salt' }, avoid);
    expect(r.yourScore).toBe(r.score - 5);
    expect(r.findings.find((f) => f.rule.id === 'C10')).toMatchObject({ status: 'deducts', standardPoints: 0, yourPoints: 5 });
  });

  it('takes additives off the formula’s score, never below the floor', () => {
    const r = scored({ ...SNACK, ingredients: 'Sugar, corn syrup, Red 3, titanium dioxide, Red 40', per100g: { ...PER100, sugarsG: 80 } });
    expect(r.everyday!.base).toBeLessThan(35);
    expect(r.score).toBe(Math.max(RULES.clean.floor, r.everyday!.base - 40));
  });
});

describe('the words on the result', () => {
  const levels = (per100: { kcal: number; sugarsG: number; satFatG: number; saltG: number }, servingG: number | null, kind: 'food' | 'beverage' = 'food') =>
    everydayLevels(per100, kind, servingG, RULES.clean.everyday);

  it('uses the UK front-of-pack cut-offs per 100 g: low at the cut-off or under, high above it', () => {
    expect(levels({ kcal: 100, sugarsG: 5, satFatG: 1.5, saltG: 0.3 }, 30)).toEqual({ kcal: 'low', sugarsG: 'low', satFatG: 'low', saltG: 'low' });
    expect(levels({ kcal: 400, sugarsG: 22.5, satFatG: 5, saltG: 1.5 }, 30)).toEqual({
      kcal: 'medium',
      sugarsG: 'medium',
      satFatG: 'medium',
      saltG: 'medium',
    });
    expect(levels({ kcal: 600, sugarsG: 22.6, satFatG: 5.1, saltG: 1.6 }, 30)).toEqual({ kcal: 'high', sugarsG: 'high', satFatG: 'high', saltG: 'high' });
  });

  it('calls a big serving high when the serving holds more than the portion cut-off', () => {
    expect(levels({ kcal: 200, sugarsG: 20, satFatG: 1, saltG: 0.5 }, 150).sugarsG).toBe('high');
    expect(levels({ kcal: 200, sugarsG: 20, satFatG: 1, saltG: 0.5 }, 100).sugarsG).toBe('medium');
  });

  it('uses the drink cut-offs per 100 mL for a drink', () => {
    expect(levels({ kcal: 42, sugarsG: 10.6, satFatG: 0, saltG: 0.03 }, 355, 'beverage')).toMatchObject({ sugarsG: 'high', saltG: 'low' });
  });
});
