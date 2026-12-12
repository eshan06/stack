/**
 * No-price swaps: cleaner products from the public label databases that have no checked price.
 *
 * Where they come from: USDA FoodData Central Branded Foods and NIH DSLD only, never Open Food
 * Facts or photographed labels. A server-side build reads both bulk downloads and keeps a label
 * when it
 * - is current: USDA's newest record for the barcode, not marked discontinued and published in
 *   the last 4 years; or a DSLD label marked on the market and entered or updated in the last
 *   4 years,
 * - is complete: protein, calories, added sugars, saturated fat, sodium and an ingredient list
 *   (a missing line could only flatter its Clean score),
 * - is clearly a bar, powder or shake: its USDA category is one of that kind's categories and
 *   its name or serving says so, which keeps out protein chips and ice-cream bars filed under
 *   bars; or a DSLD label that reads as a pre-workout,
 * - names a protein source, so it has a protein form (foods only),
 * and keeps one of each set of identical labels sold under several store brands.
 *
 * The server stores each one scored with this engine and the current rules, re-scores them when
 * the rules change, and serves them per category and protein form. The phone scores what it
 * receives again with its own engine, so the avoid list applies, and keeps only those that pass
 * the same tests as a priced pick. They rank by Clean, then Gains (pre-workouts: Clean, then
 * safety checks passed).
 *
 * "Search for it" is a plain Google web search for the brand and name: no affiliate code, and
 * never Amazon.
 *
 * Pure TypeScript with no React Native imports, so the server can share it.
 */
import {
  catalogProduct,
  catalogSupplement,
  isPreworkout,
  type FoodCategory,
  type FoodLabel,
  type LabelRef,
  type PreworkoutLabel,
  type ProteinForm,
  type SwapCategory,
  type SwapRules,
} from './catalog';
import { normalizeBarcode } from './barcode';
import { computeClean, EMPTY_AVOID_LIST, isPartlyLabeled, type AvoidList, type CleanResult } from './clean';
import { parseDsldLabel, type DsldLabel } from './dsld';
import { computeGains, isUnscorable, type GainsResult } from './gains';
import { tidyName } from './names';
import type { Product } from './product';
import { findProteinSources } from './proteinSources';
import type { Rules } from './rules';
import { computeSafety, type SafetyCard } from './safety';
import { cleanInputFromSupplement, parseDsldSupplement } from './supplement';
import { proteinFormOf, swapCategoryFor, type Swaps } from './swaps';
import { parseFdcFood, type FdcFood } from './usda';

/** How many years a label stays current after its source last published it. */
export const LABEL_MAX_AGE_YEARS = 4;
/** No-price picks the Swaps list shows under the priced ones; "See all" shows the rest. */
export const NO_PRICE_PREVIEW = 2;
/** The most no-price picks "See all" lists. */
export const NO_PRICE_MAX = 50;
/** The most candidates the API returns for one request: the phone re-scores and keeps the best. */
export const CANDIDATES_SERVED = 200;

/**
 * USDA categories a candidate of each kind must be filed under. A bar must also say "bar" in
 * its name or serving, a powder "powder", "drink mix", "whey", "isolate" or "scoop", and a shake
 * a drink word or a bottle size.
 */
export const USDA_CATEGORIES: Record<FoodCategory, readonly string[]> = {
  bar: ['Snack, Energy & Granola Bars', 'Cereal/Muesli Bars', 'Wrapped Snacks - Nut Bars', 'Wrapped Snacks - Muesli Bars'],
  powder: ['Powdered Drinks', 'Energy, Protein & Muscle Recovery Drinks', 'Meal Replacement Supplements', 'Drinks - Powdered', 'Weight Control'],
  shake: [
    'Energy, Protein & Muscle Recovery Drinks',
    'Milk',
    'Plant Based Milk',
    'Meal Replacement Supplements',
    'Breakfast Drinks',
    'Non Alcoholic Beverages  Ready to Drink',
    'Weight Control',
  ],
};

const CATEGORY_WORD: Record<FoodCategory, RegExp> = {
  bar: /\bbars?\b/,
  powder: /\b(powder|drink mix|whey|isolate|scoops?)\b/,
  shake: /\b(shakes?|drinks?|milk|smoothies?|fl\.? ?oz|ml|bottles?|cartons?|cans?)\b/,
};

