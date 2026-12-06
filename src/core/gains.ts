/**
 * The Gains score: how useful a product's protein is for building muscle, 0 to 100.
 * The method, its sources and the worked golden file are in docs/gains-score.md.
 *
 * Raw score, on one scale for every product:
 * - Corrected protein density, 50 points: 100 x corrected protein / kcal,
 *   0 points at 5 g per 100 kcal or less, full at 18 g or more.
 * - Corrected protein per serving, 30 points: 0 at 10 g or less, full at 25 g or more.
 * - Estimated leucine, 20 points: protein x leucine share of the first-listed source,
 *   0 at 1.0 g or less, full at 2.5 g or more.
 * Corrected protein = protein grams x quality factor Q (FDA's "corrected protein" idea).
 *
 * Shown score: the raw score scaled within the product's category (bars against bars,
 * powders against powders), then capped at 70 when free amino acids or creatine are listed.
 *
 * Pure TypeScript with no React Native imports, so the server can share it.
 */

import {
  DEFAULT_LEUCINE_SHARE,
  findNonProteinNitrogen,
  findProteinSources,
  qualityFactor,
  type ProteinSourceMatch,
} from './proteinSources';

export type ProductCategory = 'bar' | 'powder' | 'other';

export type GainsInput = {
  /** Protein per serving, grams, as printed. */
  proteinG: number;
  /** Energy per serving, kcal, as printed. */
  kcal: number;
  /** Ingredient list as printed, or null when unknown. */
  ingredients: string | null;
  category: ProductCategory;
};

export type ScoreBand = 'good' | 'caution' | 'bad';

export type GainsResult = {
  /** The score to show, 0 to 100. */
  score: number;
  band: ScoreBand;
  /** The one-scale score before category scaling and the cap, unrounded. */
  raw: number;
  points: { density: number; perServing: number; leucine: number };
  quality: number;
  correctedProteinG: number;
  /** Corrected protein per 100 kcal. */
  correctedDensity: number;
  /** Plain protein per 100 kcal, as printed (no quality correction). */
  proteinPer100Kcal: number;
  leucineG: number;
  /** Protein sources in label order; the first is the main one. Empty when none found. */
  sources: ProteinSourceMatch[];
  /** Free amino acids or creatine that triggered the 70 cap; empty when not capped. */
  capReasons: string[];
  capped: boolean;
};

export type Unscorable = { unscorable: 'missing-numbers' | 'numbers-do-not-add-up' };

/** Points rise linearly from 0 at `zeroAt` to `max` at `fullAt`. */
export function linearPoints(value: number, zeroAt: number, fullAt: number, max: number): number {
  const t = (value - zeroAt) / (fullAt - zeroAt);
  return Math.min(1, Math.max(0, t)) * max;
}

export const RULES = {
  density: { zeroAt: 5, fullAt: 18, points: 50 },
  perServing: { zeroAt: 10, fullAt: 25, points: 30 },
  leucine: { zeroAt: 1.0, fullAt: 2.5, points: 20 },
  spikingCap: 70,
} as const;

/**
 * Category cut-offs: the raw score that shows as 0 and the raw score that shows as 100.
 * Tuned against the golden file (docs/gains-score.md). Bars carry fat and carbs, so the best
 * real bars reach a raw score in the low 50s: a bar shows 100 at raw 60. The best powders
 * reach 100 on the raw scale itself. Both start at 0, so a shown 0 means no useful protein
 * (collagen, or no protein to speak of) rather than merely a weak product.
 */
export const CATEGORY_SCALE: Record<ProductCategory, { zeroAt: number; fullAt: number }> = {
  bar: { zeroAt: 0, fullAt: 60 },
  powder: { zeroAt: 0, fullAt: 100 },
  other: { zeroAt: 0, fullAt: 100 },
};

export function bandFor(score: number): ScoreBand {
  if (score >= 80) return 'good';
  if (score >= 50) return 'caution';
  return 'bad';
}

/**
 * Protein has 4 kcal per gram, so a label whose calories cannot even hold its protein is a
 * data error (allowing for rounding and fiber), not a miracle product.
 */
const MIN_KCAL_PER_G_PROTEIN = 2.5;

export function computeGains(input: GainsInput): GainsResult | Unscorable {
  const { proteinG, kcal, ingredients, category } = input;
  if (!Number.isFinite(proteinG) || !Number.isFinite(kcal) || proteinG <= 0 || kcal <= 0) {
    return { unscorable: 'missing-numbers' };
  }
  if (kcal < proteinG * MIN_KCAL_PER_G_PROTEIN) {
    return { unscorable: 'numbers-do-not-add-up' };
  }

  const sources = findProteinSources(ingredients);
  const quality = qualityFactor(sources);
  const correctedProteinG = proteinG * quality;
  const correctedDensity = (100 * correctedProteinG) / kcal;
  const leucineShare = sources[0]?.source.leucineShare ?? DEFAULT_LEUCINE_SHARE;
  const leucineG = proteinG * leucineShare;

  const points = {
    density: linearPoints(correctedDensity, RULES.density.zeroAt, RULES.density.fullAt, RULES.density.points),
    perServing: linearPoints(correctedProteinG, RULES.perServing.zeroAt, RULES.perServing.fullAt, RULES.perServing.points),
    leucine: linearPoints(leucineG, RULES.leucine.zeroAt, RULES.leucine.fullAt, RULES.leucine.points),
  };
  const raw = points.density + points.perServing + points.leucine;

  const scale = CATEGORY_SCALE[category];
  const scaled = Math.round(linearPoints(raw, scale.zeroAt, scale.fullAt, 100));
  const capReasons = findNonProteinNitrogen(ingredients);
  const capped = capReasons.length > 0 && scaled > RULES.spikingCap;
  const score = capReasons.length > 0 ? Math.min(scaled, RULES.spikingCap) : scaled;

  return {
    score,
    band: bandFor(score),
    raw,
    points,
    quality,
    correctedProteinG,
    correctedDensity,
    proteinPer100Kcal: (100 * proteinG) / kcal,
    leucineG,
    sources,
    capReasons,
    capped,
  };
}

export function isUnscorable(result: GainsResult | Unscorable): result is Unscorable {
  return 'unscorable' in result;
}
