/**
 * The answers, said back: Building your stack's rows (approved onboarding v2 board 11), Your
 * plan is ready's rows (board 12) and the result's headline (board 13). Pure, so every answer's
 * wording is tested without a screen.
 */
import type { Estimate } from '../../core/estimate';
import { numberWord } from '../../core/estimate';
import { BLOCKERS, GOALS, perYear, trainingDaysAYear, type Blocker, type Goal, type Kind, type Workouts } from '../../core/onboarding';
import { PLACEHOLDERS } from '../../core/placeholders';
import { shortDate } from '../../core/plans';
import type { IconName } from '../../ui/Icon';
import { BLOCKER_COPY, GOAL_COPY, WORKOUT_COPY } from './parts';

export type Answers = { workouts: Workouts | null; goals: readonly Goal[]; blockers: readonly Blocker[]; kinds: readonly Kind[] };

/** A sentence's first letter up. */
const up = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);
const down = (s: string) => s.charAt(0).toLowerCase() + s.slice(1);

/** "a, b and c" */
function joinWords(words: readonly string[]): string {
  if (words.length <= 1) return words.join('');
  return `${words.slice(0, -1).join(', ')} and ${words[words.length - 1]}`;
}

/** The kinds as the plan names them, bars first: "Bars, powder and pre-workout". */
const KIND_NAME: Record<Kind, string> = { bar: 'bars', powder: 'powder', shake: 'shakes', preworkout: 'pre-workout', other: 'other supplements' };
const KIND_SAY_ORDER: readonly Kind[] = ['bar', 'powder', 'shake', 'preworkout', 'other'];

/** What a goal has flagged on every label (board 12). */
const GOAL_FLAG: Record<Goal, string> = { feel: 'additives', lean: 'sugar', energy: 'caffeine', muscle: 'protein' };
/** A goal as the plan says it back (board 12): "Look leaner, build muscle". */
const GOAL_SAID: Record<Goal, string> = { feel: 'feel better', lean: 'look leaner', energy: 'more energy', muscle: 'build muscle' };

const inOrder = <T extends string>(order: readonly T[], picked: readonly T[]) => order.filter((x) => picked.includes(x));

/** "$3.30" */
export const dollars = (n: number) => `$${n.toFixed(2)}`;

/** Whole dollars, thousands grouped by hand (no Intl on Hermes): "$1,030" */
export const dollarsAYear = (n: number) => `$${String(Math.round(n)).replace(/\B(?=(\d{3})+(?!\d))/g, ',')}`;

// ---------------------------------------------------------------- 11. Building your stack

/** `now` and `done` replace the detail while the row is being worked on and once it is ticked. */
export type BuildingRow = { key: string; title: string; detail: string; now?: string; done?: string };

/** One row per answer, then the swaps and the plan: the bar ticks each off in turn. */
export function buildingRows(a: Answers, catalogSize: number): BuildingRow[] {
  const rows: BuildingRow[] = [];
  if (a.workouts) {
    rows.push({ key: 'workouts', title: 'Training days', detail: `${WORKOUT_COPY[a.workouts].title}, ${trainingDaysAYear(a.workouts)} a year` });
  }
  const goals = inOrder(GOALS, a.goals);
  rows.push({ key: 'goals', title: 'Goals', detail: goals.length > 0 ? up(goals.map((g) => down(GOAL_COPY[g].title)).join(', ')) : 'Just the scores' });
  const blockers = inOrder(BLOCKERS, a.blockers);
  if (blockers.length > 0) {
    rows.push({ key: 'blockers', title: "What's stopping you", detail: up(blockers.map((b) => BLOCKER_COPY[b].short).join(', ')) });
  }
  rows.push({ key: 'swaps', title: 'Your swaps', detail: `Checking all ${catalogSize} products in the catalog` });
  rows.push({ key: 'plan', title: 'Your plan', detail: 'Up next', now: 'Putting it together', done: 'Ready' });
  return rows;
}

// ---------------------------------------------------------------- 12. Your plan is ready

export type PlanRow = { key: string; icon: IconName; color: 'good' | 'caution' | 'bad' | 'muted'; said: string; does: string };

const BLOCKER_TONE: Record<Blocker, PlanRow['color']> = { labels: 'muted', compare: 'good', price: 'bad', trust: 'caution', time: 'muted' };

