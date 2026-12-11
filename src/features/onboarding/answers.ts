/**
 * The answers, said back: the mascot's line on each question as a pick is made (approved
 * commit-version boards 4 to 10), Building your stack's rows (board 12), Your plan is ready's
 * rows (board 13) and the result (board 14). Pure, so every answer's wording is tested without a
 * screen.
 */
import type { SwapCategory } from '../../core/catalog';
import type { Estimate } from '../../core/estimate';
import { numberWord } from '../../core/estimate';
import {
  BLOCKERS,
  GENDERS,
  GOALS,
  KINDS,
  perYear,
  trainingDaysAYear,
  WEEKLY_TARGETS,
  WHYS,
  WORKOUTS,
  type Blocker,
  type Gender,
  type Goal,
  type Kind,
  type WeeklyTarget,
  type Why,
  type Workouts,
} from '../../core/onboarding';
import { PLACEHOLDERS } from '../../core/placeholders';
import { shortDate } from '../../core/plans';
import type { IconName } from '../../ui/Icon';
import { colors } from '../../ui/theme';
import { BLOCKER_COPY, GENDER_COPY, GOAL_COPY, WHY_COPY, WORKOUT_COPY } from './parts';

export type Answers = {
  workouts: Workouts | null;
  weekly: WeeklyTarget | null;
  goals: readonly Goal[];
  blockers: readonly Blocker[];
  kinds: readonly Kind[];
  gender: Gender | null;
  why: Why | null;
};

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

// ---------------------------------------------------------------- 4 to 10. The mascot says each pick back

/** The mascot's line in its speech bubble: the question, or the pick said back, and the line under it. */
export type Said = { head: string; body: string };

/** How far ahead the weekly target is counted when it is said back: its first four weeks. */
export const WEEKLY_AHEAD_WEEKS = 4;

/** The date a whole number of weeks after today, at the same local time. */
function weeksAfter(today: Date, weeks: number): number {
  return new Date(today.getFullYear(), today.getMonth(), today.getDate() + weeks * 7).getTime();
}

/** "Which fits you?" (onboarding v3 board 3), asked: what the answer is for, and that it stays here. */
export const GENDER_ASKING: Said = { head: 'Which fits you?', body: 'It only shapes how your plan reads. It never leaves this phone.' };

/** "Which fits you?" said back: the answer stays on the phone, and only words the plan. */
export function genderSaid(g: Gender): Said {
  if (g === 'unsaid') return { head: 'No problem.', body: 'Your plan works just the same without it.' };
  return { head: 'Got it.', body: 'It stays on this phone. I only use it to word your plan.' };
}

/** "Why does it matter to you?" (onboarding v3 board 11), asked. */
export const WHY_ASKING: Said = { head: 'Why does it matter to you?', body: "Pick the closest. I'll keep it front and center on your plan." };

const WHY_SAID: Record<Why, Said> = {
  confident: { head: 'Confidence, then.', body: 'Every swap is one less label to second-guess.' },
  event: { head: 'Something to aim for.', body: 'Your biggest swaps go first, so they count by then.' },
  health: { head: 'In it for the long run.', body: "I'll keep your stack clean week after week." },
  perform: { head: 'Better sessions, then.', body: "I'll check what fuels the work on every label." },
  other: { head: 'Fair enough.', body: "Your reason, your plan. I'll keep it simple." },
};

/** "Why does it matter to you?" said back. */
export function whySaid(w: Why): Said {
  return WHY_SAID[w];
}

/** "How often do you train?" (board 4), said back: "3 to 5 a week." */
export function workoutsSaid(w: Workouts): Said {
  return { head: `${WORKOUT_COPY[w].title}.`, body: `That's ${trainingDaysAYear(w)} training days a year. I'll size every number to them.` };
}

/** "How many labels a week?" (board 5), said back with what it adds up to in four weeks: "That's 20 by Jan 6." */
export function weeklySaid(t: WeeklyTarget, today: Date): Said {
  if (t === 'all') return { head: 'Every label you buy.', body: "No exceptions. I'll keep count on Home." };
  return {
    head: `${t} labels a week.`,
    body: `That's ${t * WEEKLY_AHEAD_WEEKS} by ${shortDate(weeksAfter(today, WEEKLY_AHEAD_WEEKS))}. I'll keep count on Home.`,
  };
}

