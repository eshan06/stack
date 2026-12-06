/**
 * Finds the protein sources in an ingredient list, in label order.
 *
 * Quality factors follow the Gains method (docs/gains-score.md): roughly each source's
 * PDCAAS, grouped into bands so that small study-to-study differences do not move scores.
 * Leucine shares are grams of leucine per gram of protein for the first-listed source.
 *
 * Pure TypeScript with no React Native imports, so the server can share it.
 */

export type ProteinSourceId =
  | 'whey'
  | 'milk'
  | 'casein'
  | 'egg'
  | 'soy'
  | 'potato'
  | 'pea'
  | 'legume'
  | 'rice'
  | 'hemp'
  | 'oat'
  | 'wheat'
  | 'nut'
  | 'seed'
  | 'collagen';

export type ProteinKind = 'animal' | 'legume' | 'grain-or-seed' | 'collagen';

export type ProteinSourceInfo = {
  id: ProteinSourceId;
  /** Quality factor Q, 0 to 1. */
  quality: number;
  /** Leucine as a share of protein, 0 to 1. */
  leucineShare: number;
  kind: ProteinKind;
};

/** Leucine share used when a source has no figure of its own (near the plant median). */
export const DEFAULT_LEUCINE_SHARE = 0.07;

/** Quality factor used when no protein source can be found in the ingredients. */
export const UNKNOWN_SOURCE_QUALITY = 0.8;

export const PROTEIN_SOURCES: Record<ProteinSourceId, ProteinSourceInfo> = {
  whey: { id: 'whey', quality: 1.0, leucineShare: 0.108, kind: 'animal' },
  milk: { id: 'milk', quality: 1.0, leucineShare: 0.087, kind: 'animal' },
  casein: { id: 'casein', quality: 1.0, leucineShare: 0.079, kind: 'animal' },
  egg: { id: 'egg', quality: 1.0, leucineShare: 0.069, kind: 'animal' },
  soy: { id: 'soy', quality: 0.9, leucineShare: 0.068, kind: 'legume' },
  potato: { id: 'potato', quality: 0.9, leucineShare: DEFAULT_LEUCINE_SHARE, kind: 'legume' },
  pea: { id: 'pea', quality: 0.8, leucineShare: 0.071, kind: 'legume' },
  legume: { id: 'legume', quality: 0.8, leucineShare: DEFAULT_LEUCINE_SHARE, kind: 'legume' },
  rice: { id: 'rice', quality: 0.5, leucineShare: 0.073, kind: 'grain-or-seed' },
  hemp: { id: 'hemp', quality: 0.5, leucineShare: DEFAULT_LEUCINE_SHARE, kind: 'grain-or-seed' },
  oat: { id: 'oat', quality: 0.5, leucineShare: DEFAULT_LEUCINE_SHARE, kind: 'grain-or-seed' },
  wheat: { id: 'wheat', quality: 0.5, leucineShare: DEFAULT_LEUCINE_SHARE, kind: 'grain-or-seed' },
  nut: { id: 'nut', quality: 0.5, leucineShare: DEFAULT_LEUCINE_SHARE, kind: 'grain-or-seed' },
  seed: { id: 'seed', quality: 0.5, leucineShare: DEFAULT_LEUCINE_SHARE, kind: 'grain-or-seed' },
  collagen: { id: 'collagen', quality: 0, leucineShare: 0.025, kind: 'collagen' },
};

/**
 * Patterns are tried in this order; an earlier pattern claims its words first, so
 * "whey protein isolate" is never also read as a milk protein.
 */
