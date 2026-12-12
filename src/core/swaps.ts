/**
 * Swaps: cleaner picks from the catalog for the product you scanned.
 *
 * A food swap is a catalog product in the same category (bar, powder, shake) with the same
 * protein form (dairy, plant, other) that
 * - scores higher on Clean than yours, and at least the catalog's minimum (50: never a product
 *   we would call bad),
 * - scores no lower on Gains than yours,
 * - was in stock at its last price check, and has a price checked within the catalog's limit.
 * Picks are ranked by price per gram of protein, cheapest first.
 *
 * A pre-workout has no protein and no Gains score, so a pre-workout swap instead
 * - scores no lower on Clean than yours, and at least the catalog's minimum,
 * - passes more safety checks than yours, with no banned stimulant,
 * and picks are ranked by price per serving.
 *
 * Clean is compared on your own score (with your avoid list), the one your result shows.
 * Every catalog product is scored here, on the phone, with the same engine as a scan.
 * When nothing qualifies the list is empty: a worse product is never suggested.
 *
 * Pure TypeScript with no React Native imports, so the server can share it.
 */
import {
  catalogProduct,
  catalogSupplement,
  isPreworkout,
  priceAge,
  pricePerServing,
  storeLink,
  type Catalog,
  type CatalogEntry,
  type FoodCategory,
  type FoodEntry,
  type PreworkoutEntry,
  type PriceAge,
  type ProteinForm,
  type StoreLink,
} from './catalog';
import { computeClean, EMPTY_AVOID_LIST, isPartlyLabeled, type AvoidList, type CleanResult } from './clean';
import { computeGains, isUnscorable, type GainsResult } from './gains';
import type { Product } from './product';
import type { ProteinSourceId } from './proteinSources';
import type { Rules } from './rules';
import { computeSafety, type SafetyCard } from './safety';
import { cleanInputFromSupplement, type SupplementLabel } from './supplement';

const FORM_OF: Record<ProteinSourceId, ProteinForm> = {
  whey: 'dairy',
  milk: 'dairy',
  casein: 'dairy',
  egg: 'other',
  beef: 'other',
  collagen: 'other',
  soy: 'plant',
  potato: 'plant',
  pea: 'plant',
  legume: 'plant',
  rice: 'plant',
  hemp: 'plant',
  oat: 'plant',
  wheat: 'plant',
  nut: 'plant',
  seed: 'plant',
};

/**
 * The protein form of a product, from every protein source its label lists: plant only when all
 * of them are plant, otherwise dairy when any is whey, milk or casein, otherwise other. So a
 * soy-first bar that also has whey is dairy and is never offered to someone avoiding dairy.
 * Null when no source is listed.
 */
export function proteinFormOf(gains: { sources: readonly { id: ProteinSourceId }[] }): ProteinForm | null {
  if (gains.sources.length === 0) return null;
  const forms = gains.sources.map((s) => FORM_OF[s.id]);
  if (forms.every((f) => f === 'plant')) return 'plant';
  return forms.includes('dairy') ? 'dairy' : 'other';
}

const DRINK = /\b(shakes?|drinks?|milkshakes?|smoothies?|ready to drink|rtd)\b/;
const DRINK_SERVING = /\b(fl\.? ?oz|ml|bottles?|cans?|cartons?)\b/;

/**
 * Which catalog category a scanned food is compared with: bars with bars, powders with
 * powders, and a ready-to-drink shake with shakes. Anything else has no swaps.
 */
export function swapCategoryFor(product: Pick<Product, 'category' | 'name' | 'servingLabel'>): FoodCategory | null {
  if (product.category === 'bar' || product.category === 'powder') return product.category;
  const name = (product.name ?? '').toLowerCase();
  const serving = (product.servingLabel ?? '').toLowerCase();
  return DRINK.test(name) || DRINK_SERVING.test(serving) ? 'shake' : null;
}

export type SwapPick = {
  entry: CatalogEntry;
  /** Your Clean score for this pick (null only for a pre-workout label with nothing to score). */
  clean: CleanResult;
  /** Null for pre-workouts. */
  gains: GainsResult | null;
  /** Pre-workouts only. */
  safety: SafetyCard | null;
  perServing: number;
  /** Price per gram of protein; null for pre-workouts. */
  perGram: number | null;
  age: Exclude<PriceAge, 'dropped'>;
  link: StoreLink;
};

/** Your product, as the swaps compare against it. */
export type SwapBaseline = {
  /** Your Clean score (with your avoid list), or null for a label with nothing to score. */
  clean: CleanResult | null;
  gains: GainsResult | null;
  safety: SafetyCard | null;
  /** Protein per serving as printed; null for pre-workouts. */
  proteinG: number | null;
  /** Your product's own catalog entry, when it is in the catalog: its price can show. */
  entry: CatalogEntry | null;
  /** Price per gram of protein for your product, when it is in the catalog with a usable price. */
  perGram: number | null;
  perServing: number | null;
};