/** "WHAT YOU TOLD ME, WHAT I'LL DO": each answer, with what stack does with it. */
export function planRows(a: Answers, estimate: Pick<Estimate, 'swaps' | 'saving'> | null): PlanRow[] {
  const rows: PlanRow[] = [];
  if (a.workouts) {
    rows.push({
      key: 'workouts',
      icon: 'dumbbell',
      color: 'good',
      said: WORKOUT_COPY[a.workouts].said,
      does: `Sized to ${trainingDaysAYear(a.workouts)} training days a year.`,
    });
  }
  const goals = inOrder(GOALS, a.goals);
  rows.push(
    goals.length > 0
      ? {
          key: 'goals',
          icon: 'target',
          color: 'caution',
          said: up(goals.map((g) => GOAL_SAID[g]).join(', ')),
          does: `${up(joinWords(goals.map((g) => GOAL_FLAG[g])))} flagged on every label.`,
        }
      : { key: 'goals', icon: 'target', color: 'caution', said: 'Just the scores', does: 'Every flag on every label, each with why.' },
  );
  const kinds = inOrder(KIND_SAY_ORDER, a.kinds);
  const swaps = estimate?.swaps.length ?? 0;
  rows.push(
    kinds.length === 0
      ? { key: 'kinds', icon: 'swaps', color: 'good', said: 'Nothing yet', does: "I'll start with your first scan." }
      : {
          key: 'kinds',
          icon: 'swaps',
          color: 'good',
          said: up(joinWords(kinds.map((k) => KIND_NAME[k]))),
          does:
            swaps === 0
              ? 'Scan each one and I line up its swaps.'
              : swaps === 1
                ? 'One swap lined up.'
                : `${numberWord(swaps)} swaps lined up, the biggest first.`,
        },
  );
  // A worry answered with a real number leads: "Clean stuff costs more" with what the swaps save.
  const saves = estimate !== null && estimate.saving >= 0.01;
  const blockers = inOrder(BLOCKERS, a.blockers);
  if (saves && blockers.includes('price')) blockers.sort((x, y) => Number(y === 'price') - Number(x === 'price'));
  for (const b of blockers) {
    const c = BLOCKER_COPY[b];
    rows.push({
      key: b,
      icon: c.icon,
      color: BLOCKER_TONE[b],
      said: c.title,
      does: b === 'price' && saves && a.workouts ? `Not these: ${dollarsAYear(perYear(estimate.saving, a.workouts))} less a year.` : c.answer,
    });
  }
  return rows;
}

// ---------------------------------------------------------------- 13. The result

/** The headline in three parts, the middle one in Sage, and the line under it. */
export type ResultText = { before: string; highlight: string; after: string; sub: string };

const MONTH_NAMES = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];

/** The target date for looking or feeling the part, a placeholder number of weeks from today: "March 8". */
export function targetDate(today: Date): string {
  const d = new Date(today.getFullYear(), today.getMonth(), today.getDate() + PLACEHOLDERS.resultTargetWeeks * 7);
  return `${MONTH_NAMES[d.getMonth()]} ${d.getDate()}`;
}

function swapCount(n: number, rest: string): string {
  return n === 1 ? `One swap, ${rest}` : `${numberWord(n)} swaps, ${rest}`;
}

/**
 * For the first goal picked, in list order, how they will look or feel by the target date. With
 * no goal, the stack's own Clean target and date, which are real. No grams, pounds or bodies.
 */
export function resultText(goals: readonly Goal[], estimate: Pick<Estimate, 'path' | 'dates' | 'swaps'> | null, today: Date): ResultText {
  const date = targetDate(today);
  const first = GOALS.find((g) => goals.includes(g));
  const n = estimate?.swaps.length ?? 0;
  const tail = ' is a realistic target.';
  switch (first) {
    case 'feel':
      return { before: 'Feeling ', highlight: `better day to day by ${date}`, after: tail, sub: 'Fewer additives, dyes and sweeteners in what you take.' };
    case 'lean':
      return {
        before: 'Looking ',
        highlight: `leaner by ${date}`,
        after: tail,
        sub: `Less added sugar, more protein per calorie.${n > 0 ? ` ${swapCount(n, 'not a diet.')}` : ''}`,
      };
    case 'energy':
      return { before: 'Training with ', highlight: `more energy by ${date}`, after: tail, sub: 'Pre-workouts that pass the safety checks, every dose listed.' };
    case 'muscle':
      return { before: 'Recovering and ', highlight: `building muscle by ${date}`, after: tail, sub: 'More protein, from better sources. Same routine, better labels.' };
    default:
      if (estimate && n > 0) {
        const clean = estimate.path[estimate.path.length - 1];
        const by = shortDate(estimate.dates[estimate.dates.length - 1]);
        return { before: 'A ', highlight: `Clean ${clean} stack by ${by}`, after: tail, sub: n === 1 ? 'One swap, lined up first.' : swapCount(n, 'the biggest first.') };
      }
      return { before: 'A ', highlight: `cleaner stack by ${date}`, after: tail, sub: 'One scan at a time, the biggest swap first.' };
  }
}
