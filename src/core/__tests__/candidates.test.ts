import { readFileSync } from 'node:fs';
import { join } from 'node:path';

import catalogJson from '../../../catalog/catalog.json';
import search from '../__fixtures__/upstream/usda-search-749826579481.json';
import { RULES } from '../__fixtures__/rules';
import {
  callsItselfPreworkout,
  candidateFromDsld,
  candidateFromFdc,
  candidateName,
  candidateRow,
  dedupeCandidates,
  dsldLabelDate,
  findNoPriceSwaps,
  freshSince,
  labelKey,
  NO_PRICE_MAX,
  scoredWith,
  searchLink,
  type Candidate,
  type FdcBulkFood,
  type FoodCandidate,
} from '../candidates';
import { parseCatalog, type Catalog } from '../catalog';
import type { DsldLabel } from '../dsld';
import type { Product } from '../product';
import { findFoodSwaps, findPreworkoutSwaps } from '../swaps';
import { parseDsldSupplement } from '../supplement';
import type { FdcSearchResponse } from '../usda';

const TODAY = new Date(2026, 11, 7);
const parsed = parseCatalog(catalogJson);
if (!parsed.ok) throw new Error('catalog/catalog.json is invalid');
const CATALOG: Catalog = parsed.catalog;

/** The recorded Pure Protein powder record, given the label lines a complete one has. */
function pureProtein(over: Partial<FdcBulkFood> = {}): FdcBulkFood {
  const food = (search as FdcSearchResponse).foods![0];
  return {
    ...food,
    publishedDate: '2024-03-01',
    foodNutrients: [...(food.foodNutrients ?? []), { nutrientId: 1235, value: 2.56 }],
    ...over,
  };
}

const dsld = (id: number) =>
  JSON.parse(readFileSync(join(__dirname, '../__fixtures__/supplements', `dsld-${id}.json`), 'utf8')) as DsldLabel;

describe('candidateFromFdc', () => {
  it('keeps a current, complete powder filed as a protein drink, with its protein form', () => {
    const out = candidateFromFdc(pureProtein(), TODAY);
    expect(out).toMatchObject({
      ok: true,
      candidate: {
        code: '0749826579481',
        brand: 'Pure Protein',
        name: 'Pure Protein Protein Powder',
        serving: '1 scoop (39 g)',
        category: 'powder',
        proteinForm: 'dairy',
        source: { kind: 'usda', fdcId: 2127166 },
        labelDate: '2024-03-01',
        label: { proteinG: 25, kcal: 160, addedSugarG: 1, satFatG: 1.5, sodiumMg: 100 },
      },
    });
  });

  it('keeps the per-100 g values and kind, which an everyday food is scored on', () => {
    const out = candidateFromFdc(pureProtein(), TODAY);
    expect(out.ok && out.candidate.category !== 'preworkout' && out.candidate.label).toMatchObject({
      servingG: 39,
      per100g: { kcal: 410, sugarsG: 5.13, satFatG: 3.85, sodiumMg: 256, proteinG: 64.1 },
      kind: 'food',
    });
  });

  it('drops a label USDA published more than 4 years ago, or marked discontinued', () => {
    expect(freshSince(TODAY)).toBe('2022-12-07');
    expect(candidateFromFdc(pureProtein({ publishedDate: '2022-12-06' }), TODAY)).toEqual({ ok: false, skip: 'stale' });
    expect(candidateFromFdc(pureProtein({ publishedDate: '2022-12-07' }), TODAY).ok).toBe(true);
    expect(candidateFromFdc(pureProtein({ discontinuedDate: '2025-01-01' }), TODAY)).toEqual({ ok: false, skip: 'discontinued' });
  });

  it('drops a label missing added sugars: a missing line could only flatter its Clean score', () => {
    const food = (search as FdcSearchResponse).foods![0];
    expect(candidateFromFdc({ ...food, publishedDate: '2024-03-01' }, TODAY)).toEqual({ ok: false, skip: 'incomplete-label' });
  });

  it('drops a food filed under another category, or whose name does not say what it is', () => {
    expect(candidateFromFdc(pureProtein({ foodCategory: 'Chips, Pretzels & Snacks' }), TODAY)).toEqual({ ok: false, skip: 'category-mismatch' });
    // Filed as a bar but named "protein chips": the category word is missing.
    expect(
      candidateFromFdc(pureProtein({ foodCategory: 'Snack, Energy & Granola Bars', description: 'PROTEIN CHIPS', householdServingFullText: '1 BAG' }), TODAY),
    ).toEqual({ ok: false, skip: 'category-mismatch' });
    expect(
      candidateFromFdc(pureProtein({ foodCategory: 'Snack, Energy & Granola Bars', description: 'PROTEIN CHIPS BAR', householdServingFullText: '1 BAG' }), TODAY).ok,
    ).toBe(true);
  });

  it('drops a label with no protein source to tell its form', () => {
    expect(candidateFromFdc(pureProtein({ ingredients: 'MALTODEXTRIN, NATURAL FLAVORS, SUCRALOSE' }), TODAY)).toEqual({
      ok: false,
      skip: 'no-protein-source',
    });
  });
});

