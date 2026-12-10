/**
 * The Gains score: how useful a product's protein is for building muscle, 0 to 100.
 * Every number it uses comes from the rules (rules/rules.json, "gains"); the method, its
 * sources and the worked golden file are in docs/methodology.md.
 *
 * Raw score, on one scale for every product:
 * - Corrected protein density: 100 x corrected protein / kcal, rising from zeroAt to fullAt.
 * - Corrected protein per serving, the same way.
 * - Estimated leucine: protein x leucine share of the first-listed source.
 * Corrected protein = protein grams x quality factor Q (FDA's "corrected protein" idea).
 *
 * Shown score: the raw score scaled within the product's category (bars against bars,
 * powders against powders), then capped when free amino acids or creatine are listed.
 *
 * A label with no protein at all (a soda, candy) scores 0: it is a real answer, not an error.
 *
 * Pure TypeScript with no React Native imports, so the server can share it.
 */

import type { ProductCategory } from './product';
import {
  findNonProteinNitrogen,
  findProteinSources,
  qualityFactor,
  type ProteinSourceMatch,
  type SourceNumbers,
} from './proteinSources';
import type { GainsRules } from './rules';

export type { ProductCategory } from './product';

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

export type GainsSource = ProteinSourceMatch & SourceNumbers;

export type GainsResult = {
  /** The score to show, 0 to 100. */
  score: number;
  band: ScoreBand;
  /** The one-scale score before category scaling and the cap, unrounded. */
  raw: number;
  /** The raw score scaled within the category, before the cap. */
  scaled: number;
  points: { density: number; perServing: number; leucine: number };
  quality: number;
  correctedProteinG: number;
  /** Corrected protein per 100 kcal. */
  correctedDensity: number;
  /** Plain protein per 100 kcal, as printed (no quality correction). */
  proteinPer100Kcal: number;
  leucineG: number;
  /** Protein sources in label order; the first is the main one. Empty when none found. */
  sources: GainsSource[];
  /** Free amino acids or creatine that triggered the cap; empty when not capped. */
  capReasons: string[];
  /** True when the cap lowered the score. */
  capped: boolean;
};

export type Unscorable = { unscorable: 'missing-numbers' | 'numbers-do-not-add-up' };

/** Points rise linearly from 0 at `zeroAt` to `max` at `fullAt`. */
export function linearPoints(value: number, zeroAt: number, fullAt: number, max: number): number {
  const t = (value - zeroAt) / (fullAt - zeroAt);
  return Math.min(1, Math.max(0, t)) * max;
}

/** The colour bands every score shares: 80 and up good, 50 to 79 caution, under 50 bad. */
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

export function computeGains(input: GainsInput, rules: GainsRules): GainsResult | Unscorable {
  const { proteinG, kcal, ingredients, category } = input;
  if (!Number.isFinite(proteinG) || !Number.isFinite(kcal) || proteinG < 0 || kcal < 0) {
    return { unscorable: 'missing-numbers' };
  }
  const q = rules.quality;
  const sources: GainsSource[] = findProteinSources(ingredients).map((m) => ({ ...m, ...q.sources[m.id] }));
  const quality = qualityFactor(sources, q);
  if (proteinG === 0) return noProtein(sources, quality, findNonProteinNitrogen(ingredients));
  if (kcal === 0) return { unscorable: 'missing-numbers' };
  if (kcal < proteinG * MIN_KCAL_PER_G_PROTEIN) {
    return { unscorable: 'numbers-do-not-add-up' };
  }

  const correctedProteinG = proteinG * quality;
  const correctedDensity = (100 * correctedProteinG) / kcal;
  const leucineG = proteinG * (sources[0]?.leucineShare ?? q.defaultLeucineShare);

  const { density, perServing, leucine } = rules.parts;
  const points = {
    density: linearPoints(correctedDensity, density.zeroAt, density.fullAt, density.points),
    perServing: linearPoints(correctedProteinG, perServing.zeroAt, perServing.fullAt, perServing.points),
    leucine: linearPoints(leucineG, leucine.zeroAt, leucine.fullAt, leucine.points),
  };
  const raw = points.density + points.perServing + points.leucine;

  const scale = rules.categoryScale[category];
  // The tiny nudge keeps a raw score that is exactly x.5 on paper from rounding down
  // through floating-point error (for example 0.1 + 0.2).
  const scaled = Math.round(linearPoints(raw, scale.zeroAt, scale.fullAt, 100) + 1e-9);
  const capReasons = findNonProteinNitrogen(ingredients);
  const capped = capReasons.length > 0 && scaled > rules.spikingCap;
  const score = capReasons.length > 0 ? Math.min(scaled, rules.spikingCap) : scaled;

  return {
    score,
    band: bandFor(score),
    raw,
    scaled,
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

/** Gains for a label with 0 g of protein: 0, whatever else it says. */
function noProtein(sources: GainsSource[], quality: number, capReasons: string[]): GainsResult {
  return {
    score: 0,
    band: bandFor(0),
    raw: 0,
    scaled: 0,
    points: { density: 0, perServing: 0, leucine: 0 },
    quality,
    correctedProteinG: 0,
    correctedDensity: 0,
    proteinPer100Kcal: 0,
    leucineG: 0,
    sources,
    capReasons,
    capped: false,
  };
}

/** True for a result that could not be scored (a Gains or a Clean result). */
export function isUnscorable<R extends object>(result: R): result is Extract<R, { unscorable: string }> {
  return 'unscorable' in result;
}
