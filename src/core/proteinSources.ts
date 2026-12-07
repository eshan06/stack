/**
 * Finds the protein sources in an ingredient list, in label order.
 *
 * Each source's quality factor and leucine share are rules data (rules/rules.json): roughly
 * each source's PDCAAS, grouped into bands so that small study-to-study differences do not
 * move scores, and grams of leucine per gram of protein. See docs/methodology.md.
 *
 * Pure TypeScript with no React Native imports, so the server can share it.
 */

export const PROTEIN_SOURCE_IDS = [
  'whey',
  'milk',
  'casein',
  'egg',
  'beef',
  'soy',
  'potato',
  'pea',
  'legume',
  'rice',
  'hemp',
  'oat',
  'wheat',
  'nut',
  'seed',
  'collagen',
] as const;

export type ProteinSourceId = (typeof PROTEIN_SOURCE_IDS)[number];

/**
 * - `lysine-rich`: legumes and potato. Grains and seeds run short of lysine, which these
 *   supply, so the two kinds fill each other's gaps (see qualityFactor).
 * - `grain-or-seed`: grains, nuts and seeds.
 */
export type ProteinKind = 'animal' | 'lysine-rich' | 'grain-or-seed' | 'collagen';

/**
 * What kind of protein each source is. A lysine-rich source (a legume or potato) and a grain
 * or seed complement each other's missing amino acids (see qualityFactor). The numbers for each source, its quality factor
 * and leucine share, are rules data: see rules/rules.json, gains.quality.sources.
 */
export const PROTEIN_KINDS: Record<ProteinSourceId, ProteinKind> = {
  whey: 'animal',
  milk: 'animal',
  casein: 'animal',
  egg: 'animal',
  beef: 'animal',
  soy: 'lysine-rich',
  potato: 'lysine-rich',
  pea: 'lysine-rich',
  legume: 'lysine-rich',
  rice: 'grain-or-seed',
  hemp: 'grain-or-seed',
  oat: 'grain-or-seed',
  wheat: 'grain-or-seed',
  nut: 'grain-or-seed',
  seed: 'grain-or-seed',
  collagen: 'collagen',
};

/** A source's numbers, from the rules. */
export type SourceNumbers = { quality: number; leucineShare: number };

/** The quality part of the Gains rules (rules.json, gains.quality). */
export type QualityRules = {
  unknownSource: number;
  defaultLeucineShare: number;
  complementaryFloor: number;
  sources: Record<ProteinSourceId, SourceNumbers>;
};

/**
 * Patterns are tried in this order; an earlier pattern claims its words first, so
 * "whey protein isolate" is never also read as a milk protein.
 */
