/**
 * The onboarding questions (approved M6 boards 3, 4 and 4b), and what their answers drive.
 * "What's in your stack?" picks kinds of product, the same kinds swaps compare; Home lists the
 * ones not in the stack yet as "Start your stack". "Anything you avoid?" sets the avoid list.
 * No answer rates the person: scores rate products only.
 */
import { isPreworkout, type SwapRules } from './catalog';
import type { Product } from './product';
import type { SupplementLabel } from './supplement';
import { swapCategoryFor } from './swaps';

export const KINDS = ['powder', 'bar', 'shake', 'preworkout', 'other'] as const;
export type Kind = (typeof KINDS)[number];

export function isKind(value: unknown): value is Kind {
  return typeof value === 'string' && (KINDS as readonly string[]).includes(value);
}

/**
 * "What are you after?" (approved M6 board 4b): any of four goals, or none for "Just the scores".
 * Each goal only chooses which label facts the estimate puts first; none predicts a body change.
 */
export const GOALS = ['feel', 'lean', 'energy', 'muscle'] as const;
export type Goal = (typeof GOALS)[number];

export function isGoal(value: unknown): value is Goal {
  return typeof value === 'string' && (GOALS as readonly string[]).includes(value);
}

/** The kind a stack product counts as, or null for a food that is none of them. */
export function kindOf(
  item: { mode: 'food'; data: Pick<Product, 'category' | 'name' | 'servingLabel'> } | { mode: 'supplement'; data: Pick<SupplementLabel, 'rows'> },
  rules: Pick<SwapRules, 'preworkoutTerms'>,
): Kind | null {
  if (item.mode === 'food') return swapCategoryFor(item.data);
  return isPreworkout(item.data, rules) ? 'preworkout' : 'other';
}

/** Food kinds scan in Food mode; pre-workouts and other supplements in Supplement mode. */
export function scanModeFor(kind: Kind): 'food' | 'supplement' {
  return kind === 'preworkout' || kind === 'other' ? 'supplement' : 'food';
}

/** "Start your stack": the picked kinds in question order, each ticked once one is in the stack. */
export function startList(picked: readonly Kind[], inStack: ReadonlySet<Kind>): { kind: Kind; done: boolean }[] {
  return KINDS.filter((k) => picked.includes(k)).map((kind) => ({ kind, done: inStack.has(kind) }));
}

/** The list stays on Home until every kind picked is in the stack. */
export function showStartList(list: readonly { done: boolean }[]): boolean {
  return list.length > 0 && list.some((r) => !r.done);
}
