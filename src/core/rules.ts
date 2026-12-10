/**
 * The scoring rules as data: every number, threshold, ingredient list and line of wording the
 * Gains and Clean scores use, read from rules/rules.json. The app ships a copy for its first
 * launch and then fetches the current one from the server, so a weight can change without an
 * app release. Rules are numbers, lists and words only, never code (App Store rule 2.5.2).
 *
 * parseRules checks a rules document before anything uses it: a copy that fails is refused
 * and the last good copy stays in use.
 *
 * Pure TypeScript with no React Native imports, so the server can share it.
 */
import type { ProductCategory } from './product';
import { PROTEIN_SOURCE_IDS, type QualityRules } from './proteinSources';

/** The rules document format this code understands. A breaking change bumps it. */
export const RULES_SCHEMA = 1;

export type EvidenceGrade = 'opinion' | 'weak' | 'moderate' | 'strong';

/** Weakest to strongest, as the evidence meters show them. */
export const EVIDENCE_GRADES: readonly EvidenceGrade[] = ['opinion', 'weak', 'moderate', 'strong'];

export type Source = { title: string; detail: string; url: string };

export type Evidence = { grade: EvidenceGrade; label: string; note: string };

export type Range = { zeroAt: number; fullAt: number };
export type GainsPart = Range & { points: number };

export type GainsRuleText = {
  id: string;
  title: string;
  summary: string;
  evidence: Evidence;
  sources: Source[];
};

export type GainsRules = {
  parts: { density: GainsPart; perServing: GainsPart; leucine: GainsPart };
  spikingCap: number;
  categoryScale: Record<ProductCategory, Range>;
  quality: QualityRules;
  rules: GainsRuleText[];
};

export type NutrientKey = 'addedSugarG' | 'satFatG' | 'sodiumMg' | 'sugarAlcoholG';
export const NUTRIENT_KEYS: readonly NutrientKey[] = ['addedSugarG', 'satFatG', 'sodiumMg', 'sugarAlcoholG'];

/**
 * always: part of everyone's score.
 * switchable: part of the standard score; a user can switch it off for their own score.
 * opt-in: never in the standard score; counts on a user's own score once they pick it.
 */
export type RuleApplies = 'always' | 'switchable' | 'opt-in';
export type RuleGroup = 'nutrients' | 'additives' | 'sweeteners' | 'preferences';

type CleanRuleBase = {
  id: string;
  applies: RuleApplies;
  /** Opt-in rules that still show a note when they match and are not picked. */
  infoAlways?: boolean;
  group: RuleGroup;
  title: string;
  pointsText: string;
  /** Why the rule exists and what it deducts, in "we rate" wording. */
  why: string;
  /** An extra factual line, such as the regulator's own view. */
  note?: string;
  /** The note shown when an opt-in rule matches but is not picked. */
  info?: string;
  evidence: Evidence;
  /** Short source names for the method's rule list. */
  sourcesShort: string;
  sources: Source[];
  /** Wording for the Avoid list screen; required for switchable and opt-in rules. */
  avoid?: { title: string; detail: string };
};

export type NutrientRule = CleanRuleBase & {
  kind: 'nutrient';
  nutrient: NutrientKey;
  unit: 'g' | 'mg';
  /** Low at this much or less per serving. */
  lowMax: number;
  /** High at this much or more per serving. */
  highMin: number;
  points: { medium: number; high: number };
};

export type NutrientMinRule = CleanRuleBase & {
  kind: 'nutrient-min';
  nutrient: NutrientKey;
  unit: 'g' | 'mg';
  /** Matches at this much or more per serving. */
  min: number;
  points: number;
};

export type MatchName = {
  /** How the ingredient is named on screen, as it would read mid-sentence. */
  name: string;
  /** Words that name it anywhere in the ingredient list. */
  terms: string[];
  /** Words that name it only inside an oil, such as "sunflower" in "vegetable oil (sunflower)". */
  inOil?: string[];
};

export type IngredientRule = CleanRuleBase & {
  kind: 'ingredient';
  points: number;
  match: { names: MatchName[] };
};

export type CleanRule = NutrientRule | NutrientMinRule | IngredientRule;

/** Low at `low` or less, high above `high`. */
export type LevelCutoff = { low: number; high: number };

/** The UK front-of-pack cut-offs for one kind of product, per 100 g or 100 mL. */
export type LevelCutoffs = {
  sugarsG: LevelCutoff;
  satFatG: LevelCutoff;
  saltG: LevelCutoff;
  /** Also high when a serving bigger than `above` grams or mL holds more than these. */
  portion: { above: number; sugarsG: number; satFatG: number; saltG: number };
};