/*
 * Every line said back is kept as short as the question on a small phone: the bubble keeps the
 * room of the longest line a question can say (Frame's Says), so a long one would leave room
 * empty under a short one. So past two worries, three kinds or two goals the picks are counted
 * rather than listed; each one still comes back on the plan.
 */

/** A worry, said back in a line short enough to pair with any other. */
const BLOCKER_SAID: Record<Blocker, string> = {
  labels: 'I read the labels.',
  compare: 'I compare them for you.',
  price: 'Every swap shows its price per serving.',
  trust: 'I read past the hype.',
  time: 'A scan takes a second.',
};

/** "What's stopping you?" (board 8), said back: "Labels and prices." Three or more are counted. */
export function blockersSaid(picked: readonly Blocker[]): Said | null {
  const list = inOrder(BLOCKERS, picked);
  if (list.length === 0) return null;
  if (list.length > 2) {
    const head = list.length === BLOCKERS.length ? 'All five.' : `${numberWord(list.length)} of them.`;
    return { head, body: 'Each comes back on your plan, with what I do about it.' };
  }
  return { head: `${up(joinWords(list.map((b) => BLOCKER_COPY[b].short)))}.`, body: list.map((b) => BLOCKER_SAID[b]).join(' ') };
}

/**
 * "What's in your stack?" (board 10), said back: "Bars, powder, pre-workout." Other supplements
 * are "others" in a list; four or more kinds, or three with others, are counted.
 */
export function kindsSaid(picked: readonly Kind[], nothing: boolean): Said | null {
  if (nothing) return { head: 'Nothing yet.', body: "Fine. I'll start with your first scan." };
  const list = inOrder(KIND_SAY_ORDER, picked);
  if (list.length === 0) return null;
  if (list.length === 1) return { head: `${up(KIND_NAME[list[0]])}.`, body: "I'll line up the best swap for it." };
  const body = "I'll line up a swap for each, the biggest first.";
  if (list.length > 3 || (list.length === 3 && list.includes('other'))) {
    return { head: list.length === KINDS.length ? 'All five kinds.' : `${numberWord(list.length)} kinds.`, body };
  }
  return { head: `${up(list.map((k) => (k === 'other' ? 'others' : KIND_NAME[k])).join(', '))}.`, body };
}

/** A goal as the mascot says it back: "Leaner, and more muscle." */
const GOAL_ECHO: Record<Goal, string> = { feel: 'feeling better', lean: 'leaner', energy: 'more energy', muscle: 'more muscle' };
/** What the mascot does on every label for a goal: flags what to avoid, checks what to look for. */
const GOAL_WATCH: Record<Goal, { verb: 'flag' | 'check'; what: string }> = {
  feel: { verb: 'flag', what: 'additives' },
  lean: { verb: 'flag', what: 'added sugar' },
  energy: { verb: 'check', what: 'caffeine' },
  muscle: { verb: 'check', what: 'protein' },
};

/**
 * "What are you after?" (board 6), said back: "Leaner, and more muscle." with what gets flagged
 * and checked. Three or more goals are counted.
 */
export function goalsSaid(picked: readonly Goal[], scoresOnly: boolean): Said | null {
  if (scoresOnly) return { head: 'Just the scores.', body: 'Every flag on every label, each with why.' };
  const list = inOrder(GOALS, picked);
  if (list.length === 0) return null;
  const names = list.map((g) => GOAL_ECHO[g]);
  const head =
    names.length === 1
      ? names[0]
      : names.length === 2
        ? `${names[0]}, and ${names[1]}`
        : names.length === GOALS.length
          ? 'all four'
          : `${numberWord(names.length)} goals`;
  const flags = list.filter((g) => GOAL_WATCH[g].verb === 'flag').map((g) => GOAL_WATCH[g].what);
  const checks = list.filter((g) => GOAL_WATCH[g].verb === 'check').map((g) => GOAL_WATCH[g].what);
  const parts = [...(flags.length > 0 ? [`flag ${joinWords(flags)}`] : []), ...(checks.length > 0 ? [`check the ${joinWords(checks)}`] : [])];
  const does = parts.length === 2 && (flags.length > 1 || checks.length > 1) ? parts.join(', and ') : parts.join(' and ');
  return { head: `${up(head)}.`, body: `I'll ${does} on every label.` };
}

