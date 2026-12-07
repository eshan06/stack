/**
 * The weekly score and the Progress chart, rebuilt from the scan log (plan Amendment 1).
 *
 * - A week's number is the average Clean of the products scanned that week, each counted once;
 *   a product swapped away from during that week counts as the product it was swapped for.
 * - Gains is averaged the same way, over the counted products that have a Gains score.
 * - A week with fewer than 3 products is drawn hollow and never makes an "up" or "down" line.
 * - A week with no scans is a gap, never a zero.
 * - The stack score for a week is the stack as it stood at the end of that week (now, for this
 *   week), rebuilt from the stack's add and remove events.
 * - Every score is worked out again from the stored labels under the rules and avoid list in
 *   use now, so a rules change redraws the whole history; `scoreOf` does that work.
 */
import { isNewerVersion, SCORE_KINDS, type RuleChange, type ScoreKind } from './rules';
import { averageOf, EMPTY_AVERAGE, productKey, stackAt, type Average, type ProductRef, type Scores, type StackEvent } from './stack';
import { addDays, localDay, weekAt, weekOf, weeksBetween, type Day } from './weeks';

/** A week needs this many products, with that score, to be a full week. */
export const FULL_WEEK = 3;

/** The chart is never narrower than this many weeks, so two points are not stretched across it. */
export const MIN_CHART_WEEKS = 4;

/** "12 weeks" on the chart. */
export const RECENT_WEEKS = 12;

export type { ScoreKind };

export type LoggedScan = ProductRef & { id: number; at: number; offset: number };

/** A swap made: from a barcode (null for a label read from photos without one) to a product. */
export type LoggedSwap = { from: string | null; to: ProductRef; at: number; offset: number };

/** Scores for a product under the rules in use now; null when the phone has no label for it. */
export type ScoreOf = (ref: ProductRef) => Scores | null;

/** A rules version this phone started using, and which scores it changed. */
export type MethodChange = { version: string; at: number; offset: number; scores: readonly ScoreKind[] };

export type CountedProduct = ProductRef & {
  scores: Scores;
  /** The product scanned, when this one is counted in its place because of a swap. */
  swappedFrom: ProductRef | null;
};

export type WeekPoint = {
  /** The week's Sunday. */
  start: Day;
  current: boolean;
  products: CountedProduct[];
  average: Average;
  /** The stack score at the end of the week, or now for this week. */
  stack: Average;
};

export type MethodTick = { version: string; day: Day; week: Day; scores: readonly ScoreKind[] };

export type Progress = {
  /** Every week from the first one with anything in it to this week, empty weeks included. */
  weeks: WeekPoint[];
  ticks: MethodTick[];
};

export type ProgressInput = {
  scans: readonly LoggedScan[];
  swaps: readonly LoggedSwap[];
  stackEvents: readonly StackEvent[];
  scoreOf: ScoreOf;
  /** Rules versions this phone has used, oldest first. */
  changes?: readonly MethodChange[];
  /** When the app was first opened, if known; the chart starts at that week. */
  installed?: { at: number; offset: number } | null;
  now: number;
  nowOffset: number;
};

/** The products counted in one week: each once, a swapped-away product as its swap. */
export function countWeek(
  scans: readonly LoggedScan[],
  swaps: readonly LoggedSwap[],
  scoreOf: ScoreOf,
): CountedProduct[] {
  const counted = new Map<string, CountedProduct>();
  for (const scan of [...scans].sort((a, b) => a.at - b.at || a.id - b.id)) {
    const key = productKey(scan);
    if (counted.has(key)) continue;
    const scores = scoreOf(scan);
    if (scores) counted.set(key, { code: scan.code, mode: scan.mode, scores, swappedFrom: null });
  }
  // The latest swap away from a product decides what it counts as.
  for (const swap of [...swaps].sort((a, b) => a.at - b.at)) {
    if (swap.from === null) continue;
    const fromKey = [...counted.keys()].find((k) => {
      const p = counted.get(k)!;
      return p.code === swap.from && p.swappedFrom === null;
    });
    if (fromKey === undefined) continue;
    const scores = scoreOf(swap.to);
    if (!scores) continue;
    const from = counted.get(fromKey)!;
    counted.delete(fromKey);
    const toKey = productKey(swap.to);
    // A product swapped to and also scanned that week still counts once.
    if (!counted.has(toKey)) {
      counted.set(toKey, { code: swap.to.code, mode: swap.to.mode, scores, swappedFrom: { code: from.code, mode: from.mode } });
    }
  }
  return [...counted.values()];
}