describe('candidateFromDsld', () => {
  it('keeps an on-market pre-workout label entered in the last 4 years', () => {
    const label = dsld(335107);
    const out = candidateFromDsld(label, CATALOG.rules, TODAY);
    expect(out.ok).toBe(true);
    if (!out.ok) return;
    expect(out.candidate).toMatchObject({ code: '0842595133387', brand: 'Cellucor', category: 'preworkout', proteinForm: null, source: { kind: 'dsld', id: 335107 } });
    expect(out.candidate.labelDate).toBe(dsldLabelDate(label));
  });

  it('drops a label marked off the market, or older than 4 years', () => {
    expect(candidateFromDsld({ ...dsld(335107), offMarket: 1 }, CATALOG.rules, TODAY)).toEqual({ ok: false, skip: 'off-market' });
    expect(candidateFromDsld({ ...dsld(335107), entryDate: '2019-01-01', events: [] }, CATALOG.rules, TODAY)).toEqual({ ok: false, skip: 'stale' });
  });

  it('drops a DSLD protein powder whose panel leaves out added sugars and saturated fat', () => {
    // The fixture is trimmed; the bulk download gives every label its physical form.
    const momentous = { ...dsld(323024), physicalState: { langualCodeDescription: 'Powder' } };
    expect(candidateFromDsld(momentous, CATALOG.rules, TODAY)).toEqual({ ok: false, skip: 'incomplete-label' });
  });

  it('offers only a label that calls itself a pre-workout, not every label with pre-workout ingredients', () => {
    const c4 = dsld(335107);
    expect(callsItselfPreworkout({ fullName: 'C4 Original Pre-Workout Watermelon' })).toBe(true);
    expect(callsItselfPreworkout({ fullName: 'L-Arginine' })).toBe(false);
    expect(callsItselfPreworkout({ fullName: 'Hydration', statements: [{ notes: 'Take 20 minutes before your workout.' }] })).toBe(true);
    expect(candidateFromDsld({ ...c4, fullName: 'Essential Aminos Fruit Punch', statements: [] }, CATALOG.rules, TODAY)).toEqual({
      ok: false,
      skip: 'not-a-swap-kind',
    });
  });

  it('names a label printed without a barcode by its DSLD id', () => {
    const out = candidateFromDsld({ ...dsld(335107), upcSku: null }, CATALOG.rules, TODAY);
    expect(out.ok && out.candidate.code).toBe('dsld-335107');
  });
});

