/**
 * The Clean score: what else comes with the protein, 0 to 100.
 *
 * Every product starts at 100 and loses points for what its label shows, by the rules in
 * rules/rules.json ("clean"): added sugars, saturated fat and sodium by FDA's proposed
 * package-front cut-offs, certain dyes and additives, and the non-nutritive sweetener class.
 * The method and its sources are in docs/methodology.md.
 *
 * Two scores come out:
 * - The standard score: the same for everyone, the one the method publishes.
 * - Your score: the standard score adjusted by your own avoid list, which lives only on
 *   your phone. Picking an opt-in rule (seed oils, erythritol...) takes its points off your
 *   score; switching off a switchable rule (sweeteners) gives them back.
 *
 * Pure TypeScript with no React Native imports, so the server can share it.
 */

import { bandFor, type ScoreBand } from './gains';
import type { Product } from './product';
import { cleanIngredients } from './proteinSources';
import type { CleanRule, CleanRules, IngredientRule, MatchName, NutrientKey } from './rules';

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
  /** For ingredient rules: what was found, as named on screen, in label order. */
  found: string[];
};

export type CleanResult = {
  /** The standard score, the same for everyone. */
  score: number;
  band: ScoreBand;
  /** Your score, with your avoid list applied. Equal to score when the list changes nothing. */
  yourScore: number;
  yourBand: ScoreBand;
  /** Every rule, in rules order, with what it found. */
  findings: CleanFinding[];
  /** Label data the score needed but did not have. */
  gaps: ('ingredients' | NutrientKey)[];
};

export type CleanUnscorable = { unscorable: 'no-label-data' };

export type CleanInput = Pick<Product, 'addedSugarG' | 'satFatG' | 'sodiumMg' | 'sugarAlcoholG' | 'ingredients'>;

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
    const amount = input[rule.nutrient];
    if (amount === null) return finding('unknown', 0);
    const level = levelFor(amount, rule.lowMax, rule.highMin);
    const points = level === 'low' ? 0 : rule.points[level];
    return finding(points > 0 && (standard || yours) ? 'deducts' : 'clear', points, { amount, level });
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

/**
 * Scores a product. Nutrient amounts are per serving as the label prints them. A missing
 * amount takes nothing off and is listed in `gaps`; a product with no ingredient list and
 * none of the nutrients cannot be scored.
 */
export function computeClean(input: CleanInput, rules: CleanRules, avoid: AvoidList = EMPTY_AVOID_LIST): CleanResult | CleanUnscorable {
  const nutrientRules = rules.rules.filter((r) => r.kind === 'nutrient');
  if (input.ingredients === null && nutrientRules.every((r) => input[r.nutrient] === null)) {
    return { unscorable: 'no-label-data' };
  }

  const findings = rules.rules.map((rule) => judge(rule, input, avoid));
  const total = (key: 'standardPoints' | 'yourPoints') =>
    findings.reduce((sum, f) => sum + (f.status === 'deducts' ? f[key] : 0), 0);
  const clamp = (points: number) => Math.max(rules.floor, Math.min(100, rules.start - points));
  const score = clamp(total('standardPoints'));
  const yourScore = clamp(total('yourPoints'));

  const gaps: CleanResult['gaps'] = [];
  if (input.ingredients === null) gaps.push('ingredients');
  for (const r of nutrientRules) if (input[r.nutrient] === null && !gaps.includes(r.nutrient)) gaps.push(r.nutrient);

  return { score, band: bandFor(score), yourScore, yourBand: bandFor(yourScore), findings, gaps };
}

/** Findings that take points off your score, biggest first, then in rules order. */
export function deductions(result: CleanResult): CleanFinding[] {
  return result.findings
    .filter((f) => f.status === 'deducts' && f.yourPoints > 0)
    .sort((a, b) => b.yourPoints - a.yourPoints);
}

/** True when your avoid list changes this product's score. */
export function isPersonal(result: CleanResult): boolean {
  return result.yourScore !== result.score;
}
