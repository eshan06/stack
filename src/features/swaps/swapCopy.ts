/**
 * Swaps wording, from the approved milestone 4 designs. Voice: dry, short, confident; never
 * a push. Pure functions, so they are tested without the screens.
 */
import { sourceShortName, type Candidate, type NoPricePick } from '../../core/candidates';
import type { CatalogEntry, LabelRef, ProteinForm, SwapCategory } from '../../core/catalog';
import type { CleanFinding, CleanResult } from '../../core/clean';
import type { GainsResult } from '../../core/gains';
import type { SafetyCard } from '../../core/safety';
import { NUTRITION_ROW, nutritionPoints, type DropRow, type SwapPick, type Swaps } from '../../core/swaps';
import { foundList, MINUS } from '../../ui/copy';

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

/** "Dec 7" for 2026-12-07. */
export function shortDate(date: string): string {
  const [, m, d] = date.split('-').map(Number);
  return `${MONTHS[m - 1]} ${d}`;
}

/** "Dec 7, 2026" for 2026-12-07. */
export function longDate(date: string): string {
  const [y] = date.split('-');
  return `${shortDate(date)}, ${y}`;
}

/** "Nov 2023" for 2023-11-16. */
export function monthYear(date: string): string {
  const [y, m] = date.split('-').map(Number);
  return `${MONTHS[m - 1]} ${y}`;
}

/** "$2.40". */
export function money(amount: number): string {
  return `$${amount.toFixed(2)}`;
}

const PLURAL: Record<SwapCategory, string> = { bar: 'bars', powder: 'powders', shake: 'shakes', preworkout: 'pre-workouts' };
const SINGULAR: Record<SwapCategory, string> = { bar: 'bar', powder: 'powder', shake: 'shake', preworkout: 'pre-workout' };

/** The Swaps screen's title: "Better bars". */
export function swapsTitle(category: SwapCategory): string {
  return `Better ${PLURAL[category]}`;
}

/** The result screens' second button, the same for every kind of product: it opens the swaps. */
export const FIND_BETTER = 'Find a better alternative';

/** "544 dairy bars checked", "9 pre-workouts checked". */
export function checkedLine(swaps: Pick<Swaps, 'category' | 'form'>, checked: number): string {
  return `${checked} ${kindWords(swaps, checked)} checked`;
}

/** "dairy powders", "plant bar", "pre-workouts". */
export function kindWords(swaps: Pick<Swaps, 'category' | 'form'>, count: number): string {
  const form = swaps.form ? `${FORM_WORD[swaps.form]} ` : '';
  return `${form}${count === 1 ? SINGULAR[swaps.category] : PLURAL[swaps.category]}`;
}

const FORM_WORD: Record<ProteinForm, string> = { dairy: 'dairy', plant: 'plant', other: 'other-protein' };

/** The unit word as a plural: "10 bars", "30 scoops". */
export function servingsText(count: number, unit: string): string {
  return `${count} ${count === 1 ? unit : `${unit}s`}`;
}

/** A pick as the swap screens show it, priced or not. */
export type ShownPick = {
  key: string;
  name: string;
  brand: string;
  clean: CleanResult;
  gains: GainsResult | null;
  safety: SafetyCard | null;
  /** Protein per serving; null for pre-workouts. */
  proteinG: number | null;
  priced: SwapPick | null;
  noPrice: NoPricePick | null;
};

export function shownPriced(pick: SwapPick): ShownPick {
  const e = pick.entry;
  return {
    key: e.code,
    name: pickName(e),
    brand: e.brand,
    clean: pick.clean,
    gains: pick.gains,
    safety: pick.safety,
    proteinG: e.category === 'preworkout' ? null : e.label.proteinG,
    priced: pick,
    noPrice: null,
  };
}

export function shownNoPrice(pick: NoPricePick): ShownPick {
  const c = pick.candidate;
  return {
    key: c.code,
    name: pickName(c),
    brand: c.brand,
    clean: pick.clean,
    gains: pick.gains,
    safety: pick.safety,
    proteinG: c.category === 'preworkout' ? null : (c.label as { proteinG: number }).proteinG,
    priced: null,
    noPrice: pick,
  };
}

/** The line under the swap card: protein first, then what the pick drops. */
export function swapVerdict(swaps: Swaps, pick: Pick<ShownPick, 'clean' | 'safety' | 'proteinG'>): string {
  const yours = swaps.yours.clean?.yourScore ?? null;
  const gained = yours === null ? 0 : pick.clean.yourScore - yours;
  const junk = gained >= 30 ? 'Way less junk.' : gained >= 15 ? 'Less junk.' : gained > 0 ? 'A little less junk.' : 'No more junk.';
  if (swaps.kind === 'preworkout') {
    const more = pick.safety!.passed - (swaps.yours.safety?.passed ?? 0);
    return `${more === 1 ? 'One more check' : `${more} more checks`} passed. ${junk}`;
  }
  const yourProtein = swaps.yours.proteinG;
  const theirs = pick.proteinG ?? 0;
  const diff = Math.round(Math.abs(theirs - (yourProtein ?? theirs)));
  const protein = yourProtein === null || diff < 2 ? 'Same protein.' : theirs > yourProtein ? `${diff} g more protein.` : `${diff} g less protein.`;
  return `${protein} ${junk}`;
}