describe('names and links', () => {
  it('title-cases a name stored in capitals, drops a flavor it repeats and puts the brand first', () => {
    expect(candidateName('VANILLA FLAVORED 100% WHEY PROTEIN ISOLATE PROTEIN POWDER, VANILLA', 'Dymatize')).toBe(
      'Dymatize Vanilla Flavored 100% Whey Protein Isolate Protein Powder',
    );
    expect(candidateName('LOADED PROTEIN DRINK MIX, CINNAMON TOAST', 'Ryse')).toBe('Ryse Loaded Protein Drink Mix, Cinnamon Toast');
    expect(candidateName('Barebells Protein Bar', 'Barebells')).toBe('Barebells Protein Bar');
  });

  it('searches the web for the brand and name, with no affiliate code and never Amazon', () => {
    const link = searchLink({ brand: 'BiPro', name: 'BiPro Boldly Bare Whey + Milk Protein Isolate' });
    expect(link).toBe('https://www.google.com/search?q=BiPro%20Boldly%20Bare%20Whey%20%2B%20Milk%20Protein%20Isolate');
    expect(link).not.toMatch(/amazon|tag=|ref=|aff/i);
  });
});

describe('dedupeCandidates', () => {
  it('keeps one of identical labels sold under several brands: the newest, then the lowest code', () => {
    const a = (candidateFromFdc(pureProtein(), TODAY) as { candidate: Candidate }).candidate;
    const b = { ...a, code: '0000000000017', brand: 'Store Brand', name: 'Store Brand Protein Powder', labelDate: '2025-01-01' };
    const c = { ...a, code: '0000000000024', labelDate: '2025-01-01' };
    expect(labelKey(a)).toBe(labelKey(b));
    expect(dedupeCandidates([a, b, c]).map((x) => x.code)).toEqual(['0000000000017']);
    const other = { ...a, code: '0000000000031', name: 'Pure Protein Protein Powder Less Salt', label: { ...(a as FoodCandidate).label, sodiumMg: 50 } };
    expect(dedupeCandidates([a, other])).toHaveLength(2);
    // The same name with a different label (a reformulation filed under a new barcode): one row.
    expect(dedupeCandidates([a, { ...other, name: a.name, labelDate: '2025-06-01' }]).map((x) => x.code)).toEqual(['0000000000031']);
  });
});

describe('candidateRow', () => {
  it('stores the standard scores, the protein form read again, and the rules they were worked out with', () => {
    const a = (candidateFromFdc(pureProtein(), TODAY) as { candidate: FoodCandidate }).candidate;
    const row = candidateRow({ ...a, proteinForm: 'plant' }, RULES);
    expect(row).toMatchObject({ code: a.code, category: 'powder', protein_form: 'dairy', label_date: '2024-03-01', safety_passed: null, banned_stimulant: 0 });
    expect(row.scored_with).toBe(scoredWith(RULES));
    expect(row.clean).toEqual(expect.any(Number));
    expect(JSON.parse(row.doc).proteinForm).toBe('dairy');
  });

  it('scores an everyday candidate per 100 g, and leaves one built before rules 1.3 without a Clean score', () => {
    const a = (candidateFromFdc(pureProtein(), TODAY) as { candidate: FoodCandidate }).candidate;
    // 2 g protein in 200 kcal: an everyday food.
    const snack: FoodCandidate = { ...a, label: { ...a.label, proteinG: 2, kcal: 200, per100g: { ...a.label.per100g!, kcal: 480, proteinG: 4 } } };
    expect(candidateRow(snack, RULES).clean).toEqual(expect.any(Number));
    const { servingG, per100g, kind, ...before } = snack.label;
    expect([servingG, per100g?.kcal, kind]).toEqual([39, 480, 'food']);
    expect(candidateRow({ ...snack, label: before }, RULES).clean).toBeNull();
  });
});