/** Every choice of one or more of the options, each in the options' order. */
function everyChoice<T>(options: readonly T[]): T[][] {
  const out: T[][] = [];
  for (let mask = 1; mask < 1 << options.length; mask++) out.push(options.filter((_, i) => (mask >> i) & 1));
  return out;
}

/**
 * Every line the mascot can say back on a question, whatever is picked: its bubble keeps the room
 * of the tallest, so the answers stay put as picks change.
 */
export function everySaid(question: 'gender' | 'workouts' | 'weekly' | 'stopping' | 'take' | 'goal' | 'why', today: Date): Said[] {
  if (question === 'gender') return GENDERS.map(genderSaid);
  if (question === 'why') return WHYS.map(whySaid);
  const lines: (Said | null)[] =
    question === 'workouts'
      ? WORKOUTS.map(workoutsSaid)
      : question === 'weekly'
        ? WEEKLY_TARGETS.map((t) => weeklySaid(t, today))
        : question === 'stopping'
          ? everyChoice(BLOCKERS).map(blockersSaid)
          : question === 'take'
            ? [kindsSaid([], true), ...everyChoice(KINDS).map((k) => kindsSaid(k, false))]
            : [goalsSaid([], true), ...everyChoice(GOALS).map((g) => goalsSaid(g, false))];
  return lines.filter((l): l is Said => l !== null);
}

// ---------------------------------------------------------------- 12. Building your stack

/** `now` and `done` replace the detail while the row is being worked on and once it is ticked. */
export type BuildingRow = { key: string; title: string; detail: string; now?: string; done?: string };

/** One row per answer, then the swaps and the plan: the bar ticks each off in turn. */
export function buildingRows(a: Answers, catalogSize: number): BuildingRow[] {
  const rows: BuildingRow[] = [];
  if (a.workouts) {
    rows.push({ key: 'workouts', title: 'Training days', detail: `${WORKOUT_COPY[a.workouts].title}, ${trainingDaysAYear(a.workouts)} a year` });
  }
  if (a.weekly !== null) {
    rows.push({ key: 'weekly', title: 'Your week', detail: a.weekly === 'all' ? 'Every label, counted on Home' : `${a.weekly} labels, counted on Home` });
  }
  const goals = inOrder(GOALS, a.goals);
  rows.push({ key: 'goals', title: 'Goals', detail: goals.length > 0 ? up(goals.map((g) => down(GOAL_COPY[g].title)).join(', ')) : 'Just the scores' });
  const blockers = inOrder(BLOCKERS, a.blockers);
  if (blockers.length > 0) {
    rows.push({ key: 'blockers', title: "What's stopping you", detail: up(blockers.map((b) => BLOCKER_COPY[b].short).join(', ')) });
  }
  rows.push({ key: 'swaps', title: 'Your swaps', detail: `Checking all ${catalogSize} products in the catalog` });
  // The why comes back as what the plan is built for (onboarding v3 board 14).
  const built = a.why ? WHY_COPY[a.why].built : null;
  rows.push({ key: 'plan', title: 'Your plan', detail: 'Up next', now: 'Putting it together', done: built ?? 'Ready' });
  return rows;
}

// ---------------------------------------------------------------- 13. Your plan is ready

export type PlanRow = { key: string; icon: IconName; color: 'good' | 'caution' | 'bad' | 'muted'; said: string; does: string };

const BLOCKER_TONE: Record<Blocker, PlanRow['color']> = { labels: 'muted', compare: 'good', price: 'bad', trust: 'caution', time: 'muted' };

/**
 * The plan's hero (onboarding v3 board 15): the stack's Clean score today, a placeholder for a
 * typical product of each kind with a swap (PLACEHOLDERS.planBeforeClean), never above the real
 * estimate's own start, then the real score after every swap and its date. Null when nothing
 * picked has a swap.
 */
