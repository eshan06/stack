/**
 * Development builds only: the world the App Store screenshots are captured in (store/README.md),
 * opened by stack://seed/store. One made-up person, 12 weeks in, with made-up brands only
 * (Summit, Summit Crunch, Peak Fury, Iron Bloom, Northfield, Oat & Whey): a real brand with a
 * low score in an ad is the disparagement risk the plan's legal research flagged. While it is
 * open, the swap catalog is this file's made-up one too, so every swap is a made-up product.
 *
 * Every score is the app's own engine on these made-up labels, worked out when the seed is
 * written. The barcodes use GS1's restricted-circulation prefix 20, which no product sold
 * anywhere carries. Prices, stores and links are made up; the links go to example.com.
 */
import { candidateProduct, type CandidatesResponse, type FoodCandidate } from '../core/candidates';
import type { Catalog, FoodEntry, PreworkoutEntry, ProteinForm } from '../core/catalog';
import { computeClean } from '../core/clean';
import { isUnscorable } from '../core/gains';
import { scoreLogged } from '../core/logged';
import type { Product, ProductCategory } from '../core/product';
import type { Rules } from '../core/rules';
import type { FactRow, SupplementLabel } from '../core/supplement';
import { addDays, localDay, weekOf, type Day } from '../core/weeks';
import type { SeedContext, SeedEvent } from './seed';

type Nutrition = [proteinG: number, kcal: number, addedSugarG: number | null, satFatG: number | null, sodiumMg: number | null, sugarAlcoholG: number | null];

function food(code: string, name: string, brand: string, category: ProductCategory, servingLabel: string, n: Nutrition, ingredients: string): Product {
  const [proteinG, kcal, addedSugarG, satFatG, sodiumMg, sugarAlcoholG] = n;
  return { code, name, brand, category, servingLabel, proteinG, kcal, addedSugarG, satFatG, sodiumMg, sugarAlcoholG, ingredients, source: 'usda' };
}