/** One week's counted products by the day each was scanned; a swapped-away product's swap lands on the day of the original scan. */
export function countWeekByDay(scans: readonly LoggedScan[], swaps: readonly LoggedSwap[], scoreOf: ScoreOf): Map<Day, CountedProduct[]> {
  const firstDay = new Map<string, Day>();
  for (const scan of [...scans].sort((a, b) => a.at - b.at || a.id - b.id)) {
    const key = productKey(scan);
    if (!firstDay.has(key)) firstDay.set(key, localDay(scan.at, scan.offset));
  }
  const byDay = new Map<Day, CountedProduct[]>();
  for (const product of countWeek(scans, swaps, scoreOf)) {
    const day = firstDay.get(productKey(product.swappedFrom ?? product));
    if (day !== undefined) byDay.set(day, [...(byDay.get(day) ?? []), product]);
  }
  return byDay;
}

export function buildProgress(input: ProgressInput): Progress {
  const { scans, swaps, stackEvents, scoreOf, now, nowOffset } = input;
  const current = weekAt(now, nowOffset);

  const scansByWeek = new Map<Day, LoggedScan[]>();
  for (const s of scans) {
    const w = weekAt(s.at, s.offset);
    scansByWeek.set(w, [...(scansByWeek.get(w) ?? []), s]);
  }
  const swapsByWeek = new Map<Day, LoggedSwap[]>();
  for (const s of swaps) {
    const w = weekAt(s.at, s.offset);
    swapsByWeek.set(w, [...(swapsByWeek.get(w) ?? []), s]);
  }

  const starts = [
    ...scansByWeek.keys(),
    ...stackEvents.map((e) => weekAt(e.at, e.offset)),
    ...(input.installed ? [weekAt(input.installed.at, input.installed.offset)] : []),
  ].filter((w) => w <= current);
  const first = starts.length ? starts.reduce((a, b) => (a < b ? a : b)) : current;

  // Stack scores are the same products scored the same way, so score each product once.
  const cache = new Map<string, Scores | null>();
  const scored: ScoreOf = (ref) => {
    const key = productKey(ref);
    if (!cache.has(key)) cache.set(key, scoreOf(ref));
    return cache.get(key)!;
  };

  const weeks: WeekPoint[] = [];
  for (let start = first; start <= current; start = addDays(start, 7)) {
    const isCurrent = start === current;
    const products = countWeek(scansByWeek.get(start) ?? [], swapsByWeek.get(start) ?? [], scored);
    // The end of a past week is the last moment of its Saturday, on the calendar of each event.
    const stack = isCurrent
      ? stackAt(stackEvents, now)
      : stackAt(stackEvents.filter((e) => localDay(e.at, e.offset) <= addDays(start, 6)));
    const stackScores = stack.flatMap((item) => {
      const s = scored(item);
      return s ? [s] : [];
    });
    weeks.push({
      start,
      current: isCurrent,
      products,
      average: products.length ? averageOf(products.map((p) => p.scores)) : EMPTY_AVERAGE,
      stack: stackScores.length ? averageOf(stackScores) : EMPTY_AVERAGE,
    });
  }

  return { weeks, ticks: methodTicks(input.changes ?? [], scans, first, current) };
}