export function planTarget(estimate: Pick<Estimate, 'path' | 'dates' | 'swaps'> | null): { before: number; after: number; by: string; swaps: string } | null {
  if (!estimate || estimate.swaps.length === 0) return null;
  const made = estimate.swaps.map((s) => PLACEHOLDERS.planBeforeClean[s.kind]);
  const before = Math.min(Math.round(made.reduce((a, b) => a + b, 0) / made.length), estimate.path[0]);
  const n = estimate.swaps.length;
  return {
    before,
    after: estimate.path[estimate.path.length - 1],
    by: shortDate(estimate.dates[estimate.dates.length - 1]),
    swaps: n === 1 ? 'One swap, lined up first.' : `${numberWord(n)} swaps, the biggest first.`,
  };
}

/** One of each kind, as the long-term chart's caption names it. */
const ONE_KIND: Record<SwapCategory, string> = { bar: 'bar', powder: 'powder', shake: 'shake', preworkout: 'pre-workout' };

/**
 * "YOUR STACK'S CLEAN SCORE" on the long-term screen (approved App Store fixes board b01): the
 * stack's Clean score today, then after each swap, one a week. It starts where the plan's "Typical
 * today" does (planTarget, the beta placeholder the project owner kept), then follows the real estimate
 * after every swap. Null when nothing picked has a swap.
 */
export function longTermPath(estimate: Pick<Estimate, 'path' | 'dates' | 'swaps'> | null): { points: number[]; labels: string[]; caption: string } | null {
  const target = planTarget(estimate);
  if (!estimate || !target) return null;
  const kinds = KIND_SAY_ORDER.filter((k): k is SwapCategory => estimate.swaps.some((s) => s.kind === k)).map((k) => ONE_KIND[k]);
  const n = estimate.swaps.length;
  return {
    points: [target.before, ...estimate.path.slice(1)],
    labels: estimate.dates.map((d, i) => (i === 0 ? 'Today' : shortDate(d))),
    caption: `A typical ${joinWords(kinds)} today, then ${n === 1 ? 'its' : "each one's"} top swap.`,
  };
}

/** A row of "YOUR GOAL, IN YOUR WORDS": the pick's own tile, and what stack does about it. */
export type GoalRow = { key: string; icon: IconName; color: string; title: string; detail: string };

/**
 * "YOUR GOAL, IN YOUR WORDS" on the long-term screen (board b01): each goal picked, in the goal
 * question's order, with what stack checks or flags for it on every label, then the why. No
 * outcome is promised. "Just the scores" is its own row; a why of "Something else" is never said back.
 */
export function goalRows(goals: readonly Goal[], why: Why | null): GoalRow[] {
  const list = inOrder(GOALS, goals);
  const rows: GoalRow[] =
    list.length === 0
      ? [{ key: 'scores', icon: 'barcode', color: colors.muted, title: 'Just the scores', detail: 'Every flag on every label.' }]
      : list.map((g) => {
          const w = GOAL_WATCH[g];
          return { key: g, icon: GOAL_COPY[g].icon, color: GOAL_COPY[g].color, title: GOAL_COPY[g].title, detail: `I ${w.verb} ${w.verb === 'check' ? 'the ' : ''}${w.what} on every label.` };
        });
  const c = why ? WHY_COPY[why] : null;
  if (c && c.want !== null) rows.push({ key: 'why', icon: c.icon, color: c.color, title: c.title, detail: 'Why it matters to you.' });
  return rows;
}

/**
 * "WHAT YOU TOLD ME, WHAT I'LL DO": each answer, with what stack does with it. The weekly target
 * leads, with what it adds up to in its first four weeks. Onboarding v3 board 15 keeps it short:
 * what is in the stack shows only when the hero has no swaps to count, and of the worries only the
 * first, the one answered with a real number when there is one.
 */
