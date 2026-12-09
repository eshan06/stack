/**
 * The estimate onboarding builds from the answers (approved onboarding v2 boards 10, 12, 13 and
 * 14a): the chart on "Your stack has great potential", the plan, the result when no goal was
 * picked, and the stack on the paywall's phone.
 *
 * Nobody has scanned anything yet, so the estimate is built from the kinds of product picked
 * ("What's in your stack?"), never from products: for each kind the catalog covers, the typical
 * product is the middle one by the person's own Clean score (the lower middle, ties by barcode)
 * among the catalog products of that kind that have a better swap, and it goes against the
 * app's top swap for it, found exactly as the Swaps screen finds it (with the avoid list).
 *
 * From those pairs:
 * - the path: the stack's Clean average today, then after each swap, the biggest gain first,
 *   one swap a week, rounded as the stack score is;
 * - the swaps, in that order, and what they save at one serving of each, from the catalog's
 *   checked prices.
 *
 * Every number here is about products ("a typical bar"), never the person's body.
 * Pure TypeScript with no React Native imports.
 */
import { catalogProduct, catalogSupplement, pricePerServing, type Catalog, type CatalogEntry, type SwapCategory } from './catalog';
import type { AvoidList } from './clean';
import { KINDS, type Kind } from './onboarding';
import type { Rules } from './rules';
import { mean } from './stack';
import { findFoodSwaps, findPreworkoutSwaps, type SwapPick, type Swaps } from './swaps';

export type Estimate = {
  /** The stack's Clean average today, then after each swap. */
  path: number[];
  /** When each point is reached: today, then a week apart (ms, local midnight). */
  dates: number[];
  /** Each kind's swap, in the order the path makes them: the biggest Clean gain first. */
  swaps: EstimateSwap[];
  /** What the swaps save at one serving of each kind, in US dollars to the cent; below zero when they cost more. */
  saving: number;
};

/** One kind's typical product against its top swap, as the plan and the paywall's phone show it. */
export type EstimateSwap = {
  kind: SwapCategory;
  /** The typical product's Clean score, then its swap's. */
  from: number;
  to: number;
  /** The typical product's price per serving less its swap's, in US dollars to the cent. */
  saving: number;
};

/** One kind's typical catalog product against its top swap. */
export type TypicalSwap = {
  kind: SwapCategory;
  typical: CatalogEntry;
  /** The person's own Clean score for the typical product. */
  clean: number;
  swap: SwapPick;
  /** The typical product as the swaps compared it: its Clean findings and, for a pre-workout, its safety card. */
  swaps: Swaps;
};

/** The catalog's category for each kind; "Other supplements" have no swaps. */
export const SWAP_CATEGORY: Record<Kind, SwapCategory | null> = { powder: 'powder', bar: 'bar', shake: 'shake', preworkout: 'preworkout', other: null };

function swapsFor(entry: CatalogEntry, catalog: Catalog, rules: Rules, today: Date, avoid: AvoidList): Swaps | null {
  return entry.category === 'preworkout'
    ? findPreworkoutSwaps(catalogSupplement(entry), catalog, rules, today, avoid)
    : findFoodSwaps(catalogProduct(entry), catalog, rules, today, avoid);
}

/**
 * One category's typical product: the middle one by Clean among the catalog products of that
 * category with a better swap, against its top swap; null when none has one. Scores the whole
 * category against the catalog, so callers keep the answer (src/features/onboarding/useEstimate.ts).
 */
export function typicalSwapFor(category: SwapCategory, catalog: Catalog, rules: Rules, today: Date, avoid: AvoidList): TypicalSwap | null {
  const candidates: TypicalSwap[] = [];
  for (const entry of catalog.products) {
    if (entry.category !== category) continue;
    const swaps = swapsFor(entry, catalog, rules, today, avoid);
    const top = swaps?.picks[0];
    const clean = swaps?.yours.clean?.yourScore;
    if (!swaps || !top || clean === undefined) continue;
    candidates.push({ kind: category, typical: entry, clean, swap: top, swaps });
  }
  if (candidates.length === 0) return null;
  candidates.sort((a, b) => a.clean - b.clean || a.typical.code.localeCompare(b.typical.code));
  return candidates[Math.floor((candidates.length - 1) / 2)];
}

