/**
 * The stack score pane (approved board H08 and H09), opened by tapping Home's score card: what
 * each product does to the average, the swap that helps most, and the stack's own numbers read
 * from the labels it holds. Pure, so the tests work it out as the app does.
 *
 * Every number here is one the app already has: Clean and Gains scores, the added sugar line
 * each label prints, and the ingredient rules the Clean score checks.
 */
import { computeClean, type AvoidList, type CleanInput } from '../../core/clean';
import { isUnscorable } from '../../core/gains';
import type { Product } from '../../core/product';
import type { CleanRule, CleanRules } from '../../core/rules';
import { cleanInputFromSupplement, type SupplementLabel } from '../../core/supplement';
import type { StackEntry } from '../../data/logView';

/** FDA's Daily Value for added sugars: 50 g a day on a 2,000 calorie diet (21 CFR 101.9(c)(9)). */
export const ADDED_SUGAR_DAILY_VALUE_G = 50;

/** One product's pull on the stack score: how far it moves the average up (+) or down (-). */
export type PaneRow = {
  entry: StackEntry;
  /** Null when the product has no Clean score; it is not in the average. */
  clean: number | null;
  /** (clean - the exact average) / products averaged, so the pulls add up to zero. Null with no score. */
  pull: number | null;
};

/** Added sugar in one serving of each product, over the labels that print the line. */
export type AddedSugar = {
  grams: number;
  /** Products whose label gives added sugar; the rest are left out, not counted as 0 g. */
  known: number;
  total: number;
  /** Share of the 50 g Daily Value, rounded to the percent. */
  percentOfDailyValue: number;
};

/** An ingredient rule found on at least one label in the stack. */
export type LabelFlag = {
  rule: CleanRule;
  /** How many products it was found in. */
  products: number;
  /** What was found, as the rules name it, in the order first seen. */
  found: string[];
};

/** A label as the Clean score reads it, from the product the scan log stored; null when it cannot be read. */
export function cleanInputOf(entry: StackEntry): CleanInput | null {
  const data = entry.row.data;
  if (data === null || typeof data !== 'object') return null;
  try {
    if (entry.mode === 'supplement') return cleanInputFromSupplement(data as SupplementLabel);
    const p = data as Product;
    return {
      addedSugarG: p.addedSugarG ?? null,
      satFatG: p.satFatG ?? null,
      sodiumMg: p.sodiumMg ?? null,
      sugarAlcoholG: p.sugarAlcoholG ?? null,
      ingredients: p.ingredients ?? null,
    };
  } catch {
    // A label from an older app that this engine cannot read is left out, as scoreLogged does.
    return null;
  }
}

/** Highest Clean first, then the products with no Clean score, in the order they were added. */
export function paneRows(stack: readonly StackEntry[]): PaneRow[] {
  const scored = stack.flatMap((e) => (e.scores?.clean == null ? [] : [e.scores.clean]));
  const exact = scored.length ? scored.reduce((a, b) => a + b, 0) / scored.length : null;
  const rows = stack.map((entry): PaneRow => {
    const clean = entry.scores?.clean ?? null;
    return {
      entry,
      clean,
      pull: clean === null || exact === null ? null : (clean - exact) / scored.length,
    };
  });
  return rows.sort((a, b) => {
    if (a.clean === null || b.clean === null) return (a.clean === null ? 1 : 0) - (b.clean === null ? 1 : 0) || a.entry.addedAt - b.entry.addedAt;
    return b.clean - a.clean || a.entry.addedAt - b.entry.addedAt;
  });
}

/** A pull as the pane prints it: "+4.0", "−4.8", one decimal, a true minus sign. */
export function pullText(pull: number): string {
  const tenths = Math.round(Math.abs(pull) * 10) / 10;
  if (tenths === 0) return '0.0';
  return `${pull > 0 ? '+' : '−'}${tenths.toFixed(1)}`;
}

/** Null when no label in the stack prints an added sugar line. */
export function addedSugar(stack: readonly StackEntry[]): AddedSugar | null {
  const amounts = stack.flatMap((e) => {
    const g = cleanInputOf(e)?.addedSugarG;
    return g === null || g === undefined ? [] : [g];
  });
  if (amounts.length === 0) return null;
  const grams = Math.round(amounts.reduce((a, b) => a + b, 0) * 10) / 10;
  return {
    grams,
    known: amounts.length,
    total: stack.length,
    percentOfDailyValue: Math.round((grams / ADDED_SUGAR_DAILY_VALUE_G) * 100),
  };
}

/**
 * The ingredient rules found on the stack's labels: dyes and additives and sweeteners always,
 * and anything else only when the person picked it for their avoid list. In rules order.
 */
export function labelFlags(stack: readonly StackEntry[], rules: CleanRules, avoid: AvoidList): LabelFlag[] {
  const shown = (rule: CleanRule) =>
    rule.kind === 'ingredient' && (rule.group === 'additives' || rule.group === 'sweeteners' || avoid.picked.includes(rule.id));
  const flags = new Map<string, LabelFlag>();
  for (const entry of stack) {
    const input = cleanInputOf(entry);
    if (!input) continue;
    const result = computeClean(input, rules, avoid);
    if (isUnscorable(result)) continue;
    for (const finding of result.findings) {
      if (!shown(finding.rule) || finding.found.length === 0) continue;
      const flag = flags.get(finding.rule.id) ?? {
        rule: finding.rule,
        products: 0,
        found: [],
      };
      flag.products += 1;
      for (const name of finding.found) if (!flag.found.includes(name)) flag.found.push(name);
      flags.set(finding.rule.id, flag);
    }
  }
  return rules.rules.flatMap((r) => flags.get(r.id) ?? []);
}

/** The longest short name the pane's swap button and line use before cutting to two words. */
const SHORT_MAX = 16;

/**
 * A product's name as the pane's swap button says it: the title up to its first comma, cut to its
 * first two words when that is still long. "Summit Whey Protein, Birthday Cake" is "Summit Whey".
 */
export function shortName(title: string): string {
  const head = title.split(',')[0].trim();
  if (head.length <= SHORT_MAX) return head;
  return head.split(/\s+/).slice(0, 2).join(' ');
}