/** A point on the line from the formula's points to the 0 to 100 score: [points, score]. */
export type ScoreAnchor = [number, number];

/**
 * The everyday score: the published Nutri-Score 2023 formula, per 100 g or 100 mL, placed on
 * the 0 to 100 scale. Every threshold earns one point for each value it is above, as the
 * formula's tables do; the saturated fat share earns one for each it reaches.
 */
export type EverydayRules = {
  id: string;
  title: string;
  pointsText: string;
  sourcesShort: string;
  why: string;
  note?: string;
  evidence: Evidence;
  sources: Source[];
  /** A product with at least this much protein per 100 kcal is a protein food. */
  proteinFoodAt: number;
  nutriScore: {
    energyKj: { food: number[]; beverage: number[] };
    /** Fats, oils, nuts and seeds: energy from saturated fat (37 kJ a gram). */
    energyFromSatFatKj: number[];
    sugarsG: { food: number[]; beverage: number[] };
    satFatG: number[];
    /** Fats, oils, nuts and seeds: saturated fat as a percent of all fat. */
    satFatSharePct: number[];
    saltG: number[];
    /** Points a drink gets for listing a non-nutritive sweetener. */
    sweetenerPoints: number;
    proteinG: { food: number[]; beverage: number[] };
    fiberG: number[];
    /** [percent, points]: the points of the highest percent the share is above. */
    fvlPct: { food: ScoreAnchor[]; beverage: ScoreAnchor[] };
    /** Protein counts only when the other points are under this (drinks and cheese always). */
    proteinCountsBelow: { food: number; fat: number };
    /** The most protein points a product led by red meat can get. */
    redMeatProteinMax: number;
  };
  /** Nutri-Score points to the 0 to 100 score, joined by straight lines; cheese uses food's. */
  toScore: { food: ScoreAnchor[]; fat: ScoreAnchor[]; beverage: ScoreAnchor[] };
  /** The words on the result: low, medium or high. */
  levels: { food: LevelCutoffs; beverage: LevelCutoffs; energyPoints: { low: number; high: number } };
};

export type CleanRules = { start: number; floor: number; everyday: EverydayRules; rules: CleanRule[] };

// ---------------------------------------------------------------- supplement safety checks

export type SafetyCheckId = 'certification' | 'heavyMetals' | 'blend' | 'caffeine' | 'stimulants';
export const SAFETY_CHECK_IDS: readonly SafetyCheckId[] = ['certification', 'heavyMetals', 'blend', 'caffeine', 'stimulants'];

/**
 * pass, caution and fail are judgments. none means nobody has published results we can link to.
 * published means a lab or brand publishes results we link to, without judging them.
 */
export type SafetyStatus = 'pass' | 'caution' | 'fail' | 'none' | 'published';
export const SAFETY_STATUSES: readonly SafetyStatus[] = ['pass', 'caution', 'fail', 'none', 'published'];

export type VerdictText = { seal: string; noSeal: string };

export type TestingProgram = { id: string; name: string; terms: string[]; search: Source };

export type CertificationRules = {
  title: string;
  text: Record<
    | 'pass'
    | 'fail'
    | 'failVague'
    | 'noneNamed'
    | 'noneNamedDetail'
    | 'sealDetail'
    | 'claimDetail'
    | 'vagueDetail'
    | 'passNote'
    | 'checkAnyway',
    string
  >;
  why: string;
  lotSteps: { title: string; detail: string }[];
  programs: TestingProgram[];
  /** Programs whose search to offer when the label names none. */
  searchWhenNone: string[];
  /** Words a label uses to claim testing without naming a program; lower case. */
  claimTerms: string[];
  sources: Source[];
};

export type PublishedResults = { id: string; publisher: string; brands: string[]; source: Source };

export type HeavyMetalsRules = {
  title: string;
  text: Record<
    'none' | 'published' | 'noneNote' | 'publishedNote' | 'brandReports' | 'brandReportsNone' | 'askBrand' | 'askAnyBrand',
    string
  >;
  why: string;
  /** Public lab tests we checked; a product not in them has no public results there. */
  lookedAt: Source[];
  /** Brands that publish results per batch; brands are lower case. */
  published: PublishedResults[];
  sources: Source[];
};

export type BlendRules = {
  title: string;
  text: Record<
    | 'pass'
    | 'passNone'
    | 'cautionOne'
    | 'cautionOneNoTotal'
    | 'cautionMany'
    | 'doseOne'
    | 'doses'
    | 'hiddenAmount'
    | 'memberCount'
    | 'memberOne'
    | 'inside'
    | 'othersListed'
    | 'otherListed'
    | 'more',
    string
  >;
  why: string;
  share: string;
  sources: Source[];
};