/** For each kind picked that the catalog covers, in question order, its typical product; kinds with none are left out. */
export function typicalSwaps(kinds: readonly Kind[], catalog: Catalog, rules: Rules, today: Date, avoid: AvoidList): TypicalSwap[] {
  const out: TypicalSwap[] = [];
  for (const kind of KINDS) {
    const category = SWAP_CATEGORY[kind];
    if (!kinds.includes(kind) || category === null) continue;
    const pair = typicalSwapFor(category, catalog, rules, today, avoid);
    if (pair) out.push(pair);
  }
  return out;
}

/** The order the swaps are made in: the biggest Clean gain first, question order on a tie. */
function swapOrder(pairs: readonly TypicalSwap[]): TypicalSwap[] {
  return [...pairs].sort((a, b) => b.swap.clean.yourScore - b.clean - (a.swap.clean.yourScore - a.clean));
}

/** The stack's Clean average today, then after each swap in turn, rounded as the stack score is. */
export function estimatePath(pairs: readonly TypicalSwap[]): number[] {
  if (pairs.length === 0) return [];
  const now = new Map(pairs.map((p) => [p, p.clean]));
  const path = [mean([...now.values()])!];
  for (const p of swapOrder(pairs)) {
    now.set(p, p.swap.clean.yourScore);
    path.push(mean([...now.values()])!);
  }
  return path;
}

/** A typical product's price per serving less its swap's (both from the catalog, in US dollars). */
function pairSaving(p: TypicalSwap): number {
  return pricePerServing(p.typical.price) - p.swap.perServing;
}

const cents = (n: number) => Math.round(n * 100) / 100;

/** The swaps in the order the path makes them, each with its Clean scores and its saving. */
export function estimateSwaps(pairs: readonly TypicalSwap[]): EstimateSwap[] {
  return swapOrder(pairs).map((p) => ({ kind: p.kind, from: p.clean, to: p.swap.clean.yourScore, saving: cents(pairSaving(p)) }));
}

/** What every swap together saves at one serving of each kind, summed before rounding. */
export function savingPerServing(pairs: readonly TypicalSwap[]): number {
  return cents(pairs.reduce((n, p) => n + pairSaving(p), 0));
}

/** Today at local midnight, then one week apart: `count` dates. */
export function estimateDates(today: Date, count: number): number[] {
  return Array.from({ length: count }, (_, i) => new Date(today.getFullYear(), today.getMonth(), today.getDate() + 7 * i).getTime());
}

const NUMBER_WORDS = ['No', 'One', 'Two', 'Three', 'Four', 'Five', 'Six', 'Seven', 'Eight', 'Nine'];

/** "Three" for 3, as a sentence starts it; past nine, the digits. */
export function numberWord(n: number): string {
  return NUMBER_WORDS[n] ?? String(n);
}

/** "bar", "bar and scoop", "bar, scoop and shake". */
export function joinWords(words: readonly string[]): string {
  if (words.length <= 1) return words.join('');
  return `${words.slice(0, -1).join(', ')} and ${words[words.length - 1]}`;
}

/** The estimate from the typical pairs, or null when there is nothing to estimate. */
export function estimateFrom(pairs: readonly TypicalSwap[], today: Date): Estimate | null {
  if (pairs.length === 0) return null;
  const path = estimatePath(pairs);
  return { path, dates: estimateDates(today, path.length), swaps: estimateSwaps(pairs), saving: savingPerServing(pairs) };
}

export function buildEstimate(input: { kinds: readonly Kind[]; avoid: AvoidList; catalog: Catalog; rules: Rules; today: Date }): Estimate | null {
  return estimateFrom(typicalSwaps(input.kinds, input.catalog, input.rules, input.today, input.avoid), input.today);
}

/** "Three swaps by Jan 4." from the path's length and its last date. */
export function swapsBy(estimate: Pick<Estimate, 'path' | 'dates'>, date: (ms: number) => string): string {
  const n = estimate.path.length - 1;
  return `${numberWord(n)} ${n === 1 ? 'swap' : 'swaps'} by ${date(estimate.dates[estimate.dates.length - 1])}.`;
}
