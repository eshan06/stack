/**
 * The Clean score: what else comes with the protein, 0 to 100.
 *
 * Products are scored on one of two tracks, by the rules in rules/rules.json ("clean"):
 * - Protein foods, with at least 5 g of protein per 100 kcal (and every supplement label),
 *   start at 100 and lose points per serving for added sugars, saturated fat and sodium by
 *   FDA's proposed package-front cut-offs. A label with no added-sugar line uses total sugars.
 * - Everyday foods, everything else, are scored per 100 g (100 mL for a drink) with the
 *   published Nutri-Score 2023 formula placed on 0 to 100 (nutriScore.ts). A record that lacks
 *   sugars, saturated fat or sodium per 100 g is scored on the rest, the missing ones counting
 *   for no points, and the result names them; one with no calories, or none of the three, is
 *   not scored.
 * On both tracks certain dyes and additives, and the non-nutritive sweetener class, then take
 * their points off. The method and its sources are in docs/methodology.md.
 *
 * Two scores come out:
 * - The standard score: the same for everyone, the one the method publishes.
 * - Your score: the standard score adjusted by your own avoid list, which lives only on
 *   your phone. Picking an opt-in rule (seed oils, erythritol...) takes its points off your
 *   score; switching off a switchable rule (sweeteners) gives them back.
 *
 * Pure TypeScript with no React Native imports, so the server can share it.
 */

import { fvlPercent, isRedMeatLed } from './foodKind';
import { bandFor, type ScoreBand } from './gains';
import { energyPoints, isDrink, nutriScorePoints, saltFromSodium, scoreFromPoints, type NutriPoints } from './nutriScore';
import { labelRound, type FoodKind, type Product } from './product';
import { cleanIngredients } from './proteinSources';
import type { CleanRule, CleanRules, EverydayRules, IngredientRule, LevelCutoff, MatchName, NutrientKey } from './rules';

/** The user's avoid list: opt-in rule ids picked, switchable rule ids switched off. */
export type AvoidList = { picked: string[]; switchedOff: string[] };

export const EMPTY_AVOID_LIST: AvoidList = { picked: [], switchedOff: [] };

export type Level = 'low' | 'medium' | 'high';

export type CleanFinding = {
  rule: CleanRule;
  /**
   * deducts: takes points off (in the standard score, your score or both).
   * info: matched an opt-in rule you have not picked; shown as a note, no points.
   * clear: checked and nothing found (or low).
   * unknown: the data needed to check it is missing.
   */
  status: 'deducts' | 'info' | 'clear' | 'unknown';
  /** Points this rule takes off the standard score. */
  standardPoints: number;
  /** Points this rule takes off your score. */
  yourPoints: number;
  /** For nutrient rules: the amount per serving and its level. */
  amount?: number;
  level?: Level;
  /** Added sugars only: the label has no added-sugar line, so total sugars were used. */
  totalSugars?: true;
  /** For ingredient rules: what was found, as named on screen, in label order. */
  found: string[];
};

/** Protein foods are scored per serving; everyday foods per 100 g or 100 mL. */
export type CleanTrack = 'protein' | 'everyday';

/** The four values an everyday food is scored on, per 100 g or 100 mL. */
export type EverydayNeed = 'kcal' | 'sugarsG' | 'satFatG' | 'sodiumMg';
export const EVERYDAY_NEEDS: readonly EverydayNeed[] = ['kcal', 'sugarsG', 'satFatG', 'sodiumMg'];
/**
 * The three of them a record can lack and still be scored, as long as it has calories and at
 * least one of them: a missing one counts for no points, so the real score could only be lower.
 */
export type EverydayPart = Exclude<EverydayNeed, 'kcal'>;
export const EVERYDAY_PARTS: readonly EverydayPart[] = ['sugarsG', 'satFatG', 'sodiumMg'];