/** A label from USDA or DSLD that a no-price swap can be: the shape the API serves. */
export type Candidate = {
  /** Canonical barcode; "dsld-<id>" for a DSLD label printed without one. */
  code: string;
  brand: string;
  /** The label's name, brand first, title-cased, with a flavor the name already says dropped. */
  name: string;
  /** The serving as printed, such as "1 bar (60 g)". */
  serving: string | null;
  category: SwapCategory;
  /** Null for pre-workouts. */
  proteinForm: ProteinForm | null;
  source: LabelRef;
  /** The day the source last published or updated this label, YYYY-MM-DD. */
  labelDate: string;
  label: FoodLabel | PreworkoutLabel;
};

export type FoodCandidate = Candidate & { category: FoodCategory; proteinForm: ProteinForm; label: FoodLabel };
export type PreworkoutCandidate = Candidate & { category: 'preworkout'; proteinForm: null; label: PreworkoutLabel };

export const isFoodCandidate = (c: Candidate): c is FoodCandidate => c.category !== 'preworkout';

/** Why a label is not a candidate, for the build report. */
export type CandidateSkip =
  | 'discontinued'
  | 'off-market'
  | 'stale'
  | 'incomplete'
  | 'not-a-swap-kind'
  | 'category-mismatch'
  | 'incomplete-label'
  | 'no-protein-source';

export type CandidateOutcome = { ok: true; candidate: Candidate } | { ok: false; skip: CandidateSkip };

/** The earliest label date still current on `today`, YYYY-MM-DD. */
export function freshSince(today: Date): string {
  const d = new Date(Date.UTC(today.getFullYear() - LABEL_MAX_AGE_YEARS, today.getMonth(), today.getDate()));
  return d.toISOString().slice(0, 10);
}

const day = (value: string | undefined | null): string | null => (value && /^\d{4}-\d{2}-\d{2}/.test(value) ? value.slice(0, 10) : null);

/**
 * A display name from a database name: title case for names stored in capitals, a trailing
 * flavor the name already says dropped ("Vanilla Whey Protein Powder, Vanilla"), and the brand
 * in front unless the name already starts with it.
 */
export function candidateName(description: string, brand: string | null): string {
  let name = description.trim().replace(/\s+/g, ' ');
  const comma = name.lastIndexOf(', ');
  if (comma > 0) {
    const head = name.slice(0, comma).toLowerCase();
    const tail = name.slice(comma + 2).toLowerCase();
    const words = tail.split(/[\s,;&]+/).filter(Boolean);
    if (words.length > 0 && words.every((w) => head.includes(w))) name = name.slice(0, comma);
  }
  const tidy = tidyName(name) ?? name;
  if (!brand) return tidy;
  return tidy.toLowerCase().startsWith(brand.toLowerCase()) ? tidy : `${brand} ${tidy}`;
}

function completeFoodLabel(p: Product): FoodLabel | null {
  if (p.addedSugarG === null || p.satFatG === null || p.sodiumMg === null || p.ingredients === null) return null;
  return {
    proteinG: p.proteinG,
    kcal: p.kcal,
    addedSugarG: p.addedSugarG,
    satFatG: p.satFatG,
    sodiumMg: p.sodiumMg,
    sugarAlcoholG: p.sugarAlcoholG,
    ingredients: p.ingredients,
    // What an everyday food is scored on; a label without them can still be a protein food.
    ...(p.per100g ? { servingG: p.servingG ?? null, per100g: p.per100g, kind: p.kind ?? 'food' } : {}),
  };
}

/** A USDA record as the bulk download gives it: the search fields and the date fields. */
export type FdcBulkFood = FdcFood & { discontinuedDate?: string; modifiedDate?: string; availableDate?: string };

/**
 * A USDA FoodData Central record as a candidate. `food` must be the newest record for its
 * barcode (the build keeps one per barcode).
 */