const PATTERNS: [ProteinSourceId, RegExp][] = [
  [
    'collagen',
    /\b(?:hydrolyzed |bovine |marine |grass[- ]fed )*collagen(?: peptides| protein)?\b|\bgelatin\b|\bbone broth(?: protein)?\b/g,
  ],
  [
    'whey',
    /\b(?:hydrolyzed |native |grass[- ]fed |organic |ultrafiltered |microfiltered |ion exchange |cold processed )*whey (?:protein(?: isolate| concentrate| hydrolysate)?|isolate|concentrate|hydrolysate)\b/g,
  ],
  ['casein', /\b(?:micellar casein|(?:calcium sodium |calcium |sodium |potassium )?caseinate|casein)\b/g],
  [
    'milk',
    /\b(?:(?:organic |grass[- ]fed )*milk protein(?: isolate| concentrate)?|(?:nonfat|non-fat|skim|skimmed)(?: dry)? milk(?: powder| solids)?|dry milk|milk powder|dairy protein|(?:ultra[- ]?filtered|micro[- ]?filtered) (?:(?:organic|grass[- ]fed|skim|skimmed|nonfat|non-fat|fat[- ]free|low[- ]fat|lowfat|reduced[- ]fat|whole) )*milk)\b/g,
  ],
  [
    'egg',
    /\b(?:egg whites?(?: protein| powder)?|egg album[ei]n|egg protein|album[ei]n|dried egg whites?|whole egg powder)\b/g,
  ],
  ['beef', /\b(?:hydrolyzed )?beef protein(?: isolate| concentrate)?\b/g],
  [
    'soy',
    /\b(?:isolated soy protein|soy protein(?: isolate| concentrate)?|soy crisps?|textured soy protein|soy flour)\b/g,
  ],
  ['potato', /\bpotato protein(?: isolate)?\b/g],
  ['pea', /\b(?:yellow |organic )*pea protein(?: isolate| concentrate| powder)?\b/g],
  ['legume', /\b(?:chickpea|fava bean|faba bean|lentil|mung bean) protein(?: isolate| concentrate| powder)?\b/g],
  ['rice', /\b(?:(?:organic |sprouted |whole grain |brown )*rice protein(?: isolate| concentrate)?)\b/g],
  ['hemp', /\bhemp (?:seed )?(?:protein(?: powder)?|powder)\b/g],
  ['oat', /\boat protein(?: concentrate)?\b/g],
  ['wheat', /\b(?:hydrolyzed wheat protein|wheat protein(?: isolate)?|vital wheat gluten|wheat gluten)\b/g],
  ['nut', /\b(?:(?:almond|peanut|cashew|walnut) protein(?: powder)?|peanut flour)\b/g],
  [
    'seed',
    /\b(?:(?:pumpkin|pumpkin seed|sunflower|sunflower seed|watermelon seed|chia seed|flax seed|sacha inchi) protein(?: powder| concentrate)?|(?:sprouted |cold[- ]pressed )*(?:watermelon|pumpkin) seed powder)\b/g,
  ],
];

/**
 * Gelatin counts as a protein source only when it is listed first. Further down a label it is
 * usually there to set the texture, not to add protein. Collagen counts wherever it is listed.
 */
const GELATIN = /\bgelatin\b/;

/**
 * A blend's name before its parts, "milk protein blend (whey protein isolate, ...)", is a
 * heading, not a source: the parts in brackets are the sources.
 */
const BLEND_HEADING = /^ (?:protein )?blend ?[([]/;

/** Allergen notes like "(milk)" or "[soy]" sit inside names: drop them before matching. */
const ALLERGEN_NOTES =
  /\s*[[(](?:milk|soy|egg|eggs|wheat|peanuts?|tree nuts?|almonds?|a milk derivative|from milk|dairy)[\])]/g;

export type ProteinSourceMatch = {
  id: ProteinSourceId;
  kind: ProteinKind;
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
      if (BLEND_HEADING.test(text.slice(end))) continue;
      claimed.push([start, end]);
      matches.push({ id, kind: PROTEIN_KINDS[id], text: m[0].trim(), index: start });
    }
  }

  matches.sort((a, b) => a.index - b.index);
  const seen = new Set<ProteinSourceId>();
  return matches
    .filter((m, i) => i === 0 || !GELATIN.test(m.text))
    .filter((m) => (seen.has(m.id) ? false : (seen.add(m.id), true)));
}

/**
 * Quality factor Q for a product, with the numbers from the rules.
 * - One source: its own factor.
 * - Two or more: the first two listed, weighted 2:1.
 * - A legume or potato with a grain or seed (pea with rice, potato with oat...) complement each
 *   other's missing amino acids, so such a blend gets at least the complementary floor (0.8).
 * - No source found: the unknown-source factor (0.8), and the result says it was not listed.
 */
export function qualityFactor(sources: ProteinSourceMatch[], rules: QualityRules): number {
  if (sources.length === 0) return rules.unknownSource;
  const [first, second] = sources;
  const q = (m: ProteinSourceMatch) => rules.sources[m.id].quality;
  if (!second) return q(first);
  const weighted = (2 * q(first) + q(second)) / 3;
  const kinds = new Set([first.kind, second.kind]);
  const complementary = kinds.has('lysine-rich') && kinds.has('grain-or-seed');
  return complementary ? Math.max(weighted, rules.complementaryFloor) : weighted;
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