/** How an everyday food scored, per 100 g or 100 mL. */
export type EverydayResult = {
  kind: FoodKind;
  /** Null when the record lacks it: named in `missing`, and counted for no points. */
  per100: {
    kcal: number;
    sugarsG: number | null;
    satFatG: number | null;
    /** Total fat, when on record: the formula reads it for fats, oils, nuts and seeds. */
    fatG: number | null;
    sodiumMg: number | null;
    saltG: number | null;
    fiberG: number;
    proteinG: number;
    /** Fruit, vegetables and legumes, percent. */
    fvlPct: number;
  };
  points: NutriPoints;
  /** The formula's points on the 0 to 100 scale, before the ingredient rules. */
  base: number;
  /** Low, medium or high, as the result names them; null for a value the record lacks. */
  levels: { kcal: Level; sugarsG: Level | null; satFatG: Level | null; saltG: Level | null };
  /** Sugars, saturated fat or sodium the record lacks, in that order: the real score could be lower. */
  missing: EverydayPart[];
};

export type CleanResult = {
  track: CleanTrack;
  /** Everyday foods only: the formula's working. */
  everyday: EverydayResult | null;
  /** The standard score, the same for everyone. */
  score: number;
  band: ScoreBand;
  /** Your score, with your avoid list applied. Equal to score when the list changes nothing. */
  yourScore: number;
  yourBand: ScoreBand;
  /**
   * Every rule that applies, in rules order, with what it found. Everyday foods have no
   * nutrient rules: the formula covers sugars, saturated fat and sodium.
   */
  findings: CleanFinding[];
  /** Label data the score needed but did not have. */
  gaps: ('ingredients' | NutrientKey)[];
};

export type CleanUnscorable =
  | { unscorable: 'no-label-data' }
  /** An everyday food whose record lacks calories, or all of sugars, saturated fat and sodium, per 100 g: these. */
  | { unscorable: 'missing-data'; missing: EverydayNeed[] };

/**
 * A product, or a supplement label. A supplement label has no calories or protein to place it,
 * and is scored as a protein food.
 */
export type CleanInput = Pick<Product, 'addedSugarG' | 'satFatG' | 'sodiumMg' | 'sugarAlcoholG' | 'ingredients'> &
  Partial<Pick<Product, 'proteinG' | 'kcal' | 'servingG' | 'per100g' | 'kind'>>;

/** Words that join several oils into one phrase: "sunflower and/or safflower oil". */
const OIL_WORD = /\boils?\b/;

/**
 * Normalizes an ingredient list for matching: lower case, allergen notes removed, and
 * colour names written one way, so "FD&C Red No. 40", "Red #40" and "red 40 lake" all
 * read "red 40".
 */