export function candidateFromFdc(food: FdcBulkFood, today: Date): CandidateOutcome {
  const code = normalizeBarcode(food.gtinUpc ?? '')?.code;
  if (!code) return { ok: false, skip: 'incomplete' };
  if (day(food.discontinuedDate)) return { ok: false, skip: 'discontinued' };
  const published = day(food.publishedDate);
  if (!published || published < freshSince(today)) return { ok: false, skip: 'stale' };
  const parsed = parseFdcFood(code, food);
  if (parsed.kind !== 'product') return { ok: false, skip: 'incomplete' };
  const p = parsed.product;
  const category = swapCategoryFor(p);
  if (category === null) return { ok: false, skip: 'not-a-swap-kind' };
  const words = `${(food.description ?? '').toLowerCase()} | ${(food.householdServingFullText ?? '').toLowerCase()}`;
  if (!USDA_CATEGORIES[category].includes(food.foodCategory ?? '') || !CATEGORY_WORD[category].test(words)) {
    return { ok: false, skip: 'category-mismatch' };
  }
  const label = completeFoodLabel(p);
  if (!label) return { ok: false, skip: 'incomplete-label' };
  const proteinForm = proteinFormOf({ sources: findProteinSources(label.ingredients) });
  if (proteinForm === null) return { ok: false, skip: 'no-protein-source' };
  const brand = tidyName(food.brandName) ?? tidyName(food.brandOwner) ?? '';
  return {
    ok: true,
    candidate: {
      code,
      brand,
      name: candidateName(food.description ?? '', brand || null),
      serving: p.servingLabel,
      category,
      proteinForm,
      source: { kind: 'usda', fdcId: food.fdcId },
      labelDate: published,
      label,
    },
  };
}

/** The newest date a DSLD label carries: its entry date or any later event. */
export function dsldLabelDate(label: DsldLabel): string | null {
  const dates = [day(label.entryDate), ...(label.events ?? []).map((e) => day(e.date))].filter((d): d is string => d !== null);
  return dates.length > 0 ? dates.sort().at(-1)! : null;
}

/**
 * Whether a label's name or statements say it is taken before training. The pre-workout test
 * (two or more pre-workout ingredients) also matches fat burners, amino blends and single
 * amino acids, which are fine to score when scanned but are not a pre-workout to offer.
 */
const PREWORKOUT_WORDS = /pre[- ]?(work[- ]?out|train|game|lift|exercise)|\bpre\b|\bpump\b|\bworkout\b|nitric oxide/i;

export function callsItselfPreworkout(label: Pick<DsldLabel, 'fullName' | 'statements'>): boolean {
  const statements = (label.statements ?? []).map((s) => s.notes ?? '').join(' ');
  return PREWORKOUT_WORDS.test(`${label.fullName ?? ''} ${statements}`);
}

/** An NIH DSLD label as a candidate: a pre-workout, or a protein bar, powder or shake. */
export function candidateFromDsld(label: DsldLabel, rules: Pick<SwapRules, 'preworkoutTerms'>, today: Date): CandidateOutcome {
  if (label.offMarket) return { ok: false, skip: 'off-market' };
  const labelDate = dsldLabelDate(label);
  if (!labelDate || labelDate < freshSince(today)) return { ok: false, skip: 'stale' };
  const code = normalizeBarcode(label.upcSku ?? '')?.code ?? `dsld-${label.id}`;
  const brand = tidyName(label.brandName) ?? '';
  const name = candidateName(label.fullName ?? '', brand || null);
  const source: LabelRef = { kind: 'dsld', id: label.id };

  const supplement = parseDsldSupplement(code, label);
  if (isPreworkout(supplement, rules)) {
    if (!callsItselfPreworkout(label)) return { ok: false, skip: 'not-a-swap-kind' };
    const preworkout: PreworkoutLabel = {
      servingG: supplement.servingG,
      servingWord: supplement.servingWord,
      rows: supplement.rows,
      otherIngredients: supplement.otherIngredients,
      statements: supplement.statements,
    };
    if (preworkout.rows.length === 0) return { ok: false, skip: 'incomplete-label' };
    return { ok: true, candidate: { code, brand, name, serving: supplement.servingLabel, category: 'preworkout', proteinForm: null, source, labelDate, label: preworkout } };
  }

  const parsed = parseDsldLabel(code, label);
  if (parsed.kind !== 'product') return { ok: false, skip: 'incomplete' };
  const category = swapCategoryFor(parsed.product);
  if (category === null) return { ok: false, skip: 'not-a-swap-kind' };
  const food = completeFoodLabel(parsed.product);
  if (!food) return { ok: false, skip: 'incomplete-label' };
  const proteinForm = proteinFormOf({ sources: findProteinSources(food.ingredients) });
  if (proteinForm === null) return { ok: false, skip: 'no-protein-source' };
  return { ok: true, candidate: { code, brand, name, serving: parsed.product.servingLabel, category, proteinForm, source, labelDate, label: food } };
}

