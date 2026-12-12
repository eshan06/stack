/**
 * The formula behind the everyday Clean score: Nutri-Score 2023 (the 2022 update for foods and
 * the 2023 update for drinks), per 100 g, or per 100 mL for a drink. Its tables live in
 * rules/rules.json ("clean.everyday.nutriScore"), as the Nutri-Score questions and answers
 * (Santé publique France, Mar 17, 2025) print them.
 *
 * Nutri-Score is a registered trademark of Santé publique France. stack uses the published
 * formula only: it never shows the logo or a grade letter.
 *
 * Pure TypeScript with no React Native imports, so the server can share it.
 */
import type { FoodKind } from './product';
import type { EverydayRules, ScoreAnchor } from './rules';

export const KJ_PER_KCAL = 4.184;
/** Energy in a gram of saturated fat, as the formula counts it for fats, oils, nuts and seeds. */
const KJ_PER_G_SAT_FAT = 37;
/** Salt is sodium times 2.5. */
const SALT_PER_SODIUM = 2.5;

/**
 * Per 100 g or 100 mL, plus what the ingredient list says. Sugars, saturated fat and sodium can be
 * missing from a record (null): a missing one scores no points, so the total can only come out
 * better than the label would make it (clean.ts says so on the result).
 */
export type NutriInput = {
  kcal: number;
  sugarsG: number | null;
  satFatG: number | null;
  /** Total fat; needed only for fats, oils, nuts and seeds. */
  fatG: number | null;
  sodiumMg: number | null;
  fiberG: number;
  proteinG: number;
  /** Fruit, vegetables and legumes, percent of the product. */
  fvlPct: number;
  /** A non-nutritive sweetener is listed (it counts for drinks). */
  sweeteners: boolean;
  /** Red meat is the first ingredient. */
  redMeat: boolean;
};

export type NutriPoints = {
  energy: number;
  sugars: number;
  satFat: number;
  salt: number;
  sweeteners: number;
  fiber: number;
  protein: number;
  fvl: number;
  /** False when the formula leaves protein out because the other points are too high. */
  proteinCounts: boolean;
  /** Points against: energy, sugars, saturated fat, salt and sweeteners. */
  negative: number;
  /** Points for, as counted: fiber, fruit and vegetables, and protein when it counts. */
  positive: number;
  /** Negative minus positive: lower is better. */
  total: number;
};

/** True for the kinds the formula scores with its drink tables. */
export function isDrink(kind: FoodKind): boolean {
  return kind === 'beverage' || kind === 'water';
}

/** One point for each threshold the value is above. */
export function stepPoints(value: number, thresholds: readonly number[]): number {
  return thresholds.reduce((points, t) => points + (value > t ? 1 : 0), 0);
}

/** One point for each threshold the value reaches. */
function reachedPoints(value: number, thresholds: readonly number[]): number {
  return thresholds.reduce((points, t) => points + (value >= t ? 1 : 0), 0);
}

/** The points of the highest share the value is above, or 0. */
function sharePoints(pct: number, steps: readonly ScoreAnchor[]): number {
  return steps.reduce((points, [above, p]) => (pct > above ? Math.max(points, p) : points), 0);
}

/** Salt in grams from sodium in milligrams. */
export function saltFromSodium(sodiumMg: number): number {
  return (sodiumMg * SALT_PER_SODIUM) / 1000;
}

/** Energy points as for a food or a drink (never the fats version), for the calories word. */
export function energyPoints(kcal: number, kind: FoodKind, t: EverydayRules['nutriScore']): number {
  return stepPoints(kcal * KJ_PER_KCAL, isDrink(kind) ? t.energyKj.beverage : t.energyKj.food);
}

export function nutriScorePoints(x: NutriInput, kind: FoodKind, t: EverydayRules['nutriScore']): NutriPoints {
  const drink = isDrink(kind);
  const table = drink ? 'beverage' : 'food';
  let energy: number;
  let satFat: number;
  if (kind === 'fat') {
    // The formula counts a fat's energy from its saturated fat, so both go when that is missing.
    energy = x.satFatG === null ? 0 : stepPoints(x.satFatG * KJ_PER_G_SAT_FAT, t.energyFromSatFatKj);
    satFat = x.satFatG !== null && x.fatG !== null && x.fatG > 0 ? reachedPoints((100 * x.satFatG) / x.fatG, t.satFatSharePct) : 0;
  } else {
    energy = stepPoints(x.kcal * KJ_PER_KCAL, t.energyKj[table]);
    satFat = x.satFatG === null ? 0 : stepPoints(x.satFatG, t.satFatG);
  }
  const sugars = x.sugarsG === null ? 0 : stepPoints(x.sugarsG, t.sugarsG[table]);
  const salt = x.sodiumMg === null ? 0 : stepPoints(saltFromSodium(x.sodiumMg), t.saltG);
  const sweeteners = drink && x.sweeteners ? t.sweetenerPoints : 0;
  const negative = energy + satFat + sugars + salt + sweeteners;

  const fiber = stepPoints(x.fiberG, t.fiberG);
  const fvl = sharePoints(x.fvlPct, t.fvlPct[table]);
  const rawProtein = stepPoints(x.proteinG, t.proteinG[table]);
  const protein = x.redMeat ? Math.min(rawProtein, t.redMeatProteinMax) : rawProtein;
  const proteinCounts =
    drink || kind === 'cheese' || negative < (kind === 'fat' ? t.proteinCountsBelow.fat : t.proteinCountsBelow.food);
  const positive = fiber + fvl + (proteinCounts ? protein : 0);

  return { energy, sugars, satFat, salt, sweeteners, fiber, protein, fvl, proteinCounts, negative, positive, total: negative - positive };
}

/**
 * The formula's total on the 0 to 100 scale: straight lines between the anchors, rounded, and
 * the end values beyond them. Plain water scores 100, the formula's best for a drink.
 */
export function scoreFromPoints(total: number, kind: FoodKind, toScore: EverydayRules['toScore']): number {
  if (kind === 'water') return 100;
  const anchors = kind === 'fat' ? toScore.fat : isDrink(kind) ? toScore.beverage : toScore.food;
  const [first] = anchors;
  const last = anchors[anchors.length - 1];
  if (total <= first[0]) return first[1];
  if (total >= last[0]) return last[1];
  for (let i = 0; i < anchors.length - 1; i++) {
    const [x0, y0] = anchors[i];
    const [x1, y1] = anchors[i + 1];
    if (total >= x0 && total <= x1) return Math.round(y0 + ((total - x0) * (y1 - y0)) / (x1 - x0));
  }
  return last[1];
}