describe('findNoPriceSwaps', () => {
  // A bar with a high Gains score and a lot to drop: the catalog has nothing that keeps its Gains.
  const yours: Product = {
    code: '0000000000048',
    name: 'Test Whey Bar',
    brand: 'Test',
    category: 'bar',
    servingLabel: '1 bar (60 g)',
    proteinG: 21,
    kcal: 200,
    addedSugarG: 12,
    satFatG: 6,
    sodiumMg: 300,
    sugarAlcoholG: 0,
    ingredients: 'Whey protein isolate, sugar, palm oil, sucralose, red 40',
    source: 'usda',
  };
  const bar = (code: string, over: Partial<FoodCandidate['label']>, labelDate = '2024-01-01'): Candidate => ({
    code,
    brand: 'Brand',
    name: `Brand Bar ${code}`,
    serving: '1 bar (60 g)',
    category: 'bar',
    proteinForm: 'dairy',
    source: { kind: 'usda', fdcId: Number(code) },
    labelDate,
    label: { proteinG: 21, kcal: 200, addedSugarG: 1, satFatG: 1, sodiumMg: 100, sugarAlcoholG: 0, ingredients: 'Whey protein isolate, almonds', ...over },
  });

  it('keeps cleaner candidates that keep your Gains, best Clean first, and skips priced and worse ones', () => {
    const swaps = findFoodSwaps(yours, CATALOG, RULES, TODAY)!;
    const candidates = [
      bar('1', {}),
      bar('2', { addedSugarG: 6 }),
      bar('3', { proteinG: 10 }), // Gains drops
      bar('4', { ingredients: 'Pea protein, almonds' }), // another protein form: the API would not send it, and it is skipped
      bar('5', {}),
    ];
    const picks = findNoPriceSwaps(swaps, candidates, RULES, CATALOG.rules.minClean, new Set(['5']));
    expect(picks.map((p) => p.candidate.code)).toEqual(['1', '2']);
    expect(picks[0].clean.yourScore).toBeGreaterThan(picks[1].clean.yourScore);
  });

  it('applies your avoid list before comparing: avoiding carrageenan costs the candidate that has it 5 points', () => {
    const swaps = findFoodSwaps(yours, CATALOG, RULES, TODAY)!;
    const carrageenan = { picked: ['C11'], switchedOff: [] };
    const withAvoid = findFoodSwaps(yours, CATALOG, RULES, TODAY, carrageenan)!;
    const withIt = bar('1', { ingredients: 'Whey protein isolate, almonds, carrageenan' });
    const plain = findNoPriceSwaps(swaps, [withIt], RULES, 50, new Set());
    const avoided = findNoPriceSwaps(withAvoid, [withIt], RULES, 50, new Set(), carrageenan);
    expect(plain).toHaveLength(1);
    expect(avoided).toHaveLength(1);
    expect(avoided[0].clean.yourScore).toBe(plain[0].clean.yourScore - 5);
  });

  it('shows at most 50', () => {
    const swaps = findFoodSwaps(yours, CATALOG, RULES, TODAY)!;
    const many = Array.from({ length: 70 }, (_, i) => bar(String(100 + i), {}));
    expect(findNoPriceSwaps(swaps, many, RULES, 50, new Set())).toHaveLength(NO_PRICE_MAX);
  });

  it('offers a pre-workout only with Clean not lower, more checks passed and no banned stimulant', () => {
    const jack3d = parseDsldSupplement('0000000000055', dsld(3416));
    const swaps = findPreworkoutSwaps(jack3d, CATALOG, RULES, TODAY);
    if (!swaps) throw new Error('Jack3d reads as a pre-workout');
    // These labels were entered before the 4-year window; dated now so they count as current.
    const current = (id: number, fullName?: string) => ({ ...dsld(id), entryDate: '2025-01-01', events: [], ...(fullName ? { fullName } : {}) });
    const pick = (label: DsldLabel) => {
      const out = candidateFromDsld(label, CATALOG.rules, TODAY);
      if (!out.ok) throw new Error(`dsld-${label.id}: ${out.skip}`);
      return out.candidate;
    };
    const good = pick(current(248750, 'Pulse Stim-Free Pre-Workout Fruit Punch'));
    const banned = pick(current(210046)); // DMHA, which FDA has acted on
    const picks = findNoPriceSwaps(swaps, [good, banned], RULES, 50, new Set());
    expect(picks.map((p) => p.candidate.code)).toEqual([good.code]);
    expect(picks[0].safety!.passed).toBeGreaterThan(swaps.yours.safety!.passed);
  });
});