/**
 * What makes two labels the same product for the list: the same kind and the same printed
 * numbers and ingredients, whatever brand sells it.
 */
export function labelKey(c: Candidate): string {
  const words = (s: string | null) => (s ?? '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
  if (isFoodCandidate(c)) {
    const l = c.label;
    return ['food', c.category, l.proteinG, l.kcal, l.addedSugarG, l.satFatG, l.sodiumMg, l.sugarAlcoholG, words(l.ingredients)].join('|');
  }
  const l = c.label as PreworkoutLabel;
  return ['preworkout', JSON.stringify(l.rows), words(l.otherIngredients)].join('|');
}

const newer = (a: Candidate, b: Candidate) => a.labelDate > b.labelDate || (a.labelDate === b.labelDate && a.code < b.code);

/**
 * One of each set of identical labels, and one of each name (a list showing the same name twice
 * reads as a mistake): the most recently published, then the lowest code.
 */
export function dedupeCandidates(list: Candidate[]): Candidate[] {
  const pass = (items: Candidate[], key: (c: Candidate) => string) => {
    const best = new Map<string, Candidate>();
    for (const c of items) {
      const k = key(c);
      const kept = best.get(k);
      if (!kept || newer(c, kept)) best.set(k, c);
    }
    return [...best.values()];
  };
  const byName = (c: Candidate) => `${c.category}|${c.name.toLowerCase()}`;
  return pass(pass(list, labelKey), byName).sort((a, b) => a.code.localeCompare(b.code));
}

// ---------------------------------------------------------------- scoring

/** A candidate as a scanned product, so the same engine scores it. */
export function candidateProduct(c: FoodCandidate): Product {
  return catalogProduct({ ...c, serving: c.serving ?? '' });
}

export function candidateSupplement(c: PreworkoutCandidate) {
  return catalogSupplement({ ...c, serving: c.serving ?? '' });
}

const hasBannedStimulant = (card: SafetyCard) => card.checks.some((c) => c.id === 'stimulants' && c.status === 'fail');

/**
 * Bump when a change to this engine's code (not the rules data) changes a candidate's protein
 * form or scores, so the server scores every stored candidate again.
 */
export const CANDIDATE_ENGINE = 2;

/** What the stored scores were worked out with: the rules version and the engine. */
export function scoredWith(rules: Pick<Rules, 'version'>): string {
  return `${rules.version}/${CANDIDATE_ENGINE}`;
}

/** The scores the server stores with a candidate: the standard Clean (no avoid list) and the second test's number. */
export type CandidateScores = {
  clean: number | null;
  gains: number | null;
  safetyPassed: number | null;
  bannedStimulant: boolean;
};

export function scoreCandidate(c: Candidate, rules: Rules): CandidateScores {
  if (isFoodCandidate(c)) {
    const product = candidateProduct(c);
    const clean = computeClean(product, rules.clean);
    const gains = computeGains(product, rules.gains);
    return {
      // A label missing a line could only flatter its score, so it is never offered (docs/swaps.md).
      clean: isUnscorable(clean) || isPartlyLabeled(clean) ? null : clean.score,
      gains: isUnscorable(gains) ? null : gains.score,
      safetyPassed: null,
      bannedStimulant: false,
    };
  }
  const label = candidateSupplement(c as PreworkoutCandidate);
  const clean = computeClean(cleanInputFromSupplement(label), rules.clean);
  const safety = computeSafety(label, rules.safety);
  return {
    clean: isUnscorable(clean) ? null : clean.score,
    gains: null,
    safetyPassed: safety?.passed ?? null,
    bannedStimulant: safety ? hasBannedStimulant(safety) : false,
  };
}

/** One stored candidate: the columns of the candidates table. */
export type CandidateRow = {
  code: string;
  category: SwapCategory;
  protein_form: ProteinForm | null;
  label_date: string;
  doc: string;
  clean: number | null;
  gains: number | null;
  safety_passed: number | null;
  banned_stimulant: 0 | 1;
  scored_with: string;
};

/**
 * A candidate scored for storage. Its protein form is worked out again too, from its
 * ingredients, so a change to how protein sources are read reaches stored rows.
 */
export function candidateRow(c: Candidate, rules: Rules): CandidateRow {
  const candidate = isFoodCandidate(c)
    ? { ...c, proteinForm: proteinFormOf({ sources: findProteinSources(c.label.ingredients) }) ?? c.proteinForm }
    : c;
  const s = scoreCandidate(candidate, rules);
  return {
    code: candidate.code,
    category: candidate.category,
    protein_form: candidate.proteinForm,
    label_date: candidate.labelDate,
    doc: JSON.stringify(candidate),
    clean: s.clean,
    gains: s.gains,
    safety_passed: s.safetyPassed,
    banned_stimulant: s.bannedStimulant ? 1 : 0,
    scored_with: scoredWith(rules),
  };
}

// ---------------------------------------------------------------- the API

/** What GET /v1/candidates/... answers. */
export type CandidatesResponse = {
  rulesVersion: string;
  category: SwapCategory;
  form: ProteinForm | null;
  /** Candidates of this kind with a Clean score. */
  total: number;
  /** cleanCounts[n] is how many score n on the standard Clean, so the phone can count those above yours. */
  cleanCounts: number[];
  /** How many clear the second test: Gains at least the one asked, or more checks passed than asked and no banned stimulant. */
  passSecond: number;
  /** Standard Clean at least the catalog minimum and the second test cleared, best Clean first, at most CANDIDATES_SERVED. */
  candidates: Candidate[];
};

/**
 * The API path for a scan's candidates. It carries only what the label says (Gains, or checks
 * passed), never the Clean score: that one uses the avoid list, which stays on the phone.
 */
export function candidatesPath(swaps: Pick<Swaps, 'category' | 'form' | 'yours'>): string {
  if (swaps.category === 'preworkout') return `/v1/candidates/preworkout?passed=${swaps.yours.safety?.passed ?? 0}`;
  return `/v1/candidates/${swaps.category}/${swaps.form}?gains=${swaps.yours.gains?.score ?? 0}`;
}

/** A response body as a CandidatesResponse, or null when it is not one. */
export function parseCandidatesResponse(body: unknown): CandidatesResponse | null {
  if (typeof body !== 'object' || body === null) return null;
  const b = body as Partial<CandidatesResponse>;
  const okCounts = Array.isArray(b.cleanCounts) && b.cleanCounts.length === 101 && b.cleanCounts.every((n) => Number.isInteger(n) && n >= 0);
  if (typeof b.rulesVersion !== 'string' || !Number.isInteger(b.total) || !Number.isInteger(b.passSecond) || !okCounts || !Array.isArray(b.candidates)) {
    return null;
  }
  const candidates = b.candidates.filter(isCandidate);
  return { ...(b as CandidatesResponse), candidates };
}

function isCandidate(c: unknown): c is Candidate {
  if (typeof c !== 'object' || c === null) return false;
  const x = c as Partial<Candidate>;
  if (typeof x.code !== 'string' || typeof x.brand !== 'string' || typeof x.name !== 'string' || typeof x.labelDate !== 'string') return false;
  if (typeof x.label !== 'object' || x.label === null || typeof x.source !== 'object' || x.source === null) return false;
  if (x.category === 'preworkout') return Array.isArray((x.label as PreworkoutLabel).rows);
  const l = x.label as FoodLabel;
  return (
    (x.category === 'bar' || x.category === 'powder' || x.category === 'shake') &&
    typeof l.proteinG === 'number' &&
    typeof l.kcal === 'number' &&
    typeof l.ingredients === 'string'
  );
}

/**
 * The database's part of the counts on "No better swap yet": how many it checked, how many
 * clear the Clean test (above `above` and at least `atLeast`, on the standard Clean score: the
 * API never learns your avoid list) and how many clear the second test.
 */
export function databaseCounts(response: CandidatesResponse, above: number | null, atLeast: number): { checked: number; passClean: number; passSecond: number } {
  const floor = Math.max(atLeast, above === null ? 0 : above + 1);
  const passClean = response.cleanCounts.slice(floor).reduce((a, b) => a + b, 0);
  return { checked: response.total, passClean, passSecond: response.passSecond };
}

// ---------------------------------------------------------------- picks on the phone

export type NoPricePick = {
  candidate: Candidate;
  /** Your Clean score for this pick, with your avoid list. */
  clean: CleanResult;
  gains: GainsResult | null;
  safety: SafetyCard | null;
};

/**
 * The no-price picks for a scan: the candidates the API sent, scored again here with your avoid
 * list, that pass the same tests as a priced pick and are not already in the priced list. Best
 * first, at most NO_PRICE_MAX.
 */
export function findNoPriceSwaps(
  swaps: Swaps,
  candidates: Candidate[],
  rules: Rules,
  minClean: number,
  exclude: ReadonlySet<string>,
  avoid: AvoidList = EMPTY_AVOID_LIST,
): NoPricePick[] {
  const { yours } = swaps;
  const picks: NoPricePick[] = [];
  const seen = new Set<string>();
  for (const c of candidates) {
    if (exclude.has(c.code) || seen.has(c.code)) continue;
    if (c.category !== swaps.category || c.proteinForm !== swaps.form) continue;
    if (isFoodCandidate(c)) {
      if (!yours.clean || !yours.gains) continue;
      const product = candidateProduct(c);
      const clean = computeClean(product, rules.clean, avoid);
      const gains = computeGains(product, rules.gains);
      if (isUnscorable(clean) || isUnscorable(gains) || isPartlyLabeled(clean)) continue;
      if (clean.yourScore <= yours.clean.yourScore || clean.yourScore < minClean || gains.score < yours.gains.score) continue;
      picks.push({ candidate: c, clean, gains, safety: null });
    } else {
      if (!yours.safety) continue;
      const label = candidateSupplement(c as PreworkoutCandidate);
      const clean = computeClean(cleanInputFromSupplement(label), rules.clean, avoid);
      const safety = computeSafety(label, rules.safety);
      if (isUnscorable(clean) || !safety) continue;
      const cleanEnough = clean.yourScore >= minClean && (yours.clean === null || clean.yourScore >= yours.clean.yourScore);
      if (!cleanEnough || safety.passed <= yours.safety.passed || hasBannedStimulant(safety)) continue;
      picks.push({ candidate: c, clean, gains: null, safety });
    }
    seen.add(c.code);
  }
  picks.sort(
    (a, b) =>
      b.clean.yourScore - a.clean.yourScore ||
      (b.gains?.score ?? 0) - (a.gains?.score ?? 0) ||
      (b.safety?.passed ?? 0) - (a.safety?.passed ?? 0) ||
      b.candidate.labelDate.localeCompare(a.candidate.labelDate) ||
      a.candidate.code.localeCompare(b.candidate.code),
  );
  return picks.slice(0, NO_PRICE_MAX);
}

/** "Search for it": a plain Google web search for the brand and the name. */
export function searchLink(c: Pick<Candidate, 'brand' | 'name'>): string {
  const query = c.name.toLowerCase().startsWith(c.brand.toLowerCase()) ? c.name : `${c.brand} ${c.name}`;
  return `https://www.google.com/search?q=${encodeURIComponent(query.trim())}`;
}

/** "USDA" or "NIH DSLD", for the list's source line. */
export function sourceShortName(source: LabelRef): string {
  return source.kind === 'usda' ? 'USDA' : 'NIH DSLD';
}

/** The full name of the label database, for the detail screen. */
export function sourceLongName(source: LabelRef): string {
  return source.kind === 'usda' ? 'USDA FoodData Central' : 'NIH Dietary Supplement Label Database';
}