export type Swaps = {
  kind: 'food' | 'preworkout';
  category: FoodCategory | 'preworkout';
  form: ProteinForm | null;
  yours: SwapBaseline;
  /** Ranked picks, best first; empty when nothing qualifies. */
  picks: SwapPick[];
  /** How many catalog products were compared: same category and form, in stock, price fresh enough. */
  checked: number;
  /** How many of those clear the Clean test (higher or, for pre-workouts, not lower, and the minimum). */
  passClean: number;
  /** How many clear the second test: Gains not lower, or more safety checks passed and no banned stimulant. */
  passSecond: number;
  /** The Clean score a pick has to reach: above yours, and at least the catalog minimum. */
  cleanToBeat: { above: number | null; atLeast: number };
};

function usable(entry: CatalogEntry, catalog: Catalog, today: Date): Exclude<PriceAge, 'dropped'> | null {
  if (!entry.price.inStock) return null;
  const age = priceAge(entry.price, catalog.rules, today);
  return age === 'dropped' ? null : age;
}

function scoreFood(entry: FoodEntry, rules: Rules, avoid: AvoidList): { clean: CleanResult; gains: GainsResult } | null {
  const product = catalogProduct(entry);
  const clean = computeClean(product, rules.clean, avoid);
  const gains = computeGains(product, rules.gains);
  // A label missing a line could only flatter its score: never a pick (docs/swaps.md).
  if (isUnscorable(clean) || isUnscorable(gains) || isPartlyLabeled(clean)) return null;
  return { clean, gains };
}

function scorePreworkout(label: SupplementLabel, rules: Rules, avoid: AvoidList): { clean: CleanResult | null; safety: SafetyCard | null } {
  const clean = computeClean(cleanInputFromSupplement(label), rules.clean, avoid);
  return { clean: isUnscorable(clean) ? null : clean, safety: computeSafety(label, rules.safety) };
}

const hasBannedStimulant = (card: SafetyCard) => card.checks.some((c) => c.id === 'stimulants' && c.status === 'fail');

/** Swaps for a scanned food, or null when its category or protein form has none to compare. */
export function findFoodSwaps(
  product: Product,
  catalog: Catalog,
  rules: Rules,
  today: Date,
  avoid: AvoidList = EMPTY_AVOID_LIST,
): Swaps | null {
  const category = swapCategoryFor(product);
  const clean = computeClean(product, rules.clean, avoid);
  const gains = computeGains(product, rules.gains);
  if (category === null || isUnscorable(clean) || isUnscorable(gains)) return null;
  const form = proteinFormOf(gains);
  if (form === null) return null;

  const own = catalog.products.find((e) => e.code === product.code) ?? null;
  const ownUsable = own && own.category !== 'preworkout' && usable(own, catalog, today) ? own : null;
  const yours: SwapBaseline = {
    clean,
    gains,
    safety: null,
    proteinG: product.proteinG,
    entry: own,
    perServing: ownUsable ? pricePerServing(ownUsable.price) : null,
    perGram: ownUsable && product.proteinG > 0 ? pricePerServing(ownUsable.price) / product.proteinG : null,
  };
  const { minClean } = catalog.rules;

  let checked = 0;
  let passClean = 0;
  let passSecond = 0;
  const picks: SwapPick[] = [];
  for (const entry of catalog.products) {
    if (entry.code === product.code || entry.category !== category || entry.proteinForm !== form) continue;
    const age = usable(entry, catalog, today);
    if (age === null) continue;
    const scored = scoreFood(entry, rules, avoid);
    if (!scored) continue;
    checked++;
    const cleaner = scored.clean.yourScore > clean.yourScore && scored.clean.yourScore >= minClean;
    const keepsGains = scored.gains.score >= gains.score;
    if (cleaner) passClean++;
    if (keepsGains) passSecond++;
    if (!cleaner || !keepsGains) continue;
    const perServing = pricePerServing(entry.price);
    picks.push({
      entry,
      clean: scored.clean,
      gains: scored.gains,
      safety: null,
      perServing,
      perGram: perServing / entry.label.proteinG,
      age,
      link: storeLink(entry, catalog.programs),
    });
  }
  picks.sort(
    (a, b) =>
      a.perGram! - b.perGram! || b.clean.yourScore - a.clean.yourScore || b.gains!.score - a.gains!.score || a.entry.code.localeCompare(b.entry.code),
  );
  return { kind: 'food', category, form, yours, picks, checked, passClean, passSecond, cleanToBeat: { above: clean.yourScore, atLeast: minClean } };
}