/** What names a caffeine source: DSLD ingredient groups, or words in the printed name. */
export type TermMatch = { groups: string[]; terms: string[] };

export type CaffeineRules = {
  title: string;
  passBelowMg: number;
  failAtMg: number;
  dailyMg: number;
  text: Record<
    | 'pass'
    | 'passNone'
    | 'caution'
    | 'cautionUnknown'
    | 'cautionOnlyUnknown'
    | 'cautionOnlyUnknownOne'
    | 'fail'
    | 'noAmount'
    | 'plusUnknown',
    string
  >;
  why: Record<'pass' | 'unknown' | 'caution' | 'fail', string>;
  /** Caffeine itself, counted at its printed amount. */
  compounds: TermMatch;
  /** Plants that carry caffeine; with no caffeine amount of their own they count as unknown. */
  carriers: TermMatch;
  sources: Source[];
};

export type BannedStimulant = TermMatch & { id: string; name: string; says: string; source: Source };

export type StimulantRules = {
  title: string;
  text: Record<'pass' | 'fail' | 'failMany' | 'listedIn' | 'authority', string>;
  why: string;
  list: BannedStimulant[];
  sources: Source[];
};

export type SafetyRules = {
  order: SafetyCheckId[];
  status: Record<SafetyStatus, string>;
  passedText: string;
  verdicts: { stimulant: string; good: VerdictText; caution: VerdictText; bad: VerdictText };
  certification: CertificationRules;
  heavyMetals: HeavyMetalsRules;
  blend: BlendRules;
  caffeine: CaffeineRules;
  stimulants: StimulantRules;
};

export type Rules = {
  schema: typeof RULES_SCHEMA;
  /** Semantic version: the method version people see is its major.minor. */
  version: string;
  /** The date the rules last changed, YYYY-MM-DD. */
  updated: string;
  /** The change log, newest first: every change to a rule is listed here. */
  changes: RuleChange[];
  gains: GainsRules;
  clean: CleanRules;
  /** Supplement safety checks: a list of results, never part of a score. */
  safety: SafetyRules;
};

/** A score the rules make, for a change to say which ones it moved. */
export const SCORE_KINDS = ['clean', 'gains'] as const;
export type ScoreKind = (typeof SCORE_KINDS)[number];

/**
 * One entry in the change log. `scores` names the scores whose numbers the change can move, so
 * Progress draws a method tick only on the chart that changed; empty for a change to neither.
 */
export type RuleChange = { version: string; date: string; summary: string; scores: ScoreKind[] };

export type ParseResult = { ok: true; rules: Rules } | { ok: false; errors: string[] };

// ---------------------------------------------------------------- validation

export type Obj = Record<string, unknown>;

/** Collects every problem in a document, with the path to each. */
export class Checker {
  readonly errors: string[] = [];

  fail(path: string, message: string): void {
    this.errors.push(`${path}: ${message}`);
  }

  obj(value: unknown, path: string): Obj | null {
    if (typeof value === 'object' && value !== null && !Array.isArray(value)) return value as Obj;
    this.fail(path, 'expected an object');
    return null;
  }

  arr(value: unknown, path: string): unknown[] | null {
    if (Array.isArray(value)) return value;
    this.fail(path, 'expected a list');
    return null;
  }

  num(value: unknown, path: string, { min = -Infinity, max = Infinity } = {}): number | null {
    if (typeof value !== 'number' || !Number.isFinite(value)) {
      this.fail(path, 'expected a number');
      return null;
    }
    if (value < min || value > max) {
      this.fail(path, `expected a number from ${min} to ${max}`);
      return null;
    }
    return value;
  }

  str(value: unknown, path: string): string | null {
    if (typeof value === 'string' && value.trim() !== '') return value;
    this.fail(path, 'expected text');
    return null;
  }

  oneOf<T extends string>(value: unknown, options: readonly T[], path: string): T | null {
    if (typeof value === 'string' && (options as readonly string[]).includes(value)) return value as T;
    this.fail(path, `expected one of ${options.join(', ')}`);
    return null;
  }

  range(value: unknown, path: string): void {
    const o = this.obj(value, path);
    if (!o) return;
    const zero = this.num(o.zeroAt, `${path}.zeroAt`);
    const full = this.num(o.fullAt, `${path}.fullAt`);
    if (zero !== null && full !== null && full <= zero) this.fail(path, 'fullAt must be above zeroAt');
  }

  evidence(value: unknown, path: string): void {
    const o = this.obj(value, path);
    if (!o) return;
    this.oneOf(o.grade, EVIDENCE_GRADES, `${path}.grade`);
    this.str(o.label, `${path}.label`);
    this.str(o.note, `${path}.note`);
  }

