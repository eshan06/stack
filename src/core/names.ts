/**
 * Display names from the label databases. USDA FoodData Central stores most names in capitals
 * ("BSN ULTRA PREMIUM PROTEIN DRINK"), and so do some DSLD and Open Food Facts records; these
 * read as title case, without breaking acronyms, brand spellings, or amounts and units.
 * A name its source already writes in mixed case is kept exactly as the source writes it.
 *
 * Pure TypeScript with no React Native imports, so the server can share it.
 */

/**
 * Spellings no rule can work out from capitals: brand acronyms that contain a vowel, stylized
 * brand names, and the amino acid acronyms supplement names use. Each is matched as whole words
 * anywhere in a name. An acronym with no vowel (BSN, GNC) needs no entry: the rule below keeps it
 * in capitals.
 */
export const SPELLINGS: readonly string[] = [
  'BCAA',
  'BCAAs',
  'EAA',
  'EAAs',
  'EAS',
  'FitCrunch',
  'GoMacro',
  'IQBAR',
  'ISO', // Dymatize ISO 100, and the "ISO" of other isolate names
  'MET-Rx',
  'MuscleTech',
  'RXBAR',
  'think!',
];

/**
 * Brands that are also everyday words: spelled their way only when they are the whole name, as
 * in a brand field, so "ON THE GO" still reads "On the Go"-style title case.
 */
export const WHOLE_NAME_SPELLINGS: readonly string[] = [
  'ON', // Optimum Nutrition
];

/** Units after an amount, written in lower case: "2.5 oz", "12 fl oz", "100ct", "22 g". */
const UNITS = new Set(['G', 'MG', 'MCG', 'KG', 'OZ', 'FL', 'LB', 'LBS', 'ML', 'L', 'CT', 'PK', 'PC', 'PCS', 'CAL', 'KCAL', 'TSP', 'TBSP']);

/** Abbreviated titles with no vowel that are still written in title case. */
const TITLES = new Set(['MR', 'MRS', 'MS', 'DR', 'JR', 'SR', 'ST']);

/** A vowel, accented or not ("CRÈME", "AÇAÍ"). */
const VOWEL = /[AEIOUY]/;
const hasVowel = (word: string) => VOWEL.test(word.normalize('NFD'));
/** Lower case, with the dotted capital I ("JİMMY") read as a plain i. */
const lower = (s: string) => s.toLowerCase().replace(/i\u0307/g, 'i');
const title = (word: string) => word[0] + lower(word.slice(1));
/** One word: letters, accented or not, and digits. */
const WORD = /[\p{L}\p{N}]+/gu;
/** What can come before a word that starts with a capital: nothing, a space, or punctuation between words. */
const STARTS_WORD = /^$|[\s([{/\-&+,.;"“]/;
const escape = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

/** Where each brand spelling sits in a capitalized name, as [start, end, spelling]. */
function brandSpans(upper: string): [number, number, string][] {
  const spans: [number, number, string][] = [];
  for (const spelling of SPELLINGS) {
    const re = new RegExp(`(?<![\\p{L}\\p{N}])${escape(spelling.toUpperCase())}(?![\\p{L}\\p{N}])`, 'gu');
    for (const m of upper.matchAll(re)) spans.push([m.index, m.index + m[0].length, spelling]);
  }
  return spans;
}

/**
 * One word of a capitalized name, in display case. `before` is the character in front of it and
 * `afterAmount` says whether it follows a number (or a unit that follows one).
 */
function wordCase(word: string, before: string, afterAmount: boolean): string {
  if (afterAmount && UNITS.has(word)) return lower(word);
  // An amount with its unit, or an ordinal: "100CT", "7G", "2ND".
  if (/^\p{N}/u.test(word)) return lower(word);
  // Letters and digits: vitamins and product codes such as B12, D3, PB2, ISO100 stay in capitals;
  // a word with a digit in it ("REDCON1", "LEAN1") reads as a word.
  if (/\p{N}/u.test(word)) {
    const code = (word.match(/\p{L}+/gu) ?? []).every((run) => run.length <= 3 || !hasVowel(run));
    return code ? word : title(word);
  }
  // Inside a word: the "s" of "KELLOGG'S", the "n" of "COOKIES 'N CREAM", "FA!RLIFE", ":RATIO".
  if (!STARTS_WORD.test(before)) return lower(word);
  if (TITLES.has(word)) return title(word);
  // No vowel at all: an acronym such as BSN, GNC, BBQ or PB.
  if (word.length > 1 && !hasVowel(word)) return word;
  return title(word);
}

/** A display name from a database name, or null when it is empty. */
export function tidyName(value: string | null | undefined): string | null {
  const t = value?.trim();
  if (!t) return null;
  if (/\p{Ll}/u.test(t)) return t;
  const whole = WHOLE_NAME_SPELLINGS.find((s) => s.toUpperCase() === t);
  if (whole) return whole;

  const spans = brandSpans(t);
  let afterAmount = false;
  return t.replace(WORD, (word, at: number) => {
    const span = spans.find(([start, end]) => at >= start && at < end);
    const out = span ? span[2].slice(at - span[0], at - span[0] + word.length) : wordCase(word, t[at - 1] ?? '', afterAmount);
    afterAmount = /^\p{N}+$/u.test(word) || (afterAmount && UNITS.has(word));
    return out;
  });
}
