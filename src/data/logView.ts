/**
 * The scan log as Home, the stack, Swaps, Progress and Scan history show it: every stored label
 * scored again under the rules and avoid list in use now, the saved stack with its score and its
 * best swap per product, and the weekly scores. Pure, so the hand checks and tests run it as the
 * app does.
 */
import { catalogProduct, catalogSupplement, type Catalog, type CatalogEntry } from '../core/catalog';
import type { AvoidList } from '../core/clean';
import { scoreLogged, type LoggedScores } from '../core/logged';
import { displayName, type Product } from '../core/product';
import { buildProgress, countWeekByDay, methodChanges, type LoggedSwap, type Progress, type ScoreOf } from '../core/progress';
import type { Rules } from '../core/rules';
import { averageOf, productKey, stackAt, swapGain, type Average, type Mode, type ProductRef, type Scores } from '../core/stack';
import { findFoodSwaps, findPreworkoutSwaps, type SwapPick } from '../core/swaps';
import { daysOfWeek, localDay, weekAt, type Day } from '../core/weeks';
import { supplementTitle, type SupplementLabel } from '../core/supplement';
import type { LogHistory, ProductRow, ScanRow } from './scanLog';

export type LoggedProduct = ProductRef & {
  key: string;
  /** Brand and name, as the result screens title it. */
  title: string;
  row: ProductRow;
  /** Null when the stored label cannot be scored under these rules. */
  scores: LoggedScores | null;
};

/** The best swap for one stack product: M4's top pick, and what it does to the stack score. */
export type StackSwap = {
  pick: SwapPick;
  title: string;
  scores: Scores;
  /** Stack score points gained, in whole points as shown; 0 when the rounded score stays put. */
  gain: number;
};

export type StackEntry = LoggedProduct & { addedAt: number; swap: StackSwap | null };

export type LogView = {
  products: Map<string, LoggedProduct>;
  /** In the order the products were added. */
  stack: StackEntry[];
  stackScore: Average;
  progress: Progress;
  /** This week, Sunday first: each day's products averaged as a week is (Home's week strip). */
  days: { day: Day; average: Average | null; scanned: boolean }[];
  /** Today on the phone's calendar. */
  today: Day;
  /** Different products scanned this week: the labels read toward the weekly target. */
  labelsThisWeek: number;
  /** Newest first. */
  scans: ScanRow[];
  swapsMade: number;
  /** A swap target's title, from the log or the catalog. */
  titleFor: (ref: ProductRef) => string | null;
  /** The catalog's entry for a code, for a swap target the log never stored. */
  entryFor: (code: string) => CatalogEntry | undefined;
  /** A product's scores under the rules and avoid list in use now, from the log or the catalog. */
  scoreOf: ScoreOf;
  /** The week stack was first opened in, the first rules version it used; null before that. */
  installWeek: Day | null;
};

export type ViewContext = { rules: Rules; avoid: AvoidList; catalog: Catalog; now: number; nowOffset: number };

function titleOf(row: ProductRow): string {
  if (row.mode === 'supplement') return supplementTitle({ name: row.name, brand: row.brand });
  return displayName({ name: row.name, brand: row.brand });
}

function entryTitle(entry: CatalogEntry): string {
  return displayName({ name: entry.name, brand: entry.brand });
}

/** A catalog product scored as the scan log scores a stored label. */
function scoreEntry(entry: CatalogEntry, rules: Rules, avoid: AvoidList): LoggedScores | null {
  return entry.category === 'preworkout'
    ? scoreLogged('supplement', catalogSupplement(entry), rules, avoid)
    : scoreLogged('food', catalogProduct(entry), rules, avoid);
}

