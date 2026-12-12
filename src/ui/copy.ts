/** Result wording. Voice: dry, short, confident; no exclamation marks; opinions, not diagnoses. */
import type { CleanFinding, CleanResult, EverydayNeed, EverydayResult, Level } from '../core/clean';
import type { GainsResult, GainsSource, ProductCategory, ScoreBand } from '../core/gains';
import { MINUS } from '../core/methodology';
import { isDrink } from '../core/nutriScore';
import type { FoodKind, Product } from '../core/product';
import type { ProteinSourceId } from '../core/proteinSources';

export { MINUS };

export function grams(value: number): string {
  return value >= 10 ? `${Math.round(value)} g` : `${Math.round(value * 10) / 10} g`;
}

/** The amount with its unit: "4 g", "0.5 g", "50 mg". */
export function amount(value: number, unit: 'g' | 'mg'): string {
  return unit === 'mg' ? `${Math.round(value)} mg` : grams(value);
}

/** Signed points: "−15", "+5", "0". */
export function signed(points: number): string {
  if (points === 0) return '0';
  return points < 0 ? `${MINUS}${Math.abs(points)}` : `+${points}`;
}

/**
 * Keeps each hyphenated word on one line: a word joiner after the hyphen stops a line breaking
 * there, so "pre-workout" and "long-term" never split as "pre-" and "workout". The joiner is
 * invisible and screen readers skip it.
 */
export function keepHyphens(text: string): string {
  return text.replace(/(\w)-(\w)/g, '$1-\u2060$2');
}

export function sentenceCase(text: string): string {
  return text.charAt(0).toUpperCase() + text.slice(1);
}

/** Serving sizes often shout ("1 BAR (60 g)"): lower-case every all-caps word. */
export function servingText(label: string): string {
  if (!/[a-z]/.test(label)) return label.toLowerCase();
  return label.replace(/\b[A-Z]{2,}\b/g, (word) => word.toLowerCase());
}

/** Product names typed in capitals ("CHOCOLATE CHIP ENERGY BAR") read better in sentence case. */
export function productName(name: string): string {
  if (/[a-z]/.test(name)) return name;
  const lower = name.toLowerCase();
  return lower.charAt(0).toUpperCase() + lower.slice(1);
}

/** Brand and name, for headings: "Barebells Caramel-Cashew Protein Bar". */
export function productTitle(product: Pick<Product, 'brand' | 'name'>): string {
  const name = product.name ? productName(product.name) : null;
  if (name && product.brand && name.toLowerCase().startsWith(product.brand.toLowerCase())) return name;
  return [product.brand, name].filter(Boolean).join(' ') || 'This product';
}

/** "per bar" for bars, "per serving" for everything else. */
export function perServing(category: ProductCategory): string {
  return category === 'bar' ? 'per bar' : 'per serving';
}

// ------------------------------------------------------------------ Clean

export const CLEAN_VERDICT: Record<ScoreBand, string> = {
  good: 'Clean enough to keep.',
  caution: 'Fine, now and then.',
  bad: 'Better as a treat.',
};

const LEVEL_WORD: Record<Level, string> = { low: 'Low', medium: 'Medium', high: 'High' };

/** "Sucralose, acesulfame K"; oils read as one phrase: "Sunflower and peanut oil". */
export function foundList(names: string[]): string {
  if (names.length === 0) return '';
  const oils = names.every((n) => n.endsWith(' oil'));
  if (oils && names.length > 1) {
    const bare = names.map((n) => n.slice(0, -' oil'.length));
    const head =
      bare.length === 2 ? bare.join(' and ') : `${bare.slice(0, -1).join(', ')} and ${bare[bare.length - 1]}`;
    return sentenceCase(`${head} oil`);
  }
  return sentenceCase(names.join(', '));
}

/** "4 g", or "4 g total sugars" when the label had no added-sugar line. */
function findingAmount(finding: CleanFinding, unit: 'g' | 'mg'): string {
  return `${amount(finding.amount!, unit)}${finding.totalSugars ? ' total sugars' : ''}`;
}

/** The line under a flag on the Result: "4 g per bar. High." or what was found. */
export function findingLine(finding: CleanFinding, category: ProductCategory): string {
  const { rule } = finding;
  if ((rule.kind === 'nutrient' || rule.kind === 'nutrient-min') && finding.amount !== undefined) {
    const level = finding.level ? ` ${LEVEL_WORD[finding.level]}.` : '';
    return `${findingAmount(finding, rule.unit)} ${perServing(category)}.${level}`;
  }
  return foundList(finding.found);
}

