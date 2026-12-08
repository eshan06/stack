/**
 * Words for the stack, Home, Swaps, Progress and Scan history. Every number names what it
 * averages ("8 products averaged Clean 77"), and no number is ever called a health score: the
 * scores rate labels, not people (the progress design's wording rules).
 */
import type { CatalogEntry } from '../../core/catalog';
import type { Product } from '../../core/product';
import type { Average } from '../../core/stack';
import { swapCategoryFor } from '../../core/swaps';
import { clockTime, localDay, shortDate, addDays, weekdayName, type Day } from '../../core/weeks';
import type { SwatchForm } from '../../ui/Swatch';
import type { LoggedProduct, StackEntry } from '../../data/logView';

/** "1 product", "3 products". */
export function products(n: number): string {
  return `${n} product${n === 1 ? '' : 's'}`;
}

/** The package a product's swatch draws: a tub for powders and supplements, a can for shakes. */
export function formOf(product: Pick<LoggedProduct, 'mode' | 'row'>): SwatchForm {
  if (product.mode === 'supplement') return 'tub';
  const food = product.row.data as Product;
  if (food.category === 'powder') return 'tub';
  return swapCategoryFor(food) === 'shake' ? 'can' : 'wrapper';
}

export function entryForm(entry: Pick<CatalogEntry, 'category'>): SwatchForm {
  if (entry.category === 'bar') return 'wrapper';
  return entry.category === 'shake' ? 'can' : 'tub';
}

/** "Food" or "Supplement", the mode a product was scanned in. */
export function modeWord(product: Pick<LoggedProduct, 'mode'>): string {
  return product.mode === 'food' ? 'Food' : 'Supplement';
}

/** The stack card's one line, in the handoff's voice. */
export function stackLine(score: number, entries: readonly StackEntry[]): string {
  const best = Math.max(0, ...entries.map((e) => e.swap?.gain ?? 0));
  if (score < 80 && best > 0 && score + best >= 80) return 'One swap from great.';
  if (score >= 80) return 'Clean enough to keep.';
  if (best > 0) return 'A few swaps from great.';
  return score >= 50 ? 'Room to get cleaner.' : 'Not your daily stack.';
}

/** "Saturday, Dec 12". */
export function dateLine(day: Day): string {
  return `${weekdayName(day)}, ${shortDate(day)}`;
}

/** When a scan was made, as a row's second line says it: "8:15 AM", "Yesterday", "Thu". */
export function whenLine(at: number, offset: number, today: Day): string {
  const day = localDay(at, offset);
  if (day === today) return clockTime(at, offset);
  if (day === addDays(today, -1)) return 'Yesterday';
  return shortDate(day);
}

/** A day heading in Scan history: "TODAY", "YESTERDAY", "THURSDAY, DEC 10". */
export function dayHeading(day: Day, today: Day): string {
  if (day === today) return 'TODAY';
  if (day === addDays(today, -1)) return 'YESTERDAY';
  return `${weekdayName(day)}, ${shortDate(day)}`.toUpperCase();
}

/** "Stack score 93", or nothing when no product in the stack has a Clean score. */
export function stackScoreAside(avg: Pick<Average, 'clean'>): string | undefined {
  return avg.clean === null ? undefined : `Stack score ${avg.clean}`;
}

/** "Average of 5 products". */
export function averageLine(avg: Pick<Average, 'n'>): string {
  return `Average of ${products(avg.n)}`;
}

/**
 * Whether a stack score averages fewer products than the stack holds: true when some products
 * have a Clean score and some have none. Only then does a count beside the score say
 * "Average of N products"; otherwise it is the stack's size, as the approved boards word it.
 */
export function leavesSomeOut(avg: Pick<Average, 'n'>, stackSize: number): boolean {
  return avg.n > 0 && avg.n < stackSize;
}

/** Home's stack card label: "STACK SCORE · 4 PRODUCTS", or "STACK SCORE" when the count goes under the score. */
export function stackCardLabel(avg: Pick<Average, 'n' | 'clean'>, stackSize: number): string {
  return avg.clean === null || leavesSomeOut(avg, stackSize) ? 'STACK SCORE' : `STACK SCORE · ${products(stackSize).toUpperCase()}`;
}

/** The line under Home's stack score when it leaves products out: "Average of 3 products". */
export function stackCardNote(avg: Pick<Average, 'n'>, stackSize: number): string | null {
  return leavesSomeOut(avg, stackSize) ? averageLine(avg) : null;
}

/** Progress's stack header, Clean side: "Your stack is empty", "4 products in your stack", or "Average of 3 products". */
export function stackHeadLine(avg: Pick<Average, 'n'>, stackSize: number): string {
  if (stackSize === 0) return 'Your stack is empty';
  return leavesSomeOut(avg, stackSize) ? averageLine(avg) : `${products(stackSize)} in your stack`;
}

/**
 * The save toast's second line, with `after` the stack's average once saved and `stackSize` its
 * size: "Stack score 88 · 4 products"; "Stack score 88 · Average of 3 products" when the stack
 * holds products with no Clean score; "No Clean score yet" when the saved product has none.
 */
export function savedDetail(after: Average, savedHasClean: boolean, stackSize: number): string {
  if (!savedHasClean) return 'No Clean score yet';
  return `Stack score ${after.clean} · ${leavesSomeOut(after, stackSize) ? averageLine(after) : products(stackSize)}`;
}

/** Home's week line when no week average shows: scans with no Clean score are still scans. */
export function weekEmptyLine(scanned: boolean): string {
  return scanned ? 'No Clean score yet' : 'No scans yet';
}

/** How a day's ring on Home's week strip is drawn: coloured, solid grey (scans, none scored) or dashed (no scans). */
export function ringKind(average: Pick<Average, 'clean'> | null, scanned: boolean): 'scored' | 'unscored' | 'empty' {
  if (average && average.clean !== null) return 'scored';
  return scanned ? 'unscored' : 'empty';
}