export function matchText(ingredients: string): string {
  return cleanIngredients(ingredients)
    .replace(/\bfd ?& ?c\s+/g, '')
    .replace(/\b(red|yellow|blue|green)\s*(?:no\.?|#)\s*(\d+)/g, '$1 $2');
}

function escape(term: string): string {
  return term.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function firstIndex(text: string, terms: string[]): number {
  let best = -1;
  for (const term of terms) {
    const m = new RegExp(`(?<![a-z0-9])${escape(term)}(?![a-z0-9])`).exec(text);
    if (m && (best === -1 || m.index < best)) best = m.index;
  }
  return best;
}

/**
 * The parts of an ingredient list that talk about an oil: the words before "oil" in the
 * same list item ("high oleic sunflower and/or safflower oil"), and what is in brackets
 * after it ("vegetable oil (canola, soybean)"). Each comes with its position.
 */
function oilContexts(text: string): { text: string; index: number }[] {
  const contexts: { text: string; index: number }[] = [];
  const separators = /[,;()[\]{}:.]/;
  for (const m of text.matchAll(/\boils?\b/g)) {
    const at = m.index ?? 0;
    let start = at;
    while (start > 0 && !separators.test(text[start - 1])) start--;
    contexts.push({ text: text.slice(start, at), index: start });
    const after = text.slice(at + m[0].length);
    const bracket = /^\s*(?:blend\s*)?[([]([^)\]]*)[)\]]/.exec(after);
    if (bracket) contexts.push({ text: bracket[1], index: at + m[0].length });
  }
  return contexts;
}

/** Where a name first appears, or -1. */
function findName(text: string, name: MatchName, oils: { text: string; index: number }[]): number {
  const anywhere = firstIndex(text, name.terms);
  if (anywhere !== -1 || !name.inOil) return anywhere;
  for (const ctx of oils) {
    const i = firstIndex(ctx.text, name.inOil);
    if (i !== -1) return ctx.index + i;
  }
  return -1;
}

/** The names of an ingredient rule found in the list, in label order. */
export function matchIngredientRule(rule: IngredientRule, ingredients: string): string[] {
  const text = matchText(ingredients);
  const oils = rule.match.names.some((n) => n.inOil) && OIL_WORD.test(text) ? oilContexts(text) : [];
  return rule.match.names
    .map((name) => ({ name: name.name, index: findName(text, name, oils) }))
    .filter((m) => m.index !== -1)
    .sort((a, b) => a.index - b.index)
    .map((m) => m.name);
}

/** Low, medium or high against FDA's proposed package-front cut-offs. */
export function levelFor(amount: number, lowMax: number, highMin: number): Level {
  if (amount <= lowMax) return 'low';
  if (amount >= highMin) return 'high';
  return 'medium';
}

/** Whether a rule counts in the standard score and in your score. */
function counts(rule: CleanRule, avoid: AvoidList): { standard: boolean; yours: boolean } {
  switch (rule.applies) {
    case 'always':
      return { standard: true, yours: true };
    case 'switchable':
      return { standard: true, yours: !avoid.switchedOff.includes(rule.id) };
    case 'opt-in':
      return { standard: false, yours: avoid.picked.includes(rule.id) };
  }
}

/** Which track a product is scored on. */
export function cleanTrack(input: CleanInput, rules: Pick<CleanRules, 'everyday'>): CleanTrack {
  const { proteinG, kcal } = input;
  if (proteinG === undefined || kcal === undefined) return 'protein';
  return proteinG > 0 && kcal > 0 && (100 * proteinG) / kcal >= rules.everyday.proteinFoodAt ? 'protein' : 'everyday';
}

/** Total sugars in one serving, as a label would print them, when the record has them. */
function sugarsPerServing(input: CleanInput): number | null {
  const per100 = input.per100g?.sugarsG ?? null;
  const serving = input.servingG ?? null;
  if (per100 === null || serving === null || serving <= 0) return null;
  return labelRound.grams((per100 * serving) / 100);
}

function judge(rule: CleanRule, input: CleanInput, avoid: AvoidList): CleanFinding {
  const { standard, yours } = counts(rule, avoid);
  const finding = (status: CleanFinding['status'], points: number, extra: Partial<CleanFinding> = {}): CleanFinding => ({
    rule,
    status,
    standardPoints: standard ? points : 0,
    yourPoints: yours ? points : 0,
    found: [],
    ...extra,
  });

  if (rule.kind === 'nutrient') {
    let amount = input[rule.nutrient];
    let extra: Partial<CleanFinding> = {};
    if (amount === null && rule.nutrient === 'addedSugarG') {
      // No added-sugar line: total sugars are the most the label can hold, never less.
      amount = sugarsPerServing(input);
      if (amount !== null) extra = { totalSugars: true };
    }
    if (amount === null) return finding('unknown', 0);
    const level = levelFor(amount, rule.lowMax, rule.highMin);
    const points = level === 'low' ? 0 : rule.points[level];
    return finding(points > 0 && (standard || yours) ? 'deducts' : 'clear', points, { amount, level, ...extra });
  }

  let matched: boolean;
  let extra: Partial<CleanFinding> = {};
  if (rule.kind === 'nutrient-min') {
    const amount = input[rule.nutrient];
    // A voluntary label line: a missing value means none declared, not a data gap.
    matched = amount !== null && amount >= rule.min;
    if (amount !== null) extra = { amount };
  } else {
    if (input.ingredients === null) return finding('unknown', 0);
    const found = matchIngredientRule(rule, input.ingredients);
    matched = found.length > 0;
    extra = { found };
  }
  if (!matched) return finding('clear', 0, extra);
  if (standard || yours) return finding('deducts', rule.points, extra);
  return finding(rule.infoAlways ? 'info' : 'clear', rule.points, extra);
}

/** Low at the cut-off or less, high above it. */
function cutoffLevel(value: number, cut: LevelCutoff): Level {
  if (value <= cut.low) return 'low';
  return value > cut.high ? 'high' : 'medium';
}

/**
 * The words the result shows: sugars, saturated fat and salt by the UK front-of-pack cut-offs
 * per 100 g or 100 mL, and high too when a big serving holds more than the portion cut-off;
 * calories by the formula's energy points.
 */
export function everydayLevels(
  per100: Pick<EverydayResult['per100'], 'kcal' | 'sugarsG' | 'satFatG' | 'saltG'>,
  kind: FoodKind,
  servingG: number | null,
  rules: EverydayRules,
): EverydayResult['levels'] {
  const cut = isDrink(kind) ? rules.levels.beverage : rules.levels.food;
  const big = servingG !== null && servingG > cut.portion.above;
  const level = (key: 'sugarsG' | 'satFatG' | 'saltG'): Level | null => {
    const value = per100[key];
    if (value === null) return null;
    const base = cutoffLevel(value, cut[key]);
    return big && (value * servingG!) / 100 > cut.portion[key] ? 'high' : base;
  };
  return {
    kcal: cutoffLevel(energyPoints(per100.kcal, kind, rules.nutriScore), rules.levels.energyPoints),
    sugarsG: level('sugarsG'),
    satFatG: level('satFatG'),
    saltG: level('saltG'),
  };
}

/**
 * The values an everyday food is scored on, per 100 g or 100 mL. A record with no fat has no
 * saturated fat, and one with no carbohydrate no sugars; fiber, protein and fruit default to
 * none, which can only lower the score. Sugars, saturated fat and sodium can be missing (null,
 * and listed) as long as calories and one of the three are there; otherwise it is not scored.
 */
function everydayValues(
  input: CleanInput,
): { values: Omit<EverydayResult['per100'], 'saltG' | 'fvlPct'> & { kcal: number }; missing: EverydayPart[] } | { unscorable: EverydayNeed[] } {
  const p = input.per100g ?? null;
  const values = {
    kcal: p?.kcal ?? null,
    sugarsG: p?.sugarsG ?? (p?.carbsG === 0 ? 0 : null),
    satFatG: p?.satFatG ?? (p?.fatG === 0 ? 0 : null),
    sodiumMg: p?.sodiumMg ?? null,
  };
  const missing = EVERYDAY_PARTS.filter((k) => values[k] === null);
  if (values.kcal === null || missing.length === EVERYDAY_PARTS.length) return { unscorable: EVERYDAY_NEEDS.filter((k) => values[k] === null) };
  const serving = input.servingG ?? null;
  const proteinFromServing = serving !== null && serving > 0 && input.proteinG !== undefined ? (input.proteinG * 100) / serving : 0;
  return {
    values: {
      kcal: values.kcal,
      sugarsG: values.sugarsG,
      satFatG: values.satFatG,
      sodiumMg: values.sodiumMg,
      fatG: p?.fatG ?? null,
      fiberG: p?.fiberG ?? 0,
      proteinG: p?.proteinG ?? proteinFromServing,
    },
    missing,
  };
}

/** Sums the points the findings take off, and makes the result. */
function result(
  rules: CleanRules,
  input: CleanInput,
  track: CleanTrack,
  everyday: EverydayResult | null,
  findings: CleanFinding[],
  gaps: CleanResult['gaps'],
): CleanResult {
  const start = everyday ? everyday.base : rules.start;
  const total = (key: 'standardPoints' | 'yourPoints') =>
    findings.reduce((sum, f) => sum + (f.status === 'deducts' ? f[key] : 0), 0);
  const clamp = (points: number) => Math.max(rules.floor, Math.min(100, start - points));
  const score = clamp(total('standardPoints'));
  const yourScore = clamp(total('yourPoints'));
  if (input.ingredients === null && !gaps.includes('ingredients')) gaps.unshift('ingredients');
  return { track, everyday, score, band: bandFor(score), yourScore, yourBand: bandFor(yourScore), findings, gaps };
}

function computeEveryday(input: CleanInput, rules: CleanRules, avoid: AvoidList): CleanResult | CleanUnscorable {
  const got = everydayValues(input);
  if ('unscorable' in got) return { unscorable: 'missing-data', missing: got.unscorable };
  const { values, missing } = got;
  const kind: FoodKind = input.kind ?? 'food';
  const e = rules.everyday;

  const findings = rules.rules.filter((r) => r.kind !== 'nutrient').map((rule) => judge(rule, input, avoid));
  // A drink's sweeteners count in the formula too, whatever the avoid list says.
  const sweeteners = findings.some((f) => f.rule.group === 'sweeteners' && f.found.length > 0);
  const fvlPct = fvlPercent(input.ingredients);
  const points = nutriScorePoints({ ...values, fvlPct, sweeteners, redMeat: isRedMeatLed(input.ingredients) }, kind, e.nutriScore);
  const per100 = {
    kcal: values.kcal,
    sugarsG: values.sugarsG,
    satFatG: values.satFatG,
    fatG: values.fatG,
    sodiumMg: values.sodiumMg,
    saltG: values.sodiumMg === null ? null : saltFromSodium(values.sodiumMg),
    fiberG: values.fiberG,
    proteinG: values.proteinG,
    fvlPct,
  };
  const everyday: EverydayResult = {
    kind,
    per100,
    points,
    base: scoreFromPoints(points.total, kind, e.toScore),
    levels: everydayLevels(per100, kind, input.servingG ?? null, e),
    missing,
  };
  return result(rules, input, 'everyday', everyday, findings, []);
}

/**
 * Scores a product. On the protein track nutrient amounts are per serving as the label prints
 * them: a missing amount takes nothing off and is listed in `gaps`, and a product with no
 * ingredient list and none of the nutrients cannot be scored. On the everyday track a product
 * missing calories per 100 g, or all of sugars, saturated fat and sodium, cannot be scored; one
 * missing some of those three is scored without them (`everyday.missing`).
 */
export function computeClean(input: CleanInput, rules: CleanRules, avoid: AvoidList = EMPTY_AVOID_LIST): CleanResult | CleanUnscorable {
  if (cleanTrack(input, rules) === 'everyday') return computeEveryday(input, rules, avoid);

  const nutrientRules = rules.rules.filter((r) => r.kind === 'nutrient');
  const findings = rules.rules.map((rule) => judge(rule, input, avoid));
  const known = (key: NutrientKey) => findings.some((f) => f.rule.kind === 'nutrient' && f.rule.nutrient === key && f.status !== 'unknown');
  if (input.ingredients === null && nutrientRules.every((r) => !known(r.nutrient))) {
    return { unscorable: 'no-label-data' };
  }

  const gaps: CleanResult['gaps'] = [];
  for (const r of nutrientRules) if (!known(r.nutrient) && !gaps.includes(r.nutrient)) gaps.push(r.nutrient);
  return result(rules, input, 'protein', null, findings, gaps);
}

/** Findings that take points off your score, biggest first, then in rules order. */
export function deductions(result: CleanResult): CleanFinding[] {
  return result.findings
    .filter((f) => f.status === 'deducts' && f.yourPoints > 0)
    .sort((a, b) => b.yourPoints - a.yourPoints);
}

/**
 * True for an everyday food scored without some of its sugars, saturated fat or sodium. Its score
 * can only be better than its label would make it, so it is never offered as a swap.
 */
export function isPartlyLabeled(result: CleanResult): boolean {
  return (result.everyday?.missing.length ?? 0) > 0;
}

/** True when your avoid list changes this product's score. */
export function isPersonal(result: CleanResult): boolean {
  return result.yourScore !== result.score;
}
