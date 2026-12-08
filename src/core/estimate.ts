/**
 * The estimate at the end of onboarding (approved M6 board 5), and the paywall's banner (6a).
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
 * - the facts: what changes on the labels at one serving of each a day, tied to the goals
 *   ("What are you after?"), each only when the label really gets better.
 *
 * Every line is about products ("a typical bar"), never the person's body, and never money.
 * Pure TypeScript with no React Native imports.
 */
import { catalogProduct, catalogSupplement, type Catalog, type CatalogEntry, type FoodEntry, type SwapCategory } from './catalog';
import type { AvoidList, CleanResult } from './clean';
import { GOALS, KINDS, type Goal, type Kind } from './onboarding';
import type { RuleGroup, Rules } from './rules';
import type { SafetyCard, SafetyCheck } from './safety';
import { mean } from './stack';
import { findFoodSwaps, findPreworkoutSwaps, type SwapPick, type Swaps } from './swaps';

export type EstimateFact = { goal: Goal | 'avoid' | 'other'; title: string; detail: string };

export type Estimate = {
  /** The stack's Clean average today, then after each swap. */
  path: number[];
  /** When each point is reached: today, then a week apart (ms, local midnight). */
  dates: number[];
  /** At most three, in the order shown. */
  facts: EstimateFact[];
  /** The paywall banner's second line, from the first fact. */
  chip: string;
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

const CATEGORY: Record<Kind, SwapCategory | null> = { powder: 'powder', bar: 'bar', shake: 'shake', preworkout: 'preworkout', other: null };

/** What a typical product of each kind is called in a line. */
const NOUN: Record<SwapCategory, string> = { powder: 'powder', bar: 'bar', shake: 'shake', preworkout: 'pre-workout' };
/** One serving of a food kind, for "a typical bar and scoop". */
const SERVING: Record<Exclude<SwapCategory, 'preworkout'>, string> = { powder: 'scoop', bar: 'bar', shake: 'shake' };
/** The order kinds are named in a line: "a typical bar and scoop". */
const SAY_ORDER: readonly SwapCategory[] = ['bar', 'powder', 'shake', 'preworkout'];

function inSayOrder<T extends { kind: SwapCategory }>(items: readonly T[]): T[] {
  return [...items].sort((a, b) => SAY_ORDER.indexOf(a.kind) - SAY_ORDER.indexOf(b.kind));
}

function servings(food: readonly { kind: SwapCategory }[]): string {
  return `A typical ${joinWords(inSayOrder(food).map((p) => SERVING[p.kind as keyof typeof SERVING]))}`;
}

function swapsFor(entry: CatalogEntry, catalog: Catalog, rules: Rules, today: Date, avoid: AvoidList): Swaps | null {
  return entry.category === 'preworkout'
    ? findPreworkoutSwaps(catalogSupplement(entry), catalog, rules, today, avoid)
    : findFoodSwaps(catalogProduct(entry), catalog, rules, today, avoid);
}

/**
 * For each kind picked that the catalog covers, in question order: the middle product by Clean
 * among those with a better swap, against its top swap. Kinds with no such product are left out.
 */
export function typicalSwaps(kinds: readonly Kind[], catalog: Catalog, rules: Rules, today: Date, avoid: AvoidList): TypicalSwap[] {
  const out: TypicalSwap[] = [];
  for (const kind of KINDS) {
    const category = CATEGORY[kind];
    if (!kinds.includes(kind) || category === null) continue;
    const candidates: TypicalSwap[] = [];
    for (const entry of catalog.products) {
      if (entry.category !== category) continue;
      const swaps = swapsFor(entry, catalog, rules, today, avoid);
      const top = swaps?.picks[0];
      const clean = swaps?.yours.clean?.yourScore;
      if (!swaps || !top || clean === undefined) continue;
      candidates.push({ kind: category, typical: entry, clean, swap: top, swaps });
    }
    if (candidates.length === 0) continue;
    candidates.sort((a, b) => a.clean - b.clean || a.typical.code.localeCompare(b.typical.code));
    out.push(candidates[Math.floor((candidates.length - 1) / 2)]);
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

/** Today at local midnight, then one week apart: `count` dates. */
export function estimateDates(today: Date, count: number): number[] {
  return Array.from({ length: count }, (_, i) => new Date(today.getFullYear(), today.getMonth(), today.getDate() + 7 * i).getTime());
}

// ---------------------------------------------------------------- words

const NUMBER_WORDS = ['No', 'One', 'Two', 'Three', 'Four', 'Five', 'Six', 'Seven', 'Eight', 'Nine'];

export function numberWord(n: number): string {
  return NUMBER_WORDS[n] ?? String(n);
}

/** "bar", "bar and scoop", "bar, scoop and shake". */
export function joinWords(words: readonly string[]): string {
  if (words.length <= 1) return words.join('');
  return `${words.slice(0, -1).join(', ')} and ${words[words.length - 1]}`;
}

/** A rule's name inside a sentence: lower case, except a proper name such as "Red No. 3". */
function inSentence(title: string): string {
  return /\bNo\. \d/.test(title) ? title : title.charAt(0).toLowerCase() + title.slice(1);
}

function names(titles: readonly string[]): string {
  return joinWords(titles.map((t, i) => (i === 0 ? t : inSentence(t))));
}

/** Rounded to a tenth, without a trailing ".0". */
function amount(n: number): string {
  return String(Math.round(n * 10) / 10);
}

// ---------------------------------------------------------------- facts

/** A fact and how much of the problem it fixes (0 to 1), for "Just the scores". */
type Candidate = EstimateFact & { size: number };

const isFood = (p: TypicalSwap): p is TypicalSwap & { kind: Exclude<SwapCategory, 'preworkout'>; typical: FoodEntry } => p.kind !== 'preworkout';

/** Look leaner: calories a day across the food kinds, and protein per calorie when it rises. */
function leanFact(food: readonly (TypicalSwap & { typical: FoodEntry })[]): Candidate | null {
  if (food.length === 0) return null;
  const sum = (f: (p: TypicalSwap & { typical: FoodEntry }) => number) => food.reduce((n, p) => n + f(p), 0);
  const kcal = [sum((p) => p.typical.label.kcal), sum((p) => (p.swap.entry as FoodEntry).label.kcal)];
  const protein = [sum((p) => p.typical.label.proteinG), sum((p) => (p.swap.entry as FoodEntry).label.proteinG)];
  const per100 = [Math.round((protein[0] / kcal[0]) * 1000) / 10, Math.round((protein[1] / kcal[1]) * 1000) / 10];
  const fewer = Math.round(kcal[0]) - Math.round(kcal[1]);
  const denser = per100[1] > per100[0];
  if (fewer > 0) {
    return {
      goal: 'lean',
      title: `${fewer} fewer calories a day`,
      detail: `${servings(food)}: ${Math.round(kcal[0])} becomes ${Math.round(kcal[1])}${denser ? ', with more protein per calorie' : ''}.`,
      size: fewer / kcal[0],
    };
  }
  if (denser) {
    return {
      goal: 'lean',
      title: 'More protein per calorie',
      detail: `${servings(food)}: ${amount(per100[0])} g of protein per 100 calories becomes ${amount(per100[1])} g.`,
      size: (per100[1] - per100[0]) / per100[0],
    };
  }
  return null;
}

/** Recover and build muscle: protein a day, only when it rises. */
function muscleFact(food: readonly (TypicalSwap & { typical: FoodEntry })[]): Candidate | null {
  if (food.length === 0) return null;
  const before = food.reduce((n, p) => n + p.typical.label.proteinG, 0);
  const after = food.reduce((n, p) => n + (p.swap.entry as FoodEntry).label.proteinG, 0);
  const more = Math.round((after - before) * 10) / 10;
  if (more <= 0) return null;
  return {
    goal: 'muscle',
    title: `${amount(more)} g more protein a day`,
    detail: `${servings(food)}: ${amount(before)} g becomes ${amount(after)} g.`,
    size: more / before,
  };
}

const check = (card: SafetyCard, id: SafetyCheck['id']) => card.checks.find((c) => c.id === id);

function caffeineText(c: SafetyCheck | undefined): string {
  const m = c?.meter;
  if (!m) return 'no caffeine listed';
  return m.unknown > 0 ? `at least ${m.mg} mg of caffeine` : `${m.mg} mg`;
}

/** More energy to train: the pre-workout's safety checks, caffeine and blends first. */
function energyFact(pre: TypicalSwap | undefined): Candidate | null {
  const before = pre?.swaps.yours.safety;
  const after = pre?.swap.safety;
  if (!before || !after || after.passed <= before.passed) return null;
  const size = (after.passed - before.passed) / Math.max(1, before.total - before.passed);
  const fixed = (id: SafetyCheck['id']) => check(before, id)?.status !== 'pass' && check(after, id)?.status === 'pass';
  const listed = fixed('blend');
  if (fixed('caffeine')) {
    return {
      goal: 'energy',
      title: 'Caffeine back in range',
      detail: `A typical pre-workout has ${caffeineText(check(before, 'caffeine'))}. Its swap has ${caffeineText(check(after, 'caffeine'))}${listed ? ', every dose listed' : ''}.`,
      size,
    };
  }
  if (listed) {
    return { goal: 'energy', title: 'Every dose listed', detail: 'A typical pre-workout hides doses in a proprietary blend. Its swap lists every one.', size };
  }
  return {
    goal: 'energy',
    title: 'More safety checks passed',
    detail: `A typical pre-workout passes ${before.passed} of ${before.total}. Its swap passes ${after.passed}.`,
    size,
  };
}

const deducts = (r: CleanResult | null | undefined, id: string) => !!r?.findings.some((f) => f.rule.id === id && f.status === 'deducts' && f.yourPoints > 0);

/** Clean flags (of the rules `counts` picks) on a typical product that its swap does not have. */
function flagsGone(pairs: readonly TypicalSwap[], rules: Rules, counts: (rule: Rules['clean']['rules'][number]) => boolean) {
  const gone: { title: string; kinds: SwapCategory[] }[] = [];
  let present = 0;
  for (const rule of rules.clean.rules) {
    if (!counts(rule)) continue;
    const kinds: SwapCategory[] = [];
    for (const p of pairs) {
      if (!deducts(p.swaps.yours.clean, rule.id)) continue;
      present++;
      if (!deducts(p.swap.clean, rule.id)) kinds.push(p.kind);
    }
    if (kinds.length > 0) gone.push({ title: rule.avoid?.title ?? rule.title, kinds });
  }
  if (gone.length === 0) return null;
  const kinds = SAY_ORDER.filter((k) => gone.some((g) => g.kinds.includes(k)));
  const plural = gone.length > 1 || /s$/.test(gone[0].title);
  const one = kinds.length === 1;
  const has = `A typical ${joinWords(kinds.map((k) => NOUN[k]))} ${one ? 'has' : 'have'} ${plural ? 'them' : 'it'}. ${one ? "Its swap doesn't" : "Their swaps don't"}.`;
  return { title: `${names(gone.map((g) => g.title))} gone`, has, size: gone.reduce((n, g) => n + g.kinds.length, 0) / present };
}

const FEEL_GROUPS: readonly RuleGroup[] = ['additives', 'sweeteners'];

/** Feel better: additives, dyes and sweeteners that go away, by name. */
function feelFact(pairs: readonly TypicalSwap[], rules: Rules): Candidate | null {
  const g = flagsGone(pairs, rules, (r) => FEEL_GROUPS.includes(r.group));
  return g && { goal: 'feel', title: g.title, detail: g.has, size: g.size };
}

/** The avoid list: picked ingredients that go away. */
function avoidFact(pairs: readonly TypicalSwap[], rules: Rules, avoid: AvoidList): Candidate | null {
  const g = flagsGone(pairs, rules, (r) => r.applies === 'opt-in' && avoid.picked.includes(r.id));
  return g && { goal: 'avoid', title: g.title, detail: `On your avoid list. ${g.has}`, size: g.size };
}

/** Where a fact goes when it is not one of the person's goals: in question order, the avoid list last. */
const RANK: Record<EstimateFact['goal'], number> = { feel: 0, lean: 1, energy: 2, muscle: 3, avoid: 4, other: 5 };

/**
 * Up to three facts: the person's goals in question order, then the avoid list, then anything
 * else that got better, biggest first. With no goal ("Just the scores"), the three biggest.
 */
export function estimateFacts(pairs: readonly TypicalSwap[], goals: readonly Goal[], rules: Rules, avoid: AvoidList): EstimateFact[] {
  const food = pairs.filter(isFood);
  const all = [
    feelFact(pairs, rules),
    leanFact(food),
    energyFact(pairs.find((p) => p.kind === 'preworkout')),
    muscleFact(food),
    avoidFact(pairs, rules, avoid),
  ].filter((c): c is Candidate => c !== null);
  const bySize = (a: Candidate, b: Candidate) => b.size - a.size || RANK[a.goal] - RANK[b.goal];
  let ordered: Candidate[];
  if (goals.length === 0) {
    ordered = [...all].sort(bySize);
  } else {
    const picked = GOALS.filter((g) => goals.includes(g)).flatMap((g) => all.filter((c) => c.goal === g));
    const listed = all.filter((c) => c.goal === 'avoid');
    const rest = all.filter((c) => !picked.includes(c) && !listed.includes(c)).sort(bySize);
    ordered = [...picked, ...listed, ...rest];
  }
  return ordered.slice(0, 3).map(({ goal, title, detail }) => ({ goal, title, detail }));
}

/** The paywall banner's second line: "An estimate: 80 fewer calories a day". */
export function estimateChip(facts: readonly EstimateFact[]): string {
  return facts.length > 0 ? `An estimate: ${inSentence(facts[0].title)}` : 'An estimate from the kinds you take';
}

/** The estimate from the typical pairs, or null when there is nothing to estimate. */
export function estimateFrom(pairs: readonly TypicalSwap[], goals: readonly Goal[], rules: Rules, avoid: AvoidList, today: Date): Estimate | null {
  if (pairs.length === 0) return null;
  const path = estimatePath(pairs);
  const facts = estimateFacts(pairs, goals, rules, avoid);
  return { path, dates: estimateDates(today, path.length), facts, chip: estimateChip(facts) };
}

export function buildEstimate(input: {
  kinds: readonly Kind[];
  goals: readonly Goal[];
  avoid: AvoidList;
  catalog: Catalog;
  rules: Rules;
  today: Date;
}): Estimate | null {
  const pairs = typicalSwaps(input.kinds, input.catalog, input.rules, input.today, input.avoid);
  return estimateFrom(pairs, input.goals, input.rules, input.avoid, input.today);
}

/** "Three swaps by Jan 4." from the path's length and its last date. */
export function swapsBy(estimate: Pick<Estimate, 'path' | 'dates'>, date: (ms: number) => string): string {
  const n = estimate.path.length - 1;
  return `${numberWord(n)} ${n === 1 ? 'swap' : 'swaps'} by ${date(estimate.dates[estimate.dates.length - 1])}.`;
}