export const STORE_FOODS = {
  scw: food('2000000001012', 'Summit Whey Protein, Birthday Cake', 'Summit', 'powder', '1 scoop (36 g)', [22, 160, 11, 2, 260, null], 'WHEY PROTEIN CONCENTRATE, SUGAR, WHEY PROTEIN ISOLATE, SPRINKLES (SUGAR, CORN STARCH, PALM OIL, TITANIUM DIOXIDE (COLOR), RED 40, BLUE 1, YELLOW 5, CARNAUBA WAX), NATURAL AND ARTIFICIAL FLAVORS, SALT, XANTHAN GUM, SOY LECITHIN, SUCRALOSE, ACESULFAME POTASSIUM'),
  ibw: food('2000000001029', 'Iron Bloom Whey Isolate, Vanilla', 'Iron Bloom', 'powder', '1 scoop (31 g)', [25, 110, 0, 0, 90, null], 'WHEY PROTEIN ISOLATE, NATURAL FLAVOR, SUNFLOWER LECITHIN, STEVIA LEAF EXTRACT'),
  nfw: food('2000000001036', 'Northfield Whey Protein, Cookies & Cream', 'Northfield', 'powder', '1 scoop (33 g)', [24, 130, 2, 1, 150, null], 'WHEY PROTEIN CONCENTRATE, WHEY PROTEIN ISOLATE, COOKIE PIECES (WHEAT FLOUR, COCOA, SALT), COCOA, NATURAL FLAVOR, SALT, SUCRALOSE'),
  owp: food('2000000001043', 'Oat & Whey Plant Protein, Chocolate', 'Oat & Whey', 'powder', '1 scoop (38 g)', [20, 140, 3, 1, 290, null], 'PEA PROTEIN, BROWN RICE PROTEIN, COCOA, NATURAL FLAVOR, SEA SALT, GUAR GUM, STEVIA LEAF EXTRACT'),
  ows: food('2000000001050', 'Oat & Whey Protein Shake, Chocolate', 'Oat & Whey', 'other', '1 bottle (325 mL)', [26, 160, 0, 1, 230, null], 'FILTERED WATER, MILK PROTEIN CONCENTRATE, COCOA PROCESSED WITH ALKALI, CELLULOSE GEL, NATURAL FLAVOR, GELLAN GUM, SUCRALOSE, ACESULFAME POTASSIUM'),
  scs: food('2000000001067', 'Summit Crunch Protein Shake, Vanilla Frosting', 'Summit Crunch', 'other', '1 bottle (414 mL)', [30, 200, 4, 1.5, 370, null], 'WATER, MILK PROTEIN CONCENTRATE, SUGAR, CANOLA OIL, CELLULOSE GEL, NATURAL AND ARTIFICIAL FLAVORS, SALT, CARRAGEENAN, SUCRALOSE, ACESULFAME POTASSIUM, YELLOW 5, RED 40'),
  scb: food('2000000001074', 'Summit Crunch Protein Bar, Double Fudge', 'Summit Crunch', 'bar', '1 bar (65 g)', [20, 260, 13, 5, 220, null], 'PROTEIN BLEND (MILK PROTEIN ISOLATE, WHEY PROTEIN CONCENTRATE), SUGAR, CHOCOLATE FLAVORED COATING (SUGAR, PALM KERNEL OIL, COCOA), CORN SYRUP, GLYCERIN, COCOA, NATURAL AND ARTIFICIAL FLAVORS, SALT, SUCRALOSE'),
  scd: food('2000000001081', 'Summit Crunch Protein Bar, Cookie Dough', 'Summit Crunch', 'bar', '1 bar (60 g)', [20, 230, 12, 6, 210, null], 'MILK PROTEIN ISOLATE, SUGAR, PALM KERNEL OIL, CORN SYRUP, COCOA BUTTER, SUCRALOSE, RED 40, SALT'),
  ibb: food('2000000001098', 'Iron Bloom Protein Bar, Peanut Butter', 'Iron Bloom', 'bar', '1 bar (55 g)', [20, 210, 1, 3, 140, null], 'PEANUTS, WHEY PROTEIN ISOLATE, MILK PROTEIN ISOLATE, SOLUBLE TAPIOCA FIBER, SEA SALT, MONK FRUIT EXTRACT'),
  nfb: food('2000000001104', 'Northfield Protein Bar, Double Chocolate', 'Northfield', 'bar', '1 bar (60 g)', [21, 220, 2, 4.5, 160, null], 'MILK PROTEIN ISOLATE, ALMONDS, SOLUBLE CORN FIBER, DARK CHOCOLATE (CHOCOLATE, COCOA BUTTER), COCOA, SEA SALT, NATURAL FLAVOR'),
  owb: food('2000000001111', 'Oat & Whey Protein Bar, Salted Caramel', 'Oat & Whey', 'bar', '1 bar (55 g)', [15, 230, 8, 3.5, 200, null], 'ROLLED OATS, WHEY PROTEIN ISOLATE, CANE SUGAR, PALM OIL, CARAMEL (CANE SUGAR, CREAM, BUTTER), SEA SALT, NATURAL FLAVOR, SUCRALOSE'),
  nfy: food('2000000001128', 'Northfield Greek Yogurt, Vanilla', 'Northfield', 'other', '1 cup (150 g)', [15, 120, 7, 0, 60, null], 'CULTURED NONFAT MILK, CANE SUGAR, NATURAL FLAVOR, VANILLA BEAN, PECTIN'),
  nfj: food('2000000001135', 'Northfield Beef Jerky, Original', 'Northfield', 'other', '1 oz (28 g)', [11, 70, 5, 0.5, 480, null], 'BEEF, BROWN SUGAR, WATER, SALT, SOY SAUCE (WATER, SOYBEANS, WHEAT, SALT), VINEGAR, NATURAL FLAVORING, SODIUM NITRITE'),
  nfm: food('2000000001142', 'Northfield Protein Milk, Chocolate', 'Northfield', 'other', '1 bottle (340 mL)', [18, 150, 6, 2.5, 260, null], 'ULTRA-FILTERED LOWFAT MILK, CANE SUGAR, COCOA, NATURAL FLAVOR, SALT, SUCRALOSE'),
  oww: food('2000000001166', 'Oat & Whey Grass-Fed Whey, Chocolate', 'Oat & Whey', 'powder', '1 scoop (32 g)', [24, 130, 3, 1, 180, null], 'GRASS-FED WHEY PROTEIN CONCENTRATE, COCONUT SUGAR, COCOA, NATURAL FLAVOR, SEA SALT, MONK FRUIT EXTRACT'),
  scf: food('2000000001173', 'Summit Crunch Protein Bar, Frosted Brownie', 'Summit Crunch', 'bar', '1 bar (68 g)', [15, 280, 16, 7, 260, null], 'SUGAR, PROTEIN BLEND (MILK PROTEIN ISOLATE, SOY PROTEIN ISOLATE), PALM KERNEL OIL, CORN SYRUP, COCOA, FROSTING (SUGAR, PALM OIL, TITANIUM DIOXIDE (COLOR), RED 40, YELLOW 5), GLYCERIN, SALT, SUCRALOSE'),
  scc: food('2000000001180', 'Summit Crunch Protein Cookie, Birthday Cake', 'Summit Crunch', 'bar', '1 cookie (60 g)', [16, 260, 14, 5, 300, null], 'WHEAT FLOUR, SUGAR, MILK PROTEIN ISOLATE, PALM OIL, SPRINKLES (SUGAR, CORN STARCH, RED 40, BLUE 1, CARNAUBA WAX), BUTTER, BAKING SODA, SALT, SUCRALOSE'),
};