/** "Gains 100", or "4 checks passed" for a pre-workout: the score beside Clean. */
export function secondScoreLine(pick: Pick<ShownPick, 'gains' | 'safety'>): string {
  return pick.gains ? `Gains ${pick.gains.score}` : `${pick.safety?.passed ?? 0} checks passed`;
}

/** "Clean 95 · Gains 100", or "Clean 95 · 4 checks passed" for a pre-workout. */
export function scoresLine(pick: Pick<ShownPick, 'clean' | 'gains' | 'safety'>): string {
  return `Clean ${pick.clean.yourScore} · ${secondScoreLine(pick)}`;
}

/** Under a no-price pick's name: "Dymatize · USDA, Nov 2023". */
export function noPriceSourceLine(c: Pick<Candidate, 'brand' | 'source' | 'labelDate'>): string {
  return `${c.brand ? `${c.brand} · ` : ''}${sourceShortName(c.source)}, ${monthYear(c.labelDate)}`;
}

/** "Label from USDA FoodData Central". */
export function labelSourceTitle(source: LabelRef): string {
  return source.kind === 'usda' ? 'Label from USDA FoodData Central' : 'Label from NIH DSLD';
}

// ------------------------------------------------------------------ order

export type SwapSort = 'cheapest' | 'cleanest' | 'protein' | 'safest';

/** The chips over the list. Cheapest first when a pick has a price; protein is for foods only. */
export function sortChoices(kind: Swaps['kind'], anyPriced: boolean): { id: SwapSort; label: string }[] {
  const cheapest = { id: 'cheapest' as const, label: kind === 'food' ? 'Cheapest per gram' : 'Cheapest per serving' };
  const rest =
    kind === 'food'
      ? [
          { id: 'cleanest' as const, label: 'Cleanest' },
          { id: 'protein' as const, label: 'Most protein' },
        ]
      : [
          { id: 'cleanest' as const, label: 'Cleanest' },
          { id: 'safest' as const, label: 'Most checks passed' },
        ];
  return anyPriced ? [cheapest, ...rest] : rest;
}

const byClean = (a: ShownPick, b: ShownPick) => b.clean.yourScore - a.clean.yourScore || (b.gains?.score ?? 0) - (a.gains?.score ?? 0);
const byProtein = (a: ShownPick, b: ShownPick) => (b.proteinG ?? 0) - (a.proteinG ?? 0);
const bySafety = (a: ShownPick, b: ShownPick) => (b.safety?.passed ?? 0) - (a.safety?.passed ?? 0);

/**
 * Picks in the chosen order. Cheapest keeps the engine's order: price for priced picks, Clean
 * then Gains for no-price ones. Ties keep the engine's order too.
 */
export function sortPicks(picks: ShownPick[], sort: SwapSort): ShownPick[] {
  const order = sort === 'cleanest' ? byClean : sort === 'protein' ? byProtein : sort === 'safest' ? bySafety : null;
  if (!order) return picks;
  return picks
    .map((p, i) => ({ p, i }))
    .sort((a, b) => order(a.p, b.p) || a.i - b.i)
    .map((x) => x.p);
}

/** "Price not tracked", or yours per gram when your product is in the catalog. */
export function yourPriceLine(swaps: Swaps): string {
  if (swaps.kind === 'food' && swaps.yours.perGram !== null) return `${money(swaps.yours.perGram)}/g protein`;
  if (swaps.kind === 'preworkout' && swaps.yours.perServing !== null) return `${money(swaps.yours.perServing)} a serving`;
  return 'Price not tracked';
}

/** "$0.12/g protein" or "$1.17 a scoop". */
export function pickPriceLine(pick: SwapPick): string {
  return pick.perGram !== null ? `${money(pick.perGram)}/g protein` : `${money(pick.perServing)} a ${pick.entry.price.unit}`;
}

/** A pick's name for rows and the swap card: the brand once, then the name. */
export function pickName(entry: Pick<CatalogEntry, 'brand' | 'name'>): string {
  if (!entry.brand) return entry.name;
  return entry.name.toLowerCase().startsWith(entry.brand.toLowerCase()) ? entry.name : `${entry.brand} ${entry.name}`;
}

// ------------------------------------------------------------------ what you drop

function finding(result: CleanResult, ruleId: string): CleanFinding | undefined {
  return result.findings.find((f) => f.rule.id === ruleId);
}

function amountText(value: number | undefined, unit: 'g' | 'mg'): string {
  if (value === undefined) return 'unknown';
  return unit === 'mg' ? `${Math.round(value)} mg` : `${Math.round(value * 10) / 10} g`;
}

