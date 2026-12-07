/**
 * The saved stack and the averages built on it.
 *
 * The stack lives on the phone as a list of add and remove events, never as a stored list, so
 * the stack on any past day can be rebuilt and Progress can draw the stack score's history.
 * Every average names how many products it averages: a product with no Clean score (a label
 * with nothing to score) or no Gains score (a supplement) is left out of that average, not
 * counted as zero.
 */

export type Mode = 'food' | 'supplement';

/** A product as the scan log keys it: the same barcode can be a food and a supplement. */
export type ProductRef = { code: string; mode: Mode };

export function productKey(ref: ProductRef): string {
  return `${ref.mode}:${ref.code}`;
}

export type StackAction = 'add' | 'remove';

/** One stack change, with the phone's UTC offset when it was made (see weeks.ts). */
export type StackEvent = ProductRef & { id: number; action: StackAction; at: number; offset: number };

export type StackItem = ProductRef & { addedAt: number };

function inOrder<T extends { at: number; id: number }>(events: readonly T[]): T[] {
  return [...events].sort((a, b) => a.at - b.at || a.id - b.id);
}

/**
 * The stack after every event made at or before `until`, in the order the products were added.
 * Adding a product already in the stack and removing one that is not change nothing.
 */
export function stackAt(events: readonly StackEvent[], until: number = Infinity): StackItem[] {
  const items = new Map<string, StackItem>();
  for (const e of inOrder(events)) {
    if (e.at > until) break;
    const key = productKey(e);
    if (e.action === 'add') {
      if (!items.has(key)) items.set(key, { code: e.code, mode: e.mode, addedAt: e.at });
    } else {
      items.delete(key);
    }
  }
  return [...items.values()];
}

export function inStack(events: readonly StackEvent[], ref: ProductRef): boolean {
  const key = productKey(ref);
  return stackAt(events).some((item) => productKey(item) === key);
}

/** A product's two scores; null when it has none (Gains for a supplement). */
export type Scores = { clean: number | null; gains: number | null };

/** An average and how many products it is the average of. */
export type Average = { n: number; clean: number | null; nGains: number; gains: number | null };

export const EMPTY_AVERAGE: Average = { n: 0, clean: null, nGains: 0, gains: null };

/** The mean, rounded half up like every score; null for no values. */
export function mean(values: readonly number[]): number | null {
  if (values.length === 0) return null;
  return Math.round(values.reduce((sum, v) => sum + v, 0) / values.length);
}

/** The Clean average and the Gains average of some products, each over the products that have that score. */
export function averageOf(items: readonly Scores[]): Average {
  const cleans = items.flatMap((i) => (i.clean === null ? [] : [i.clean]));
  const gains = items.flatMap((i) => (i.gains === null ? [] : [i.gains]));
  return { n: cleans.length, clean: mean(cleans), nGains: gains.length, gains: mean(gains) };
}

/**
 * What swapping the product at `index` for `replacement` does to the stack's Clean average:
 * the new average minus the current one, both rounded as shown. Null when either has no score.
 */
export function swapGain(items: readonly Scores[], index: number, replacement: Scores): number | null {
  const before = averageOf(items).clean;
  const after = averageOf(items.map((item, i) => (i === index ? replacement : item))).clean;
  return before === null || after === null ? null : after - before;
}