type FoodKey = keyof typeof STORE_FOODS;

function fact(name: string, group: string, amount: number | null, unit: string | null, members: FactRow[] = [], blend = false): FactRow {
  return { name, group, forms: [], amount, unit, blend, members };
}

/** Peak Fury: the pre-workout of the approved M3 boards, DMHA and all; Clean 70, no checks passed. */
const PEAK_FURY: SupplementLabel = {
  code: '2000000001159',
  name: 'Peak Fury Pre-Workout, Sour Batch',
  brand: 'Peak Fury',
  servingLabel: '1 scoop (11 g)',
  servingG: 11,
  servingWord: 'scoop',
  rows: [
    fact('Calories', 'Calories', 15, 'kcal'),
    fact('Total Fat', 'Fat', 2.5, 'g', [fact('Saturated Fat', 'Saturated Fat', 2, 'g')]),
    fact('Sodium', 'Sodium', 95, 'mg'),
    fact('Caffeine Anhydrous', 'Caffeine', 325, 'mg'),
    fact(
      'Fury Matrix',
      'Blend',
      6.2,
      'g',
      [fact('L-Citrulline', 'Citrulline', null, null), fact('Beta-Alanine', 'Beta-Alanine', null, null), fact('Betaine Anhydrous', 'Betaine', null, null), fact('DMHA (2-Aminoisoheptane)', 'DMHA', null, null)],
      true,
    ),
  ],
  otherIngredients: 'Citric Acid, Artificial Flavors, Sucralose, Acesulfame Potassium, Silicon Dioxide, Titanium Dioxide, FD&C Red No. 40',
  statements: [],
  source: { kind: 'label-photo', date: '2026-09-20' },
};

/** Iron Bloom's pre-workout: every dose shown, a testing seal; the swap for Peak Fury. */
const IRON_BLOOM_PRE: PreworkoutEntry['label'] = {
  servingG: 14,
  servingWord: 'scoop',
  rows: [
    fact('Calories', 'Calories', 5, 'kcal'),
    fact('L-Citrulline', 'Citrulline', 6, 'g'),
    fact('Beta-Alanine', 'Beta-Alanine', 3.2, 'g'),
    fact('Betaine Anhydrous', 'Betaine', 2.5, 'g'),
    fact('Caffeine Anhydrous', 'Caffeine', 200, 'mg'),
    fact('L-Theanine', 'Theanine', 100, 'mg'),
  ],
  otherIngredients: 'Citric Acid, Natural Flavors, Stevia Leaf Extract',
  statements: [{ text: 'Informed Sport', seal: true }],
};

/** What the made-up stores sell: the swaps. Servings, the serving's word, the pack and its price. */
const SOLD: [FoodKey, ProteinForm, 'powder' | 'bar' | 'shake', number, string, string, number][] = [
  ['ibw', 'dairy', 'powder', 30, 'scoop', '2 lb tub', 44.99],
  ['nfw', 'dairy', 'powder', 28, 'scoop', '2 lb tub', 46.99],
  ['oww', 'dairy', 'powder', 25, 'scoop', '1.8 lb bag', 47.99],
  ['owp', 'plant', 'powder', 25, 'scoop', '2 lb tub', 39.99],
  ['ibb', 'dairy', 'bar', 12, 'bar', 'Box of 12', 29.99],
  ['nfb', 'dairy', 'bar', 12, 'bar', 'Box of 12', 27.99],
  ['owb', 'dairy', 'bar', 12, 'bar', 'Box of 12', 23.99],
  ['ows', 'dairy', 'shake', 12, 'bottle', 'Pack of 12', 35.99],
];