/** Swaps for a scanned supplement label, or null when it is not a pre-workout. */
export function findPreworkoutSwaps(
  label: SupplementLabel,
  catalog: Catalog,
  rules: Rules,
  today: Date,
  avoid: AvoidList = EMPTY_AVOID_LIST,
): Swaps | null {
  if (!isPreworkout(label, catalog.rules)) return null;
  const { clean, safety } = scorePreworkout(label, rules, avoid);
  if (!safety) return null;
  const own = label.code ? (catalog.products.find((e) => e.code === label.code) ?? null) : null;
  const ownUsable = own && own.category === 'preworkout' && usable(own, catalog, today) ? own : null;
  const yours: SwapBaseline = {
    clean,
    gains: null,
    safety,
    proteinG: null,
    entry: own,
    perServing: ownUsable ? pricePerServing(ownUsable.price) : null,
    perGram: null,
  };
  const { minClean } = catalog.rules;

  let checked = 0;
  let passClean = 0;
  let passSecond = 0;
  const picks: SwapPick[] = [];
  for (const entry of catalog.products) {
    if (entry.category !== 'preworkout' || (label.code !== null && entry.code === label.code)) continue;
    const age = usable(entry, catalog, today);
    if (age === null) continue;
    const scored = scorePreworkout(catalogSupplement(entry as PreworkoutEntry), rules, avoid);
    if (!scored.clean || !scored.safety) continue;
    checked++;
    const cleanEnough = scored.clean.yourScore >= minClean && (clean === null || scored.clean.yourScore >= clean.yourScore);
    const safer = scored.safety.passed > safety.passed && !hasBannedStimulant(scored.safety);
    if (cleanEnough) passClean++;
    if (safer) passSecond++;
    if (!cleanEnough || !safer) continue;
    picks.push({
      entry,
      clean: scored.clean,
      gains: null,
      safety: scored.safety,
      perServing: pricePerServing(entry.price),
      perGram: null,
      age,
      link: storeLink(entry, catalog.programs),
    });
  }
  picks.sort(
    (a, b) =>
      a.perServing - b.perServing || b.safety!.passed - a.safety!.passed || b.clean.yourScore - a.clean.yourScore || a.entry.code.localeCompare(b.entry.code),
  );
  return {
    kind: 'preworkout',
    category: 'preworkout',
    form: null,
    yours,
    picks,
    checked,
    passClean,
    passSecond,
    cleanToBeat: { above: clean === null ? null : clean.yourScore - 1, atLeast: minClean },
  };
}

/** One rule's change in Clean points between your product and a pick: positive is points won back. */
export type DropRow = { ruleId: string; title: string; points: number };

/** The row that stands for calories, sugar, fat and salt when an everyday food is compared. */
export const NUTRITION_ROW = 'nutrition';

/**
 * The points a result loses to its nutrition: the sugar, fat and sodium rules for a protein
 * food, and what the formula takes off 100 for an everyday food.
 */
export function nutritionPoints(r: CleanResult): number {
  if (r.everyday) return 100 - r.everyday.base;
  return r.findings.reduce((sum, f) => sum + (f.rule.kind === 'nutrient' && f.status === 'deducts' ? f.yourPoints : 0), 0);
}

/**
 * "What you drop": every Clean rule whose points differ between yours and the pick, biggest
 * change first. Each row is the points your product loses to that rule minus the pick's, so
 * the rows add up to the difference in Clean score. When either is an everyday food, its
 * sugar, fat and salt are one row, since the two are not counted the same way.
 */
export function dropRows(yours: CleanResult, pick: CleanResult): DropRow[] {
  const points = (r: CleanResult, id: string) => {
    const f = r.findings.find((x) => x.rule.id === id);
    return f && f.status === 'deducts' ? f.yourPoints : 0;
  };
  const perRule = yours.track === 'protein' && pick.track === 'protein';
  const rows: DropRow[] = [];
  if (!perRule) rows.push({ ruleId: NUTRITION_ROW, title: 'Calories, sugar, fat and salt', points: nutritionPoints(yours) - nutritionPoints(pick) });
  const seen = new Set<string>();
  for (const f of [...yours.findings, ...pick.findings]) {
    if (seen.has(f.rule.id) || (!perRule && f.rule.kind === 'nutrient')) continue;
    seen.add(f.rule.id);
    rows.push({ ruleId: f.rule.id, title: f.rule.title, points: points(yours, f.rule.id) - points(pick, f.rule.id) });
  }
  return rows.filter((r) => r.points !== 0).sort((a, b) => Math.abs(b.points) - Math.abs(a.points) || b.points - a.points);
}