  sources(value: unknown, path: string): void {
    const list = this.arr(value, path);
    if (!list) return;
    if (list.length === 0) this.fail(path, 'every rule needs at least one source');
    list.forEach((s, i) => {
      const o = this.obj(s, `${path}[${i}]`);
      if (!o) return;
      this.str(o.title, `${path}[${i}].title`);
      this.str(o.detail, `${path}[${i}].detail`);
      const url = this.str(o.url, `${path}[${i}].url`);
      if (url !== null && !/^https:\/\/[^\s]+$/.test(url)) this.fail(`${path}[${i}].url`, 'expected an https link');
    });
  }
}

/** An object whose listed keys are all text. */
function checkTexts(c: Checker, value: unknown, path: string, keys: readonly string[]): Obj | null {
  const o = c.obj(value, path);
  if (o) for (const k of keys) c.str(o[k], `${path}.${k}`);
  return o;
}

/** A list of lower-case words; `allowEmpty` for lists that may be empty. */
function checkTerms(c: Checker, value: unknown, path: string, allowEmpty = false): string[] {
  const list = c.arr(value, path);
  if (!list) return [];
  if (list.length === 0 && !allowEmpty) c.fail(path, 'expected at least one entry');
  return list.flatMap((t, i) => {
    const term = c.str(t, `${path}[${i}]`);
    if (term === null) return [];
    if (term !== term.toLowerCase()) c.fail(`${path}[${i}]`, 'terms are lower case');
    return [term];
  });
}

function checkSource(c: Checker, value: unknown, path: string): void {
  c.sources([value], path);
}

const keysOf = <T extends string>(...keys: T[]) => keys;