export function buildLogView(history: LogHistory, ctx: ViewContext): LogView {
  const { rules, avoid, catalog } = ctx;
  const products = new Map<string, LoggedProduct>();
  for (const row of history.products) {
    const ref = { code: row.code, mode: row.mode };
    products.set(productKey(ref), { ...ref, key: productKey(ref), title: titleOf(row), row, scores: scoreLogged(row.mode, row.data, rules, avoid) });
  }
  const catalogByCode = new Map(catalog.products.map((e) => [e.code, e]));

  /** A swap's target: the catalog knows whether it is a food or a pre-workout; else the log does. */
  const targetOf = (code: string): ProductRef => {
    const entry = catalogByCode.get(code);
    if (entry) return { code, mode: entry.category === 'preworkout' ? 'supplement' : 'food' };
    if (products.has(productKey({ code, mode: 'supplement' })) && !products.has(productKey({ code, mode: 'food' }))) return { code, mode: 'supplement' };
    return { code, mode: 'food' };
  };
  const scoreOf = (ref: ProductRef): Scores | null => {
    const logged = products.get(productKey(ref));
    if (logged) return logged.scores;
    const entry = catalogByCode.get(ref.code);
    return entry ? scoreEntry(entry, rules, avoid) : null;
  };

  const swaps: LoggedSwap[] = history.swaps.map((s) => ({ from: s.from, to: targetOf(s.to), at: s.at, offset: s.offset }));
  const seen = history.rulesSeen.map((r) => ({ ...r, offset: ctx.nowOffset }));
  const installed = seen.length ? seen.reduce((a, b) => (b.at < a.at ? b : a)) : null;
  const progress = buildProgress({
    scans: history.scans,
    swaps,
    stackEvents: history.stackEvents,
    scoreOf,
    changes: methodChanges(seen, rules.changes),
    installed: installed ? { at: installed.at, offset: installed.offset } : null,
    now: ctx.now,
    nowOffset: ctx.nowOffset,
  });

  const items = stackAt(history.stackEvents, ctx.now).flatMap((item) => {
    const logged = products.get(productKey(item));
    return logged ? [{ ...logged, addedAt: item.addedAt }] : [];
  });
  const itemScores: Scores[] = items.map((i) => i.scores ?? { clean: null, gains: null });
  const date = new Date(ctx.now);
  const stack: StackEntry[] = items.map((item, index) => {
    const found =
      item.mode === 'food'
        ? findFoodSwaps(item.row.data as Product, catalog, rules, date, avoid)
        : findPreworkoutSwaps(item.row.data as SupplementLabel, catalog, rules, date, avoid);
    const pick = found?.picks[0];
    if (!pick || !item.scores) return { ...item, swap: null };
    const scores = { clean: pick.clean.yourScore, gains: pick.gains?.score ?? null };
    const gain = swapGain(itemScores, index, scores);
    return { ...item, swap: gain === null ? null : { pick, title: entryTitle(pick.entry), scores, gain } };
  });

  const today = localDay(ctx.now, ctx.nowOffset);
  const thisWeek = weekAt(ctx.now, ctx.nowOffset);
  const inWeek = <T extends { at: number; offset: number }>(rows: readonly T[]) => rows.filter((r) => weekAt(r.at, r.offset) === thisWeek);
  const countedByDay = countWeekByDay(inWeek(history.scans), inWeek(swaps), scoreOf);
  // Scans a label with nothing to score still count as scans: Recent scans lists them.
  const scannedDays = new Set(inWeek(history.scans).map((scan) => localDay(scan.at, scan.offset)));
  // A label read twice is one label: the same product scanned again this week counts once.
  const labelsThisWeek = new Set(inWeek(history.scans).map((scan) => productKey(scan))).size;
  const days = daysOfWeek(thisWeek).map((day) => {
    const average = averageOf((countedByDay.get(day) ?? []).map((c) => c.scores));
    return { day, average: average.n > 0 ? average : null, scanned: scannedDays.has(day) };
  });

  return {
    products,
    stack,
    stackScore: averageOf(itemScores),
    progress,
    days,
    today,
    labelsThisWeek,
    scans: [...history.scans].reverse(),
    swapsMade: history.swaps.length,
    titleFor: (ref) => {
      const logged = products.get(productKey(ref));
      if (logged) return logged.title;
      const entry = catalogByCode.get(ref.code);
      return entry ? entryTitle(entry) : null;
    },
    entryFor: (code) => catalogByCode.get(code),
    scoreOf,
    installWeek: installed ? weekAt(installed.at, installed.offset) : null,
  };
}

/** The stack's swaps, biggest gain to the stack score first. */
export function rankedSwaps(stack: readonly StackEntry[]): (StackEntry & { swap: StackSwap })[] {
  return stack
    .filter((s): s is StackEntry & { swap: StackSwap } => s.swap !== null)
    .sort((a, b) => b.swap.gain - a.swap.gain || (a.scores?.clean ?? 0) - (b.scores?.clean ?? 0));
}

export const EMPTY_HISTORY: LogHistory = { scans: [], swaps: [], stackEvents: [], products: [], rulesSeen: [] };

export type { Mode };