/**
 * A tick for each rules change that redrew history this phone had: a version that changed a
 * score, first used after the first scan. A version in use from the first scan redrew nothing.
 */
function methodTicks(changes: readonly MethodChange[], scans: readonly LoggedScan[], first: Day, current: Day): MethodTick[] {
  if (scans.length === 0) return [];
  const firstScan = Math.min(...scans.map((s) => s.at));
  return changes
    .filter((c) => c.scores.length > 0 && c.at > firstScan)
    .map((c) => {
      const day = localDay(c.at, c.offset);
      return { version: c.version, day, week: weekOf(day), scores: c.scores };
    })
    .filter((t) => t.week >= first && t.week <= current);
}

/**
 * The rules changes this phone went through, from the versions it used (oldest first) and the
 * rules' change log: each newer version after the first, with every score moved by the changes
 * since the version before it, so a phone that skipped a version still gets that version's ticks.
 */
export function methodChanges(
  seen: readonly { version: string; at: number; offset: number }[],
  changes: readonly RuleChange[],
): MethodChange[] {
  const out: MethodChange[] = [];
  let previous: string | null = null;
  for (const s of [...seen].sort((a, b) => a.at - b.at)) {
    if (previous !== null && !isNewerVersion(s.version, previous)) continue;
    if (previous !== null) {
      const since = previous;
      const moved = changes.filter((c) => isNewerVersion(c.version, since) && !isNewerVersion(c.version, s.version)).flatMap((c) => c.scores);
      out.push({ version: s.version, at: s.at, offset: s.offset, scores: SCORE_KINDS.filter((k) => moved.includes(k)) });
    }
    previous = s.version;
  }
  return out;
}

/** How many products a week's score of this kind averages. */
export function countFor(average: Average, kind: ScoreKind): number {
  return kind === 'clean' ? average.n : average.nGains;
}

export function valueFor(average: Average, kind: ScoreKind): number | null {
  return kind === 'clean' ? average.clean : average.gains;
}

/** A full week has at least 3 products with this score; fewer are drawn hollow. */
export function isFull(average: Average, kind: ScoreKind): boolean {
  return countFor(average, kind) >= FULL_WEEK;
}

/**
 * This week against last week, when both are full weeks: positive is up. Null otherwise, so a
 * thin week never says "down 12 from last week".
 */
export function weekChange(progress: Progress, kind: ScoreKind): number | null {
  const n = progress.weeks.length;
  if (n < 2) return null;
  const [last, now] = [progress.weeks[n - 2].average, progress.weeks[n - 1].average];
  if (!isFull(last, kind) || !isFull(now, kind)) return null;
  const a = valueFor(last, kind);
  const b = valueFor(now, kind);
  return a === null || b === null ? null : b - a;
}

export type ChartRange = 'recent' | 'all';

/**
 * The weeks the chart shows and how many week slots wide it is: the last 12 weeks or all of
 * them, never narrower than 4 slots, with the weeks drawn from the left.
 */
export function chartWeeks(progress: Progress, range: ChartRange): { weeks: WeekPoint[]; slots: number } {
  const weeks = range === 'recent' ? progress.weeks.slice(-RECENT_WEEKS) : progress.weeks;
  return { weeks, slots: Math.max(MIN_CHART_WEEKS, weeks.length) };
}

/** The ticks inside the weeks shown, for one score. */
export function ticksFor(progress: Progress, weeks: readonly WeekPoint[], kind: ScoreKind): MethodTick[] {
  if (weeks.length === 0) return [];
  const [from, to] = [weeks[0].start, weeks[weeks.length - 1].start];
  return progress.ticks.filter((t) => t.scores.includes(kind) && t.week >= from && t.week <= to);
}

/** Which week slot a week takes on a chart starting at `first`. */
export function slotOf(first: Day, week: Day): number {
  return weeksBetween(first, week);
}