function storeOf(brand: string) {
  return { name: brand, url: `https://example.com/${brand.toLowerCase().replace(/[^a-z]+/g, '-')}` };
}

/** The made-up swap catalog, its prices checked two days before `today`; the rest is `base`'s. */
export function storeCatalog(base: Catalog, today: Day): Catalog {
  const checked = addDays(today, -2);
  const price = (servings: number, unit: string, pack: string, amount: number) => ({ amount, currency: 'USD' as const, servings, unit, pack, checked, inStock: true });
  const foods: FoodEntry[] = SOLD.map(([key, proteinForm, category, servings, unit, pack, amount]) => {
    const p = STORE_FOODS[key];
    const { proteinG, kcal, addedSugarG, satFatG, sodiumMg, sugarAlcoholG, ingredients } = p;
    return {
      code: p.code,
      brand: p.brand ?? '',
      name: p.name ?? '',
      serving: p.servingLabel ?? '',
      source: { kind: 'usda', fdcId: 0 },
      price: price(servings, unit, pack, amount),
      store: storeOf(p.brand ?? ''),
      affiliate: { enabled: false, program: null },
      category,
      proteinForm,
      label: { proteinG, kcal, addedSugarG, satFatG, sodiumMg, sugarAlcoholG, ingredients },
    };
  });
  const pre: PreworkoutEntry = {
    code: '2000000001197',
    brand: 'Iron Bloom',
    name: 'Iron Bloom Pre-Workout, Lemon Lime',
    serving: '1 scoop (14 g)',
    source: { kind: 'dsld', id: 0 },
    price: price(30, 'scoop', '30-serving tub', 39.99),
    store: storeOf('Iron Bloom'),
    affiliate: { enabled: false, program: null },
    category: 'preworkout',
    proteinForm: null,
    label: IRON_BLOOM_PRE,
  };
  return { ...base, products: [...foods, pre] };
}

/**
 * The label database's side of the made-up world: whey powders with no price yet, which Swaps
 * shows under "Also cleaner, no price yet". Every other kind gets none, so no real product from
 * the API ever shows while the store seed is open.
 */
const NO_PRICE: Product[] = [
  food('2000000001203', 'Northfield Whey Isolate, Unflavored', 'Northfield', 'powder', '1 scoop (30 g)', [27, 110, 0, 0, 50, null], 'WHEY PROTEIN ISOLATE, SUNFLOWER LECITHIN'),
  food('2000000001210', 'Iron Bloom Whey Isolate, Chocolate', 'Iron Bloom', 'powder', '1 scoop (32 g)', [25, 120, 0, 0.5, 120, null], 'WHEY PROTEIN ISOLATE, COCOA PROCESSED WITH ALKALI, NATURAL FLAVOR, SEA SALT, STEVIA LEAF EXTRACT'),
  food('2000000001227', 'Oat & Whey Grass-Fed Whey, Vanilla', 'Oat & Whey', 'powder', '1 scoop (32 g)', [24, 120, 2, 1, 140, null], 'GRASS-FED WHEY PROTEIN CONCENTRATE, NATURAL FLAVOR, SEA SALT, MONK FRUIT EXTRACT'),
];

/** What the API would answer for `path` (candidatesPath) in the made-up world, scored with `rules`. */
export function storeCandidates(path: string, rules: Rules, today: Day): CandidatesResponse {
  const [, , , category, form] = path.split('?')[0].split('/');
  const candidates: FoodCandidate[] =
    category === 'powder' && form === 'dairy'
      ? NO_PRICE.map((p) => ({
          code: p.code,
          brand: p.brand ?? '',
          name: p.name ?? '',
          serving: p.servingLabel ?? null,
          category: 'powder',
          proteinForm: 'dairy',
          source: { kind: 'usda', fdcId: 0 },
          labelDate: addDays(today, -60),
          label: { proteinG: p.proteinG, kcal: p.kcal, addedSugarG: p.addedSugarG, satFatG: p.satFatG, sodiumMg: p.sodiumMg, sugarAlcoholG: p.sugarAlcoholG, ingredients: p.ingredients ?? '' },
        }))
      : [];
  const cleanCounts = new Array<number>(101).fill(0);
  for (const c of candidates) {
    const clean = computeClean(candidateProduct(c), rules.clean);
    if (!isUnscorable(clean)) cleanCounts[clean.score] += 1;
  }
  return { rulesVersion: rules.version, category: (category ?? 'powder') as CandidatesResponse['category'], form: (form ?? null) as CandidatesResponse['form'], total: candidates.length, cleanCounts, passSecond: candidates.length, candidates };
}