function checkSafety(c: Checker, value: unknown): void {
  const s = c.obj(value, 'safety');
  if (!s) return;
  const order = c.arr(s.order, 'safety.order');
  if (order) {
    order.forEach((id, i) => c.oneOf(id, SAFETY_CHECK_IDS, `safety.order[${i}]`));
    for (const id of SAFETY_CHECK_IDS) if (!order.includes(id)) c.fail('safety.order', `is missing ${id}`);
    if (new Set(order).size !== order.length) c.fail('safety.order', 'lists a check twice');
  }
  checkTexts(c, s.status, 'safety.status', SAFETY_STATUSES);
  const passed = c.str(s.passedText, 'safety.passedText');
  if (passed !== null && !(passed.includes('{passed}') && passed.includes('{total}'))) c.fail('safety.passedText', 'needs {passed} and {total}');
  const verdicts = c.obj(s.verdicts, 'safety.verdicts');
  if (verdicts) {
    c.str(verdicts.stimulant, 'safety.verdicts.stimulant');
    for (const k of ['good', 'caution', 'bad']) checkTexts(c, verdicts[k], `safety.verdicts.${k}`, ['seal', 'noSeal']);
  }

  const cert = c.obj(s.certification, 'safety.certification');
  if (cert) {
    const p = 'safety.certification';
    c.str(cert.title, `${p}.title`);
    checkTexts(c, cert.text, `${p}.text`, keysOf('pass', 'fail', 'failVague', 'noneNamed', 'noneNamedDetail', 'sealDetail', 'claimDetail', 'vagueDetail', 'passNote', 'checkAnyway'));
    c.str(cert.why, `${p}.why`);
    const steps = c.arr(cert.lotSteps, `${p}.lotSteps`);
    steps?.forEach((step, i) => checkTexts(c, step, `${p}.lotSteps[${i}]`, ['title', 'detail']));
    const programs = c.arr(cert.programs, `${p}.programs`) ?? [];
    if (programs.length === 0) c.fail(`${p}.programs`, 'expected at least one program');
    const ids = programs.map((prog, i) => {
      const o = c.obj(prog, `${p}.programs[${i}]`);
      if (!o) return null;
      c.str(o.name, `${p}.programs[${i}].name`);
      checkTerms(c, o.terms, `${p}.programs[${i}].terms`);
      checkSource(c, o.search, `${p}.programs[${i}].search`);
      return c.str(o.id, `${p}.programs[${i}].id`);
    });
    const none = c.arr(cert.searchWhenNone, `${p}.searchWhenNone`);
    none?.forEach((id, i) => {
      if (!ids.includes(id as string)) c.fail(`${p}.searchWhenNone[${i}]`, 'expected a program id');
    });
    checkTerms(c, cert.claimTerms, `${p}.claimTerms`);
    c.sources(cert.sources, `${p}.sources`);
  }

  const metals = c.obj(s.heavyMetals, 'safety.heavyMetals');
  if (metals) {
    const p = 'safety.heavyMetals';
    c.str(metals.title, `${p}.title`);
    checkTexts(c, metals.text, `${p}.text`, keysOf('none', 'published', 'noneNote', 'publishedNote', 'brandReports', 'brandReportsNone', 'askBrand', 'askAnyBrand'));
    c.str(metals.why, `${p}.why`);
    c.sources(metals.lookedAt, `${p}.lookedAt`);
    const published = c.arr(metals.published, `${p}.published`);
    published?.forEach((entry, i) => {
      const o = c.obj(entry, `${p}.published[${i}]`);
      if (!o) return;
      c.str(o.id, `${p}.published[${i}].id`);
      c.str(o.publisher, `${p}.published[${i}].publisher`);
      checkTerms(c, o.brands, `${p}.published[${i}].brands`);
      checkSource(c, o.source, `${p}.published[${i}].source`);
    });
    c.sources(metals.sources, `${p}.sources`);
  }

  const blend = c.obj(s.blend, 'safety.blend');
  if (blend) {
    const p = 'safety.blend';
    c.str(blend.title, `${p}.title`);
    checkTexts(c, blend.text, `${p}.text`, keysOf('pass', 'passNone', 'cautionOne', 'cautionOneNoTotal', 'cautionMany', 'doseOne', 'doses', 'hiddenAmount', 'memberCount', 'memberOne', 'inside', 'othersListed', 'otherListed', 'more'));
    c.str(blend.why, `${p}.why`);
    c.str(blend.share, `${p}.share`);
    c.sources(blend.sources, `${p}.sources`);
  }

  const caf = c.obj(s.caffeine, 'safety.caffeine');
  if (caf) {
    const p = 'safety.caffeine';
    c.str(caf.title, `${p}.title`);
    const below = c.num(caf.passBelowMg, `${p}.passBelowMg`, { min: 1 });
    const failAt = c.num(caf.failAtMg, `${p}.failAtMg`, { min: 1 });
    if (below !== null && failAt !== null && failAt <= below) c.fail(p, 'failAtMg must be above passBelowMg');
    c.num(caf.dailyMg, `${p}.dailyMg`, { min: 1 });
    checkTexts(c, caf.text, `${p}.text`, keysOf('pass', 'passNone', 'caution', 'cautionUnknown', 'cautionOnlyUnknown', 'cautionOnlyUnknownOne', 'fail', 'noAmount', 'plusUnknown'));
    checkTexts(c, caf.why, `${p}.why`, ['pass', 'unknown', 'caution', 'fail']);
    for (const k of ['compounds', 'carriers']) {
      const m = c.obj(caf[k], `${p}.${k}`);
      if (!m) continue;
      checkTerms(c, m.groups, `${p}.${k}.groups`);
      checkTerms(c, m.terms, `${p}.${k}.terms`);
    }
    c.sources(caf.sources, `${p}.sources`);
  }

  const stim = c.obj(s.stimulants, 'safety.stimulants');
  if (stim) {
    const p = 'safety.stimulants';
    c.str(stim.title, `${p}.title`);
    checkTexts(c, stim.text, `${p}.text`, keysOf('pass', 'fail', 'failMany', 'listedIn', 'authority'));
    c.str(stim.why, `${p}.why`);
    const list = c.arr(stim.list, `${p}.list`);
    if (list && list.length === 0) c.fail(`${p}.list`, 'expected at least one ingredient');
    list?.forEach((entry, i) => {
      const o = c.obj(entry, `${p}.list[${i}]`);
      if (!o) return;
      c.str(o.id, `${p}.list[${i}].id`);
      c.str(o.name, `${p}.list[${i}].name`);
      checkTerms(c, o.terms, `${p}.list[${i}].terms`);
      checkTerms(c, o.groups, `${p}.list[${i}].groups`, true);
      c.str(o.says, `${p}.list[${i}].says`);
      checkSource(c, o.source, `${p}.list[${i}].source`);
    });
    c.sources(stim.sources, `${p}.sources`);
  }
}

const SEMVER = /^\d+\.\d+\.\d+$/;
const DATE = /^\d{4}-\d{2}-\d{2}$/;
const APPLIES: readonly RuleApplies[] = ['always', 'switchable', 'opt-in'];
const GROUPS: readonly RuleGroup[] = ['nutrients', 'additives', 'sweeteners', 'preferences'];
const CATEGORIES: readonly ProductCategory[] = ['bar', 'powder', 'other'];