/** The line in "How this score works": "4 g per bar, high at 4 g". */
export function breakdownLine(finding: CleanFinding, category: ProductCategory): string {
  const { rule } = finding;
  if (rule.kind === 'nutrient') {
    if (finding.amount === undefined) return 'Not on record';
    const base = `${findingAmount(finding, rule.unit)} ${perServing(category)}`;
    // Over the low cut-off, say where high starts, as the approved breakdown does.
    return finding.level === 'low' ? base : `${base}, high at ${amount(rule.highMin, rule.unit)}`;
  }
  if (finding.status === 'unknown') return 'No ingredient list on record';
  return finding.found.length > 0 ? foundList(finding.found) : 'None';
}

/** Data the Clean score could not check, as one sentence, or null. */
export function gapsLine(clean: CleanResult): string | null {
  const names: Record<string, string> = {
    ingredients: 'the ingredient list',
    addedSugarG: 'added sugars',
    satFatG: 'saturated fat',
    sodiumMg: 'sodium',
  };
  const missing = clean.gaps.map((g) => names[g]).filter(Boolean);
  const totalSugars = clean.findings.some((f) => f.totalSugars)
    ? 'No added-sugar line on record, so total sugars count instead.'
    : null;
  if (missing.length === 0) return totalSugars;
  const line = `Not on record, so not counted: ${andList(missing)}.`;
  return totalSugars ? `${totalSugars} ${line}` : line;
}

/** "a", "a and b", "a, b and c". */
export function andList(items: string[]): string {
  return items.length < 2 ? items.join('') : `${items.slice(0, -1).join(', ')} and ${items[items.length - 1]}`;
}

// ------------------------------------------------------------------ everyday foods

/**
 * Text for the screen with the words that read as one kept on one line: an amount and its unit
 * ("100 g", "607 kcal", "100 mL"), a dye and its number ("Red 40") and acesulfame K. When large
 * text narrows a column, the line breaks before them, never inside. For what is shown only: labels
 * for VoiceOver keep the plain spaces.
 */
export function keepTogether(text: string): string {
  return text
    .replace(/(\d) (?=(?:g|mg|mcg|kcal|mL|IU)\b)/g, '$1\u00A0')
    .replace(/\b(Red|Yellow|Blue|Green) (?=\d)/g, '$1\u00A0')
    .replace(/\b([Aa]cesulfame) K\b/g, '$1\u00A0K');
}

/** "per 100 g", or "per 100 mL" for a drink. */
export function per100(kind: FoodKind): string {
  return isDrink(kind) ? 'per 100 mL' : 'per 100 g';
}

/** One of calories, sugar, saturated fat and salt; `level` is null when the record lacks it. */
export type NutrientLine = { key: 'kcal' | 'sugarsG' | 'satFatG' | 'saltG'; level: Level | null; title: string; detail: string };

/** What a value the record lacks says in its place. */
export const NOT_ON_FILE = 'Not on file, so not counted';

/**
 * Calories, sugar, saturated fat and salt as the result names them: "High calories", "607 kcal
 * per 100 g"; "No sugar" when there is none; "Sugar not on file" when the record lacks it. Salt
 * is shown as the sodium a US label prints.
 */
export function everydayNutrients(e: EverydayResult): NutrientLine[] {
  const unit = per100(e.kind);
  const line = (key: Exclude<NutrientLine['key'], 'kcal'>, level: Level | null, value: number | null, name: string, none: number, detail: (v: number) => string): NutrientLine => {
    if (level === null || value === null) return { key, level: null, title: `${sentenceCase(name)} not on file`, detail: NOT_ON_FILE };
    return { key, level, title: level === 'low' && value < none ? `No ${name}` : `${LEVEL_WORD[level]} ${name}`, detail: detail(value) };
  };
  const { per100: v, levels } = e;
  return [
    { key: 'kcal', level: levels.kcal, title: `${LEVEL_WORD[levels.kcal]} calories`, detail: `${Math.round(v.kcal)} kcal ${unit}` },
    line('sugarsG', levels.sugarsG, v.sugarsG, 'sugar', 0.05, (g) => `${grams(g)} ${unit}`),
    line('satFatG', levels.satFatG, v.satFatG, 'saturated fat', 0.05, (g) => `${grams(g)} ${unit}`),
    line('saltG', levels.saltG, v.sodiumMg, 'salt', 5, (mg) => `${Math.round(mg)} mg sodium ${unit}`),
  ];
}