type Key = FoodKey | 'pf';
type Scan = [week: number, day: number, time: string, key: Key, swappedFor?: FoodKey];

/**
 * The 12 weeks: week 0 is the install week, 11 this one; days run from Sunday, 0. Mostly bars and
 * a birthday-cake tub at first, cleaner by the month, so Progress climbs and the check-in 8
 * weeks in reads 58 to 69.
 */
const SCANS: Scan[] = [
  [0, 0, '9:10', 'scw'], [0, 0, '9:14', 'scb'], [0, 0, '17:40', 'pf'], [0, 0, '17:52', 'scf'], [0, 2, '15:05', 'scc'], [0, 4, '11:20', 'scd'],
  [1, 0, '10:02', 'scw'], [1, 1, '13:15', 'scf'], [1, 2, '7:05', 'scs'], [1, 3, '18:20', 'scd'], [1, 4, '12:40', 'owb'], [1, 5, '16:10', 'scb'], [1, 6, '14:30', 'scc'],
  [2, 0, '11:30', 'scb'], [2, 1, '18:45', 'ows'], [2, 2, '14:20', 'scf'], [2, 3, '12:05', 'scd'], [2, 4, '8:00', 'scw'], [2, 5, '7:15', 'scs'],
  [3, 0, '10:40', 'scd'], [3, 1, '7:10', 'scs'], [3, 2, '17:55', 'scf'], [3, 3, '13:30', 'scb'], [3, 4, '8:20', 'scw'], [3, 5, '15:50', 'scc'], [3, 6, '11:15', 'owb'],
  [4, 0, '9:50', 'ows'], [4, 1, '15:40', 'scb'], [4, 2, '18:05', 'nfm'], [4, 2, '18:12', 'scf'], [4, 5, '14:45', 'scd'], [4, 6, '8:35', 'scw'],
  [5, 0, '12:10', 'nfy'], [5, 1, '18:30', 'ows'], [5, 2, '14:00', 'scd'], [5, 3, '17:15', 'nfm'], [5, 4, '15:20', 'scb'], [5, 4, '15:25', 'scc'], [5, 5, '13:45', 'scf'], [5, 6, '9:05', 'scw'],
  [6, 0, '11:45', 'nfy'], [6, 1, '8:10', 'scw'], [6, 2, '13:25', 'owb'], [6, 3, '7:00', 'scs'], [6, 4, '16:30', 'scb'], [6, 5, '14:15', 'scd'], [6, 5, '14:20', 'scc'], [6, 6, '10:20', 'owp'],
  [7, 0, '12:30', 'nfy'], [7, 1, '18:50', 'ows'], [7, 2, '13:40', 'nfb'], [7, 3, '15:10', 'scd'], [7, 4, '17:45', 'nfm'], [7, 5, '8:25', 'scw'], [7, 5, '16:05', 'scc'], [7, 6, '11:00', 'owp'],
  [8, 0, '16:15', 'nfj'], [8, 1, '12:20', 'nfy'], [8, 2, '18:35', 'ows'], [8, 3, '14:50', 'scd', 'ibb'], [8, 4, '15:35', 'scb'], [8, 4, '18:00', 'nfm'], [8, 6, '8:45', 'scw'],
  [9, 0, '15:55', 'nfj'], [9, 1, '12:05', 'nfy'], [9, 2, '19:15', 'ows'], [9, 3, '10:40', 'owp'], [9, 4, '8:30', 'scw'], [9, 5, '16:05', 'scb', 'ibb'], [9, 5, '16:30', 'scc'], [9, 6, '17:20', 'nfm'],
  [10, 0, '12:45', 'nfy'], [10, 1, '18:25', 'ows'], [10, 2, '14:35', 'ibb'], [10, 3, '16:50', 'nfj'], [10, 4, '9:30', 'nfw'], [10, 5, '13:05', 'owb'], [10, 5, '15:15', 'scb'], [10, 6, '8:40', 'scw'],
  [11, 0, '18:40', 'ows'], [11, 1, '12:15', 'nfy'], [11, 1, '12:18', 'ibb'], [11, 2, '7:05', 'pf'], [11, 3, '16:20', 'nfj'], [11, 4, '10:10', 'nfw'], [11, 6, '8:15', 'scw'], [11, 6, '8:19', 'ibw'],
];