function checkGains(c: Checker, value: unknown): void {
  const g = c.obj(value, 'gains');
  if (!g) return;
  const parts = c.obj(g.parts, 'gains.parts');
  if (parts) {
    for (const key of ['density', 'perServing', 'leucine'] as const) {
      c.range(parts[key], `gains.parts.${key}`);
      const part = c.obj(parts[key], `gains.parts.${key}`);
      if (part) c.num(part.points, `gains.parts.${key}.points`, { min: 0, max: 100 });
    }
  }
  c.num(g.spikingCap, 'gains.spikingCap', { min: 0, max: 100 });
  const scale = c.obj(g.categoryScale, 'gains.categoryScale');
  if (scale) for (const cat of CATEGORIES) c.range(scale[cat], `gains.categoryScale.${cat}`);

  const q = c.obj(g.quality, 'gains.quality');
  if (q) {
    c.num(q.unknownSource, 'gains.quality.unknownSource', { min: 0, max: 1 });
    c.num(q.defaultLeucineShare, 'gains.quality.defaultLeucineShare', { min: 0, max: 1 });
    c.num(q.complementaryFloor, 'gains.quality.complementaryFloor', { min: 0, max: 1 });
    const sources = c.obj(q.sources, 'gains.quality.sources');
    if (sources) {
      for (const id of PROTEIN_SOURCE_IDS) {
        const s = c.obj(sources[id], `gains.quality.sources.${id}`);
        if (!s) continue;
        c.num(s.quality, `gains.quality.sources.${id}.quality`, { min: 0, max: 1 });
        c.num(s.leucineShare, `gains.quality.sources.${id}.leucineShare`, { min: 0, max: 1 });
      }
    }
  }

  const rules = c.arr(g.rules, 'gains.rules');
  if (rules) {
    const ids = new Set(rules.map((r) => (r && typeof r === 'object' ? (r as { id?: unknown }).id : undefined)));
    for (const id of ['G1', 'G2', 'G3', 'G4', 'G5']) if (!ids.has(id)) c.fail('gains.rules', `is missing rule ${id}`);
  }
  rules?.forEach((r, i) => {
    const path = `gains.rules[${i}]`;
    const o = c.obj(r, path);
    if (!o) return;
    c.str(o.id, `${path}.id`);
    c.str(o.title, `${path}.title`);
    c.str(o.summary, `${path}.summary`);
    c.evidence(o.evidence, `${path}.evidence`);
    c.sources(o.sources, `${path}.sources`);
  });
}

/** A list of numbers, each above the one before. */
function checkSteps(c: Checker, value: unknown, path: string): void {
  const list = c.arr(value, path);
  if (!list) return;
  if (list.length === 0) c.fail(path, 'expected at least one entry');
  const nums = list.map((v, i) => c.num(v, `${path}[${i}]`));
  for (let i = 1; i < nums.length; i++) {
    const a = nums[i - 1];
    const b = nums[i];
    if (a !== null && b !== null && b <= a) c.fail(path, 'expected each number above the one before');
  }
}

/** A list of [x, y] pairs with x rising; `yRange` bounds y. */
function checkPairs(c: Checker, value: unknown, path: string, yRange: { min: number; max: number }): void {
  const list = c.arr(value, path);
  if (!list) return;
  if (list.length < 2) c.fail(path, 'expected at least two pairs');
  let lastX: number | null = null;
  list.forEach((pair, i) => {
    const p = `${path}[${i}]`;
    if (!Array.isArray(pair) || pair.length !== 2) return c.fail(p, 'expected [x, y]');
    const x = c.num(pair[0], `${p}[0]`);
    c.num(pair[1], `${p}[1]`, yRange);
    if (x !== null && lastX !== null && x <= lastX) c.fail(path, 'expected x to rise');
    if (x !== null) lastX = x;
  });
}