/** The line under one "What you drop" row: amounts for nutrients, what was found for ingredients. */
export function dropDetail(row: DropRow, yours: CleanResult, pick: CleanResult): string {
  if (row.ruleId === NUTRITION_ROW) return `${MINUS}${nutritionPoints(yours)} in yours, ${MINUS}${nutritionPoints(pick)} in this one`;
  const a = finding(yours, row.ruleId);
  const b = finding(pick, row.ruleId);
  if (!a) return '';
  if (a.rule.kind === 'nutrient' || a.rule.kind === 'nutrient-min') {
    const unit = a.rule.nutrient === 'sodiumMg' ? 'mg' : 'g';
    return `${amountText(a.amount, unit)} in yours, ${amountText(b?.amount, unit)} in this one`;
  }
  const mine = a.status === 'deducts' ? a.found : [];
  const theirs = b?.status === 'deducts' ? b.found : [];
  if (mine.length && !theirs.length) {
    // A rule that names one ingredient (Red No. 3) needs no list; the approved copy says it plainly.
    if (a.rule.kind === 'ingredient' && a.rule.match.names.length === 1) return "Yours lists it. This one doesn't.";
    return `${shortList(mine)} in yours`;
  }
  if (!mine.length && theirs.length) return `${shortList(theirs)} in this one`;
  return `${shortList(mine)} in yours, ${shortList(theirs)} in this one`;
}

/** "Red 40, Yellow 5 and 3 more". */
function shortList(names: string[]): string {
  if (names.length <= 2) return foundList(names).replace(', ', ' and ');
  return `${foundList(names.slice(0, 2))} and ${names.length - 2} more`;
}

/** "+20" in sage, or "−5" when the pick loses more to a rule than yours. */
export function dropPoints(points: number): string {
  return points > 0 ? `+${points}` : `${MINUS}${Math.abs(points)}`;
}

/** Top three rows, then one "And N more" row with the rest, so the rows always add up. */
export function dropSummary(rows: DropRow[]): { shown: DropRow[]; rest: { titles: string; points: number; count: number } | null } {
  if (rows.length <= 3) return { shown: rows, rest: null };
  const rest = rows.slice(3);
  return {
    shown: rows.slice(0, 3),
    rest: { titles: rest.map((r) => r.title).join(', '), points: rest.reduce((s, r) => s + r.points, 0), count: rest.length },
  };
}

// ------------------------------------------------------------------ no better swap yet

/**
 * The two rows under "A swap has to beat", each with how many products clear it, from the
 * catalog and the label database together (`counts`).
 */
export function beatRows(
  swaps: Swaps,
  counts: { passClean: number; passSecond: number },
): { title: string; detail: string; count: number }[] {
  const { above, atLeast } = swaps.cleanToBeat;
  const thing = SINGULAR[swaps.category];
  const cleanRow =
    swaps.kind === 'preworkout'
      ? {
          title: above === null || above + 1 < atLeast ? `Clean of ${atLeast} or more` : `Clean of ${above + 1} or more`,
          detail: 'No more deductions than this one',
        }
      : above !== null && above >= atLeast
        ? { title: `Clean above ${above}`, detail: `Fewer deductions than this ${thing}` }
        : { title: `Clean of ${atLeast} or more`, detail: 'Never a bad score as the fix' };
  const second =
    swaps.kind === 'preworkout'
      ? { title: `More than ${swaps.yours.safety?.passed ?? 0} checks passed`, detail: 'And no banned stimulant' }
      : {
          title: `Gains of ${swaps.yours.gains?.score ?? 0}${(swaps.yours.gains?.score ?? 0) < 100 ? ' or more' : ''}`,
          detail: "Gains can't drop on a swap",
        };
  return [
    { ...cleanRow, count: counts.passClean },
    { ...second, count: counts.passSecond },
  ];
}

/** "473 do", "1 does", "None do". */
export function doCount(count: number): string {
  return count === 0 ? 'None do' : count === 1 ? '1 does' : `${count} do`;
}

/** A Buy button's text, and whether the short "Paid link" label must sit with it (paid links only). */
export function buyButton(paid: boolean, storeName?: string): { label: string; showPaidLabel: boolean } {
  return { label: storeName ? `Buy at ${storeName}` : 'Buy', showPaidLabel: paid };
}

/**
 * "Did you buy it?" after a swap's store opened: the question, what Yes does, and what the sheet
 * says once Yes counted a swap for a product that is not in the stack.
 */
export function boughtCopy(pickName: string, yourName: string, inStack: boolean): { title: string; body: string; counted: string } {
  return {
    title: `Did you buy ${pickName}?`,
    body: inStack
      ? `Yes swaps it into your stack in place of ${yourName}, so your stack score and this week move together.`
      : `Yes counts it this week in place of ${yourName}.`,
    counted: `This week counts ${pickName} in place of ${yourName}.`,
  };
}