/**
 * The row an everyday food's catch gets for the values its record lacks: "Sugars not on file",
 * "Not counted. The real score could be lower." Null when nothing is missing.
 */
export function missingRow(e: EverydayResult): { title: string; detail: string } | null {
  if (e.missing.length === 0) return null;
  return { title: `${sentenceCase(missingList(e.missing))} not on file`, detail: 'Not counted. The real score could be lower.' };
}

/** The note under an everyday food's result. */
export function everydayNote(kind: FoodKind): string {
  return `Scored ${per100(kind)}, like every snack and drink. Protein foods are scored per serving.`;
}

const NEED_WORD: Record<EverydayNeed, string> = { kcal: 'calories', sugarsG: 'sugars', satFatG: 'saturated fat', sodiumMg: 'sodium' };

/** "calories and sodium", for a record that lacks them. */
export function missingList(missing: readonly EverydayNeed[]): string {
  return andList(missing.map((m) => NEED_WORD[m]));
}

// ------------------------------------------------------------------ Gains

export const GAINS_CHIP: Record<ScoreBand, string> = { good: 'Strong', caution: 'Decent', bad: 'Weak' };

export function isCollagenLed(gains: GainsResult): boolean {
  return gains.sources[0]?.id === 'collagen';
}

/**
 * The line under "Gains 78": "20 g protein. Fine." One line, beside the card's chip. A product
 * scored as an everyday food says so: "1 g protein. Not a protein food."
 */
export function gainsLine(gains: GainsResult, proteinG: number, proteinFood = true): string {
  if (!proteinFood) return `${grams(proteinG)} protein. Not a protein food.`;
  if (isCollagenLed(gains)) return 'Mostly collagen.';
  const verdict = gains.band === 'good' ? 'Solid.' : gains.band === 'caution' ? 'Fine.' : 'Thin.';
  return `${grams(proteinG)} protein. ${verdict}`;
}

const SOURCE_NAME: Record<ProteinSourceId, string> = {
  whey: 'whey',
  milk: 'milk protein',
  casein: 'casein',
  egg: 'egg',
  beef: 'beef protein',
  soy: 'soy',
  potato: 'potato protein',
  pea: 'pea',
  legume: 'legume protein',
  rice: 'rice protein',
  hemp: 'hemp',
  oat: 'oat protein',
  wheat: 'wheat protein',
  nut: 'nut protein',
  seed: 'seed protein',
  collagen: 'collagen',
};

/** The first two protein sources, as a title: "Casein and whey". */
export function sourcesTitle(sources: GainsSource[]): string {
  if (sources.length === 0) return 'Protein source not listed';
  const names = sources.slice(0, 2).map((s) => SOURCE_NAME[s.id]);
  return sentenceCase(names.join(' and '));
}

export function sourceName(source: GainsSource): string {
  return SOURCE_NAME[source.id];
}

export function qualityNote(quality: number, sourceKnown: boolean): string {
  if (!sourceKnown) return 'Not on the label, so it counts at 80 percent';
  if (quality >= 1) return 'Complete protein, counts in full';
  if (quality <= 0) return "Collagen doesn't count toward the score";
  return `Counts at ${Math.round(quality * 100)} percent`;
}

export function capFlag(gains: GainsResult): { title: string; detail: string } | null {
  if (gains.capReasons.length === 0) return null;
  const listed = gains.capReasons.map(sentenceCase).join(', ');
  const creatineOnly = gains.capReasons.every((r) => r.startsWith('creatine'));
  return {
    title: creatineOnly ? 'Lists creatine' : 'Lists free amino acids',
    detail: `${listed}. Label protein can count these, so Gains stops at 70.`,
  };
}

export function comparedWith(category: ProductCategory, fullAt: number): string {
  if (category === 'bar') return `A bar scores 100 at ${fullAt}`;
  if (category === 'powder') return `A powder scores 100 at ${fullAt}`;
  return 'On the all-products scale';
}

/** The "too many lookups" body: this connection's own limit, or Open Food Facts' shared one. */
export function lookupErrorBody(visitor: boolean): string {
  return visitor
    ? "That's a lot of lookups in one minute. Give it a minute, then try again."
    : "Open Food Facts allows 15 lookups a minute for everyone on stack, and they're used up.";
}