function checkEveryday(c: Checker, value: unknown): void {
  const p = 'clean.everyday';
  const e = c.obj(value, p);
  if (!e) return;
  for (const k of ['id', 'title', 'pointsText', 'sourcesShort', 'why'] as const) c.str(e[k], `${p}.${k}`);
  if (e.note !== undefined) c.str(e.note, `${p}.note`);
  c.evidence(e.evidence, `${p}.evidence`);
  c.sources(e.sources, `${p}.sources`);
  c.num(e.proteinFoodAt, `${p}.proteinFoodAt`, { min: 0, max: 25 });

  const n = c.obj(e.nutriScore, `${p}.nutriScore`);
  if (n) {
    const q = `${p}.nutriScore`;
    for (const k of ['energyKj', 'sugarsG', 'proteinG'] as const) {
      const both = c.obj(n[k], `${q}.${k}`);
      if (both) for (const kind of ['food', 'beverage'] as const) checkSteps(c, both[kind], `${q}.${k}.${kind}`);
    }
    for (const k of ['energyFromSatFatKj', 'satFatG', 'satFatSharePct', 'saltG', 'fiberG'] as const) checkSteps(c, n[k], `${q}.${k}`);
    c.num(n.sweetenerPoints, `${q}.sweetenerPoints`, { min: 0, max: 20 });
    const fvl = c.obj(n.fvlPct, `${q}.fvlPct`);
    if (fvl) for (const kind of ['food', 'beverage'] as const) checkPairs(c, fvl[kind], `${q}.fvlPct.${kind}`, { min: 0, max: 20 });
    const below = c.obj(n.proteinCountsBelow, `${q}.proteinCountsBelow`);
    if (below) for (const kind of ['food', 'fat'] as const) c.num(below[kind], `${q}.proteinCountsBelow.${kind}`);
    c.num(n.redMeatProteinMax, `${q}.redMeatProteinMax`, { min: 0, max: 20 });
  }

  const to = c.obj(e.toScore, `${p}.toScore`);
  if (to) for (const kind of ['food', 'fat', 'beverage'] as const) checkPairs(c, to[kind], `${p}.toScore.${kind}`, { min: 0, max: 100 });

  const levels = c.obj(e.levels, `${p}.levels`);
  if (levels) {
    for (const kind of ['food', 'beverage'] as const) {
      const l = c.obj(levels[kind], `${p}.levels.${kind}`);
      if (!l) continue;
      for (const k of ['sugarsG', 'satFatG', 'saltG'] as const) {
        const cut = c.obj(l[k], `${p}.levels.${kind}.${k}`);
        if (!cut) continue;
        const low = c.num(cut.low, `${p}.levels.${kind}.${k}.low`, { min: 0 });
        const high = c.num(cut.high, `${p}.levels.${kind}.${k}.high`, { min: 0 });
        if (low !== null && high !== null && high <= low) c.fail(`${p}.levels.${kind}.${k}`, 'high must be above low');
      }
      const portion = c.obj(l.portion, `${p}.levels.${kind}.portion`);
      if (portion) for (const k of ['above', 'sugarsG', 'satFatG', 'saltG'] as const) c.num(portion[k], `${p}.levels.${kind}.portion.${k}`, { min: 0 });
    }
    const energy = c.obj(levels.energyPoints, `${p}.levels.energyPoints`);
    if (energy) {
      const low = c.num(energy.low, `${p}.levels.energyPoints.low`, { min: 0 });
      const high = c.num(energy.high, `${p}.levels.energyPoints.high`, { min: 0 });
      if (low !== null && high !== null && high <= low) c.fail(`${p}.levels.energyPoints`, 'high must be above low');
    }
  }
}

function checkCleanRule(c: Checker, value: unknown, path: string): void {
  const o = c.obj(value, path);
  if (!o) return;
  c.str(o.id, `${path}.id`);
  const applies = c.oneOf(o.applies, APPLIES, `${path}.applies`);
  if (o.infoAlways !== undefined && typeof o.infoAlways !== 'boolean') c.fail(`${path}.infoAlways`, 'expected true or false');
  c.oneOf(o.group, GROUPS, `${path}.group`);
  c.str(o.title, `${path}.title`);
  c.str(o.pointsText, `${path}.pointsText`);
  c.str(o.why, `${path}.why`);
  if (o.note !== undefined) c.str(o.note, `${path}.note`);
  if (o.info !== undefined) c.str(o.info, `${path}.info`);
  if (o.infoAlways === true) c.str(o.info, `${path}.info`);
  c.evidence(o.evidence, `${path}.evidence`);
  c.str(o.sourcesShort, `${path}.sourcesShort`);
  c.sources(o.sources, `${path}.sources`);
  if (applies === 'switchable' || applies === 'opt-in' || o.avoid !== undefined) {
    const avoid = c.obj(o.avoid, `${path}.avoid`);
    if (avoid) {
      c.str(avoid.title, `${path}.avoid.title`);
      c.str(avoid.detail, `${path}.avoid.detail`);
    }
  }

  const kind = c.oneOf(o.kind, ['nutrient', 'nutrient-min', 'ingredient'] as const, `${path}.kind`);
  if (kind === 'nutrient' || kind === 'nutrient-min') {
    c.oneOf(o.nutrient, NUTRIENT_KEYS, `${path}.nutrient`);
    c.oneOf(o.unit, ['g', 'mg'] as const, `${path}.unit`);
  }
  if (kind === 'nutrient') {
    const low = c.num(o.lowMax, `${path}.lowMax`, { min: 0 });
    const high = c.num(o.highMin, `${path}.highMin`, { min: 0 });
    if (low !== null && high !== null && high <= low) c.fail(path, 'highMin must be above lowMax');
    const pts = c.obj(o.points, `${path}.points`);
    if (pts) {
      c.num(pts.medium, `${path}.points.medium`, { min: 0, max: 100 });
      c.num(pts.high, `${path}.points.high`, { min: 0, max: 100 });
    }
  } else if (kind === 'nutrient-min') {
    c.num(o.min, `${path}.min`, { min: 0 });
    c.num(o.points, `${path}.points`, { min: 0, max: 100 });
  } else if (kind === 'ingredient') {
    c.num(o.points, `${path}.points`, { min: 0, max: 100 });
    const match = c.obj(o.match, `${path}.match`);
    const names = match ? c.arr(match.names, `${path}.match.names`) : null;
    if (names && names.length === 0) c.fail(`${path}.match.names`, 'expected at least one name');
    names?.forEach((n, i) => {
      const np = `${path}.match.names[${i}]`;
      const no = c.obj(n, np);
      if (!no) return;
      c.str(no.name, `${np}.name`);
      for (const key of ['terms', 'inOil'] as const) {
        if (key === 'inOil' && no.inOil === undefined) continue;
        const terms = c.arr(no[key], `${np}.${key}`);
        terms?.forEach((t, j) => {
          const term = c.str(t, `${np}.${key}[${j}]`);
          if (term !== null && term !== term.toLowerCase()) c.fail(`${np}.${key}[${j}]`, 'terms are lower case');
        });
      }
    });
  }
}

