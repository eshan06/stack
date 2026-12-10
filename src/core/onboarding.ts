/**
 * The onboarding questions (approved commit-version boards 4 to 10, with onboarding v3's gender
 * and why), and what their answers drive. "How often do you train?" sizes the plan's numbers to training days. "How many labels a
 * week?" is the weekly target the person commits to; Home counts this week's labels toward it.
 * "What's in your stack?" picks kinds of product, the same kinds swaps compare; Home lists the
 * ones not in the stack yet as "Start your stack". "What's stopping you?" comes back on the plan,
 * each answer with what stack does about it. The avoid list is no longer asked here; it stays in
 * Profile. No answer rates the person: scores rate products only.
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
 * "What are you after?" (board 6): any of four goals, or none for "Just the scores".
 * Each goal only chooses which label facts the estimate puts first; none predicts a body change.
 */
export const GOALS = ['feel', 'lean', 'energy', 'muscle'] as const;
export type Goal = (typeof GOALS)[number];

export function isGoal(value: unknown): value is Goal {
  return typeof value === 'string' && (GOALS as readonly string[]).includes(value);
}

/**
 * "Which fits you?" (onboarding v3 board 3), the first question: male, female or prefer not to
 * say. It stays on the phone: never sent to the server, analytics or the backup. It only words
 * the plan's training row; nothing is predicted from it.
 */
export const GENDERS = ['male', 'female', 'unsaid'] as const;
export type Gender = (typeof GENDERS)[number];

export function isGender(value: unknown): value is Gender {
  return typeof value === 'string' && (GENDERS as readonly string[]).includes(value);
}

/**
 * "Why does it matter to you?" (onboarding v3 board 11), right after the goal: one of five. Like
 * the gender it stays on the phone. It comes back on Building, the plan and the result.
 */
export const WHYS = ['confident', 'event', 'health', 'perform', 'other'] as const;
export type Why = (typeof WHYS)[number];

export function isWhy(value: unknown): value is Why {
  return typeof value === 'string' && (WHYS as readonly string[]).includes(value);
}

/** "How often do you train?" (board 4): one of three, in workouts a week. */
export const WORKOUTS = ['low', 'mid', 'high'] as const;
export type Workouts = (typeof WORKOUTS)[number];

export function isWorkouts(value: unknown): value is Workouts {
  return typeof value === 'string' && (WORKOUTS as readonly string[]).includes(value);
}

/** The training days a week each answer counts as: 0 to 2 as 2, 3 to 5 as 4, 6 or more as 6. */
export const TRAINING_DAYS: Record<Workouts, number> = { low: 2, mid: 4, high: 6 };

/** Training days a year, at 52 weeks: the plan's numbers are per training day, times this. */
export function trainingDaysAYear(workouts: Workouts): number {
  return TRAINING_DAYS[workouts] * 52;
}

/** A per-training-day figure (one serving of each kind) over a year of the answer's training days, to the cent. */
export function perYear(perTrainingDay: number, workouts: Workouts): number {
  return Math.round(perTrainingDay * trainingDaysAYear(workouts) * 100) / 100;
}

/**
 * "How many labels a week?" (board 5): one of four, the labels a week the person means to read.
 * A number is a target Home counts this week's labels toward; "all" is every label they buy, with
 * no number to reach.
 */
export const WEEKLY_TARGETS = [3, 5, 10, 'all'] as const;
export type WeeklyTarget = (typeof WEEKLY_TARGETS)[number];

export function isWeeklyTarget(value: unknown): value is WeeklyTarget {
  return (WEEKLY_TARGETS as readonly unknown[]).includes(value);
}

/** "What's stopping you?" (board 8): any of five. */
export const BLOCKERS = ['labels', 'compare', 'price', 'trust', 'time'] as const;
export type Blocker = (typeof BLOCKERS)[number];

export function isBlocker(value: unknown): value is Blocker {
  return typeof value === 'string' && (BLOCKERS as readonly string[]).includes(value);
}

/**
 * Onboarding's screens, Welcome first and Save your progress last, in the approved onboarding v3
 * order (boards D02 to D17): the gender first, then the commit version's screens, with the why
 * right after the goal. Analytics names them so. Each shows with the step bar except Welcome and
 * Building.
 */
export const ONBOARDING_STEPS = [
  'welcome',
  'gender',
  'scan',
  'workouts',
  'weekly',
  'stopping',
  'take',
  'goal',
  'why',
  'long-term',
  'building',
  'plan',
  'result',
  'save',
] as const;
export type OnboardingStep = (typeof ONBOARDING_STEPS)[number];

/** The screens with the step bar, in order: the bar fills to a screen's place among them. */
export const BAR_STEPS: readonly OnboardingStep[] = ONBOARDING_STEPS.filter((s) => s !== 'welcome' && s !== 'building');

/** How full the step bar is on a screen, from 0 to 1: an equal share more on each screen that has it. */
export function barFill(step: OnboardingStep): number {
  const at = BAR_STEPS.indexOf(step);
  return at < 0 ? 0 : (at + 1) / BAR_STEPS.length;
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