const PATTERNS: [ProteinSourceId, RegExp][] = [
  ['collagen', /\b(?:hydrolyzed |bovine |marine |grass[- ]fed )*collagen(?: peptides| protein)?\b|\bgelatin\b|\bbone broth(?: protein)?\b/g],
  ['whey', /\b(?:hydrolyzed |native |grass[- ]fed |organic |ultrafiltered |microfiltered |ion exchange |cold processed )*whey (?:protein(?: isolate| concentrate| hydrolysate)?|isolate|concentrate|hydrolysate)\b/g],
  ['casein', /\b(?:micellar casein|(?:calcium sodium |calcium |sodium |potassium )?caseinate|casein)\b/g],
  ['milk', /\b(?:(?:organic |grass[- ]fed )*milk protein(?: isolate| concentrate)?|(?:nonfat|non-fat|skim|skimmed)(?: dry)? milk(?: powder| solids)?|dry milk|milk powder|dairy protein(?: blend)?)\b/g],
  ['egg', /\b(?:egg whites?(?: protein| powder)?|egg albumen|egg protein|albumen|dried egg whites?|whole egg powder)\b/g],
  ['soy', /\b(?:isolated soy protein|soy protein(?: isolate| concentrate)?|soy crisps?|textured soy protein|soy flour)\b/g],
  ['potato', /\bpotato protein(?: isolate)?\b/g],
  ['pea', /\b(?:yellow |organic )*pea protein(?: isolate| concentrate| powder)?\b/g],
  ['legume', /\b(?:chickpea|fava bean|faba bean|lentil|mung bean) protein(?: isolate| concentrate| powder)?\b/g],
  ['rice', /\b(?:(?:organic |sprouted |whole grain |brown )*rice protein(?: isolate| concentrate)?)\b/g],
  ['hemp', /\bhemp (?:seed )?(?:protein(?: powder)?|powder)\b/g],
  ['oat', /\boat protein(?: concentrate)?\b/g],
  ['wheat', /\b(?:hydrolyzed wheat protein|wheat protein(?: isolate)?|vital wheat gluten|wheat gluten)\b/g],
  ['nut', /\b(?:(?:almond|peanut|cashew|walnut) protein(?: powder)?|peanut flour)\b/g],
  ['seed', /\b(?:pumpkin|pumpkin seed|sunflower|sunflower seed|watermelon seed|chia seed|flax seed) protein(?: powder| concentrate)?\b/g],
];

/** Allergen notes like "(milk)" or "[soy]" sit inside names: drop them before matching. */
const ALLERGEN_NOTES = /\s*[[(](?:milk|soy|egg|eggs|wheat|peanuts?|tree nuts?|almonds?|a milk derivative|from milk|dairy)[\])]/g;

export type ProteinSourceMatch = {
  source: ProteinSourceInfo;
  /** The words as they appear on the label, lower case. */
  text: string;
  /** Position in the cleaned ingredient text; smaller means earlier on the label. */
  index: number;
};

export function cleanIngredients(ingredients: string): string {
  return ingredients
    .toLowerCase()
    .replace(/_/g, '') // Open Food Facts marks allergens as _milk_
    .replace(ALLERGEN_NOTES, '')
    .replace(/\*/g, '')
    .replace(/\s+/g, ' ');
}

/** Every protein source in label order, each source listed once (at its first mention). */
export function findProteinSources(ingredients: string | null | undefined): ProteinSourceMatch[] {
  if (!ingredients) return [];
  const text = cleanIngredients(ingredients);
  const claimed: [number, number][] = [];
  const matches: ProteinSourceMatch[] = [];

  for (const [id, pattern] of PATTERNS) {
    for (const m of text.matchAll(pattern)) {
      const start = m.index ?? 0;
      const end = start + m[0].length;
      if (m[0].trim() === '' || claimed.some(([a, b]) => start < b && end > a)) continue;
      claimed.push([start, end]);
      matches.push({ source: PROTEIN_SOURCES[id], text: m[0].trim(), index: start });
    }
  }

  matches.sort((a, b) => a.index - b.index);
  const seen = new Set<ProteinSourceId>();
  return matches.filter((m) => (seen.has(m.source.id) ? false : (seen.add(m.source.id), true)));
}

/**
 * Quality factor Q for a product.
 * - One source: its own factor.
 * - Two or more: the first two listed, weighted 2:1.
 * - A legume with a grain or seed (pea with rice, soy with oat...) complement each other's
 *   missing amino acids, so such a blend gets at least 0.8.
 * - No source found: 0.8, and the result says the source was not listed.
 */
export function qualityFactor(sources: ProteinSourceMatch[]): number {
  if (sources.length === 0) return UNKNOWN_SOURCE_QUALITY;
  const [first, second] = sources;
  if (!second) return first.source.quality;
  const weighted = (2 * first.source.quality + second.source.quality) / 3;
  const kinds = new Set([first.source.kind, second.source.kind]);
  const complementary = kinds.has('legume') && kinds.has('grain-or-seed');
  return complementary ? Math.max(weighted, 0.8) : weighted;
}

/** Free amino acids and creatine count as "protein" under the nitrogen method. */
const NON_PROTEIN_NITROGEN =
  /\b(?:l-?glutamine|glutamine|glycine|taurine|l-?arginine|arginine(?: alpha[- ]ketoglutarate| akg)?|l-?citrulline|citrulline(?: malate)?|beta[- ]alanine|creatine(?: monohydrate| hcl)?)\b/g;

/** The non-protein nitrogen sources listed, in label order, each once. */
export function findNonProteinNitrogen(ingredients: string | null | undefined): string[] {
  if (!ingredients) return [];
  const found: string[] = [];
  for (const m of cleanIngredients(ingredients).matchAll(NON_PROTEIN_NITROGEN)) {
    if (!found.includes(m[0])) found.push(m[0]);
  }
  return found;
}