/** Checks a rules document and returns it typed, or every problem found. */
export function parseRules(value: unknown): ParseResult {
  const c = new Checker();
  const root = c.obj(value, 'rules');
  if (!root) return { ok: false, errors: c.errors };

  if (root.schema !== RULES_SCHEMA) c.fail('schema', `expected ${RULES_SCHEMA}`);
  const version = c.str(root.version, 'version');
  if (version !== null && !SEMVER.test(version)) c.fail('version', 'expected major.minor.patch');
  const updated = c.str(root.updated, 'updated');
  if (updated !== null && !DATE.test(updated)) c.fail('updated', 'expected YYYY-MM-DD');

  const changes = c.arr(root.changes, 'changes');
  if (changes && changes.length === 0) c.fail('changes', 'expected at least one entry');
  changes?.forEach((entry, i) => {
    const o = c.obj(entry, `changes[${i}]`);
    if (!o) return;
    const v = c.str(o.version, `changes[${i}].version`);
    if (v !== null && !SEMVER.test(v)) c.fail(`changes[${i}].version`, 'expected major.minor.patch');
    const d = c.str(o.date, `changes[${i}].date`);
    if (d !== null && !DATE.test(d)) c.fail(`changes[${i}].date`, 'expected YYYY-MM-DD');
    c.str(o.summary, `changes[${i}].summary`);
    // Rules saved on a phone before milestone 5 have no list; they changed no past week there.
    if (o.scores !== undefined) c.arr(o.scores, `changes[${i}].scores`)?.forEach((k, j) => c.oneOf(k, SCORE_KINDS, `changes[${i}].scores[${j}]`));
  });

  const latest = (changes?.[0] as Obj | undefined)?.version;
  if (version !== null && latest !== undefined && latest !== version) c.fail('changes', `the newest entry must be this version, ${version}`);

  checkGains(c, root.gains);

  const clean = c.obj(root.clean, 'clean');
  if (clean) {
    c.num(clean.start, 'clean.start', { min: 0, max: 100 });
    c.num(clean.floor, 'clean.floor', { min: 0, max: 100 });
    checkEveryday(c, clean.everyday);
    const rules = c.arr(clean.rules, 'clean.rules');
    rules?.forEach((r, i) => checkCleanRule(c, r, `clean.rules[${i}]`));
    const ids = (rules ?? []).map((r) => (r as Obj | null)?.id);
    const dupes = ids.filter((id, i) => ids.indexOf(id) !== i);
    if (dupes.length > 0) c.fail('clean.rules', `duplicate ids: ${dupes.join(', ')}`);
  }

  checkSafety(c, root.safety);

  if (c.errors.length > 0) return { ok: false, errors: c.errors };
  const rules = value as Rules;
  return { ok: true, rules: { ...rules, changes: rules.changes.map((change) => ({ ...change, scores: change.scores ?? [] })) } };
}

/** The method version people see: "1.0" for rules 1.0.3. */
export function methodVersion(rules: Pick<Rules, 'version'>): string {
  const [major, minor] = rules.version.split('.');
  return `${major}.${minor}`;
}

/** True when `candidate` is a newer rules version than `current`. */
export function isNewerVersion(candidate: string, current: string): boolean {
  const a = candidate.split('.').map(Number);
  const b = current.split('.').map(Number);
  for (let i = 0; i < 3; i++) {
    if ((a[i] ?? 0) !== (b[i] ?? 0)) return (a[i] ?? 0) > (b[i] ?? 0);
  }
  return false;
}