/** The stack: four saved the first evening, a shake that week, the brownie bar out, yogurt and jerky in. */
const STACK: [week: number, day: number, time: string, action: 'add' | 'remove', key: Key][] = [
  [0, 0, '18:00', 'add', 'scw'], [0, 0, '18:01', 'add', 'scb'], [0, 0, '18:02', 'add', 'pf'], [0, 0, '18:03', 'add', 'scf'],
  [2, 2, '8:00', 'add', 'ows'],
  [4, 2, '12:00', 'remove', 'scf'],
  [5, 2, '12:00', 'add', 'nfy'],
  [8, 2, '12:00', 'add', 'nfj'],
];

const MINUTE = 60_000;

/** Milliseconds for a local day and time, at this offset. */
function at(day: Day, time: string, offset: number): number {
  const [h, m] = time.split(':').map(Number);
  return Date.parse(`${day}T00:00:00Z`) + (h * 60 + m - offset) * MINUTE;
}

/** The plan for stack://seed/store, oldest first, ending this week: nothing after `ctx.now`. */
export function storePlan(ctx: SeedContext): SeedEvent[] {
  const { rules, avoid, offset } = ctx;
  const version = rules.version;
  const thisWeek = weekOf(localDay(ctx.now, offset));
  const install = addDays(thisWeek, -7 * 11);
  const when = (week: number, day: number, time: string) => at(addDays(install, 7 * week + day), time, offset);

  const scanOf = (key: Key) => {
    if (key === 'pf') {
      const s = scoreLogged('supplement', PEAK_FURY, rules, avoid);
      return {
        scan: {
          code: PEAK_FURY.code ?? '',
          mode: 'supplement' as const,
          source: 'label-photo',
          clean: s?.clean ?? null,
          gains: null,
          safety: s?.safety ? { passed: s.safety.passed, total: s.safety.total } : null,
          rulesVersion: version,
        },
        product: { code: PEAK_FURY.code ?? '', mode: 'supplement' as const, name: PEAK_FURY.name, brand: PEAK_FURY.brand, source: 'label-photo', data: PEAK_FURY },
      };
    }
    const p = STORE_FOODS[key];
    const s = scoreLogged('food', p, rules, avoid);
    return {
      scan: { code: p.code, mode: 'food' as const, source: p.source, clean: s?.clean ?? null, gains: s?.gains ?? null, safety: null, rulesVersion: version },
      product: { code: p.code, mode: 'food' as const, name: p.name, brand: p.brand, source: p.source, data: p },
    };
  };
  const codeOf = (key: Key) => (key === 'pf' ? (PEAK_FURY.code ?? '') : STORE_FOODS[key].code);

  const events: SeedEvent[] = [{ kind: 'rules', at: when(0, 0, '9:00'), offset, version }];
  for (const [week, day, time, key, swappedFor] of SCANS) {
    const t = when(week, day, time);
    events.push({ kind: 'scan', at: t, offset, ...scanOf(key) });
    if (swappedFor) events.push({ kind: 'swap', at: t + 2 * MINUTE, offset, from: codeOf(key), to: STORE_FOODS[swappedFor].code });
  }
  for (const [week, day, time, action, key] of STACK) {
    events.push({ kind: 'stack', at: when(week, day, time), offset, ref: { code: codeOf(key), mode: key === 'pf' ? 'supplement' : 'food' }, action });
  }
  events.sort((a, b) => a.at - b.at);

  // This week's later scans have not happened yet: they move into the time before now (and never
  // before this Sunday), in order, so this week holds them all. After 9:30 in the morning they end
  // by 9:30, with today's own scans since then, so a capture taken at any hour shows times that
  // read true under the screenshots' 9:41 status bar.
  const limit = ctx.now - MINUTE;
  const morning = at(localDay(ctx.now, offset), '9:30', offset);
  const end = Math.min(limit, morning);
  const past = events.filter((e) => e.at <= end);
  const ahead = events.filter((e) => e.at > end);
  if (ahead.length === 0) return events;
  const from = Math.max((past[past.length - 1]?.at ?? 0) + 1, at(thisWeek, '0:00', offset), end - ahead.length * 20 * MINUTE);
  const step = (end - from) / ahead.length;
  return [...past, ...ahead.map((e, i) => ({ ...e, at: Math.floor(from + step * (i + 0.5)) }))];
}