export function planRows(a: Answers, estimate: Pick<Estimate, 'swaps' | 'saving'> | null, today: Date): PlanRow[] {
  const rows: PlanRow[] = [];
  if (a.weekly !== null) {
    rows.push(
      a.weekly === 'all'
        ? { key: 'weekly', icon: 'barcode', color: 'good', said: 'Every label I buy', does: 'Counted on Home, every one.' }
        : {
            key: 'weekly',
            icon: 'barcode',
            color: 'good',
            said: `${a.weekly} labels a week`,
            does: `Counted on Home. ${a.weekly * WEEKLY_AHEAD_WEEKS} by ${shortDate(weeksAfter(today, WEEKLY_AHEAD_WEEKS))}.`,
          },
    );
  }
  if (a.workouts) {
    // The gender words this row and nothing else: "Female, 3 to 5 workouts a week" (onboarding v3 board 15).
    const gender = a.gender ? GENDER_COPY[a.gender].said : null;
    const said = WORKOUT_COPY[a.workouts].said;
    rows.push({
      key: 'workouts',
      icon: 'dumbbell',
      color: 'good',
      said: gender ? `${gender}, ${said}` : said,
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
  if (swaps === 0)
    rows.push(
      kinds.length === 0
        ? { key: 'kinds', icon: 'swaps', color: 'good', said: 'Nothing yet', does: "I'll start with your first scan." }
        : { key: 'kinds', icon: 'swaps', color: 'good', said: up(joinWords(kinds.map((k) => KIND_NAME[k]))), does: 'Scan each one and I line up its swaps.' },
    );
  // A worry answered with a real number leads: "Clean stuff costs more" with what the swaps save.
  const saves = estimate !== null && estimate.saving >= 0.01;
  const blockers = inOrder(BLOCKERS, a.blockers);
  if (saves && blockers.includes('price')) blockers.sort((x, y) => Number(y === 'price') - Number(x === 'price'));
  for (const b of blockers.slice(0, 1)) {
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

/**
 * The plan's opening line (onboarding v3 board 15), the why said back: "You said you want to
 * **feel more confident**. Here's how I get you there." Null with no why, or Something else.
 */
export function planWhy(why: Why | null): { before: string; bold: string; after: string } | null {
  const want = why ? WHY_COPY[why].want : null;
  if (!want) return null;
  return { before: 'You said you want to ', bold: want, after: ". Here's how I get you there." };
}

// ---------------------------------------------------------------- 14. The result

/**
 * The goals in the order the result says them (onboarding v3 board 16): the most tangible first,
 * looking leaner, building muscle, more energy, and feeling better last.
 */
export const RESULT_ORDER: readonly Goal[] = ['lean', 'muscle', 'energy', 'feel'];

/** The headline in three parts, the middle one in Sage, and the line under it. */
export type ResultText = { before: string; highlight: string; after: string; sub: string };

const MONTH_NAMES = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];

/** The target date for looking or feeling the part, a placeholder number of weeks from today: "March 8". */
export function targetDate(today: Date): string {
  const d = new Date(today.getFullYear(), today.getMonth(), today.getDate() + PLACEHOLDERS.resultTargetWeeks * 7);
  return `${MONTH_NAMES[d.getMonth()]} ${d.getDate()}`;
}

/** How the result says a second goal, by the same date: "Building muscle by March 8, too". */
const SECOND: Record<Goal, string> = { lean: 'Looking leaner', muscle: 'Building muscle', energy: 'More energy to train', feel: 'Feeling better' };

/**
 * The second goal picked, in RESULT_ORDER, under the headline (onboarding v3 board 16), with its
 * own icon and line from "What are you after?". Null when one goal or none was picked.
 */
export function resultSecond(goals: readonly Goal[], today: Date): { icon: IconName; color: string; title: string; detail: string } | null {
  const second = RESULT_ORDER.filter((g) => goals.includes(g))[1];
  if (!second) return null;
  const c = GOAL_COPY[second];
  return { icon: c.icon, color: c.color, title: `${SECOND[second]} by ${targetDate(today)}, too`, detail: `${c.detail}.` };
}

function swapCount(n: number, rest: string): string {
  return n === 1 ? `One swap, ${rest}` : `${numberWord(n)} swaps, ${rest}`;
}

/**
 * For the first goal picked, most tangible first (RESULT_ORDER), how they will look or feel by the
 * target date. With no goal, the stack's own Clean target and date, which are real. No grams,
 * pounds or bodies.
 */
export function resultText(goals: readonly Goal[], estimate: Pick<Estimate, 'path' | 'dates' | 'swaps'> | null, today: Date): ResultText {
  const date = targetDate(today);
  const first = RESULT_ORDER.find((g) => goals.includes(g));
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
