/**
 * The swap catalog as data: the products a swap can be, each with the label the scores are
 * worked out from, one store's price and the date that price was read. It lives in
 * catalog/catalog.json. The app ships a copy for its first launch and then fetches the current
 * one from the API, the same way as the rules, so a price check or a new product needs no app
 * release. The catalog holds no scores: the phone scores every product with the same engine as
 * a scan, so a rules change re-ranks the catalog by itself.
 *
 * Prices are read by hand from each store's public product page and kept with that date; the
 * app never scrapes a store or calls a retailer API. No Amazon links or prices, ever.
 *
 * Affiliate links: each program has a tracking template that stays off (null, not approved)
 * until the program approves the app. Until then every store link is the plain product page.
 *
 * parseCatalog checks a catalog document before anything uses it: a copy that fails is
 * refused and the last good copy stays in use.
 *
 * Pure TypeScript with no React Native imports, so the server can share it.
 */
import { normalizeBarcode } from './barcode';
import { FOOD_KINDS, PER100G_KEYS, type Product } from './product';
import { Checker, type Obj } from './rules';
import type { FactRow, SupplementLabel } from './supplement';

/** The catalog document format this code understands. A breaking change bumps it. */
export const CATALOG_SCHEMA = 1;

export const SWAP_CATEGORIES = ['bar', 'powder', 'shake', 'preworkout'] as const;
export type SwapCategory = (typeof SWAP_CATEGORIES)[number];
export type FoodCategory = Exclude<SwapCategory, 'preworkout'>;

/** What the main protein is: milk proteins, plant proteins, or anything else (egg, beef, collagen). */
export const PROTEIN_FORMS = ['dairy', 'plant', 'other'] as const;
export type ProteinForm = (typeof PROTEIN_FORMS)[number];

/** A food label's numbers per serving, as printed, and its ingredient list. */
export type FoodLabel = Pick<Product, 'proteinG' | 'kcal' | 'addedSugarG' | 'satFatG' | 'sodiumMg' | 'sugarAlcoholG' | 'ingredients'> &
  /** Needed for a label scored as an everyday food (under 5 g of protein per 100 kcal). */
  Partial<Pick<Product, 'servingG' | 'per100g' | 'kind'>>;

/** A Supplement Facts label, as the safety checks read it. */
export type PreworkoutLabel = Pick<SupplementLabel, 'servingG' | 'servingWord' | 'rows' | 'otherIngredients' | 'statements'>;

/** Where the label came from: a USDA FoodData Central record or an NIH DSLD label. */
export type LabelRef = { kind: 'usda'; fdcId: number } | { kind: 'dsld'; id: number };

export type CatalogPrice = {
  amount: number;
  currency: 'USD';
  /** Servings in the package: bars in the box, scoops in the tub, bottles in the pack. */
  servings: number;
  /** One serving in one word: "bar", "scoop", "bottle". */
  unit: string;
  /** The package as the store names it, such as "Box of 10" or "1.75 lb canister". */
  pack: string;
  /** The day the price was read from the store's page, YYYY-MM-DD. */
  checked: string;
  /** In stock at that check. */
  inStock: boolean;
};

export type CatalogStore = { name: string; url: string };

/** Off for every product until a program approves the app; `program` names the one that would pay. */
export type CatalogAffiliate = { enabled: boolean; program: string | null };

type EntryBase = {
  /** Canonical barcode. */
  code: string;
  brand: string;
  name: string;
  /** The serving as printed, such as "1 bar (60 g)". */
  serving: string;
  source: LabelRef;
  price: CatalogPrice;
  store: CatalogStore;
  affiliate: CatalogAffiliate;
};

export type FoodEntry = EntryBase & { category: FoodCategory; proteinForm: ProteinForm; label: FoodLabel };
export type PreworkoutEntry = EntryBase & { category: 'preworkout'; proteinForm: null; label: PreworkoutLabel };
export type CatalogEntry = FoodEntry | PreworkoutEntry;

/**
 * An affiliate program. `template` is the tracked link, with {url} where the store link goes;
 * it stays null, and `approved` false, until the program approves the app. No IDs before that.
 */
export type AffiliateProgram = { id: string; name: string; approved: boolean; template: string | null };

/** The numbers the swap rules use, kept here so they change with the data, not the app. */
export type SwapRules = {
  /** A swap never scores below this on Clean: a product we would call bad is never the fix. */
  minClean: number;
  /** A price older than this many days is shown as old ("It may have changed"). */
  oldAfterDays: number;
  /** A price older than this many days leaves the swaps until someone checks it again. */
  dropAfterDays: number;
  /** The weekly re-check lists prices older than this many days. */
  recheckAfterDays: number;
  /** Label words that make a supplement a pre-workout: two different ones must appear. */
  preworkoutTerms: string[];
};

export type Catalog = {
  schema: number;
  /** Goes up by one with every published change. */
  version: number;
  updated: string;
  rules: SwapRules;
  programs: AffiliateProgram[];
  products: CatalogEntry[];
};

export type CatalogParseResult = { ok: true; catalog: Catalog } | { ok: false; errors: string[] };

const DATE = /^\d{4}-\d{2}-\d{2}$/;
/** Amazon is never a store here: its terms forbid links behind a paywall. */
const AMAZON = /(^|\.)(amazon\.[a-z.]+|amzn\.[a-z.]+|a\.co)$/i;

function httpsHost(url: string): string | null {
  const m = /^https:\/\/([^/?#:]+)/i.exec(url);
  return m && !m[1].includes('@') ? m[1].toLowerCase() : null;
}

function checkFoodLabel(c: Checker, value: unknown, path: string): void {
  const o = c.obj(value, path);
  if (!o) return;
  c.num(o.proteinG, `${path}.proteinG`, { min: 0.5, max: 200 });
  c.num(o.kcal, `${path}.kcal`, { min: 1, max: 2000 });
  // A swap's label must print every line Clean deducts for: a missing line could only flatter
  // its score, and a swap must really beat the product it replaces. Sugar alcohols are a
  // voluntary line, so a label may leave them out.
  for (const key of ['addedSugarG', 'satFatG', 'sodiumMg'] as const) c.num(o[key], `${path}.${key}`, { min: 0, max: 5000 });
  if (o.sugarAlcoholG !== null) c.num(o.sugarAlcoholG, `${path}.sugarAlcoholG`, { min: 0, max: 5000 });
  c.str(o.ingredients, `${path}.ingredients`);
  // The same holds per 100 g, for a label scored as an everyday food.
  if (o.per100g === undefined && o.servingG === undefined && o.kind === undefined) return;
  c.num(o.servingG, `${path}.servingG`, { min: 1, max: 2000 });
  c.oneOf(o.kind, FOOD_KINDS, `${path}.kind`);
  const per100 = c.obj(o.per100g, `${path}.per100g`);
  if (!per100) return;
  for (const key of PER100G_KEYS) {
    const required = key === 'kcal' || key === 'sugarsG' || key === 'satFatG' || key === 'sodiumMg';
    if (required || per100[key] !== null) c.num(per100[key], `${path}.per100g.${key}`, { min: 0, max: key === 'kcal' ? 900 : 100000 });
  }
}

function checkRows(c: Checker, value: unknown, path: string): void {
  c.arr(value, path)?.forEach((r, i) => {
    const o = c.obj(r, `${path}[${i}]`);
    if (!o) return;
    c.str(o.name, `${path}[${i}].name`);
    if (o.amount !== null) c.num(o.amount, `${path}[${i}].amount`, { min: 0 });
    if (typeof o.blend !== 'boolean') c.fail(`${path}[${i}].blend`, 'expected true or false');
    if (!Array.isArray(o.forms)) c.fail(`${path}[${i}].forms`, 'expected a list');
    checkRows(c, o.members, `${path}[${i}].members`);
  });
}

function checkPreworkoutLabel(c: Checker, value: unknown, path: string): void {
  const o = c.obj(value, path);
  if (!o) return;
  c.str(o.servingWord, `${path}.servingWord`);
  if (o.servingG !== null) c.num(o.servingG, `${path}.servingG`, { min: 0 });
  const rows = c.arr(o.rows, `${path}.rows`);
  if (rows && rows.length === 0) c.fail(`${path}.rows`, 'expected the Supplement Facts rows');
  checkRows(c, o.rows, `${path}.rows`);
  if (o.otherIngredients !== null) c.str(o.otherIngredients, `${path}.otherIngredients`);
  c.arr(o.statements, `${path}.statements`);
}

function checkEntry(c: Checker, value: unknown, path: string, programs: Set<string>): void {
  const o = c.obj(value, path);
  if (!o) return;
  const code = c.str(o.code, `${path}.code`);
  // The same canonical code a scan gives (13 digits for a UPC-A or EAN-13, 8 for an EAN-8), so a
  // scanned product finds its own catalog entry and a catalog pick is never offered twice.
  if (code !== null && normalizeBarcode(code)?.code !== code) c.fail(`${path}.code`, 'expected a canonical barcode, such as 0 and the 12 digits of a UPC');
  c.str(o.brand, `${path}.brand`);
  c.str(o.name, `${path}.name`);
  c.str(o.serving, `${path}.serving`);
  const category = c.oneOf(o.category, SWAP_CATEGORIES, `${path}.category`);
  if (category === 'preworkout') {
    if (o.proteinForm !== null) c.fail(`${path}.proteinForm`, 'a pre-workout has no protein form: expected null');
    checkPreworkoutLabel(c, o.label, `${path}.label`);
  } else if (category !== null) {
    c.oneOf(o.proteinForm, PROTEIN_FORMS, `${path}.proteinForm`);
    checkFoodLabel(c, o.label, `${path}.label`);
  }

  const source = c.obj(o.source, `${path}.source`);
  if (source) {
    const kind = c.oneOf(source.kind, ['usda', 'dsld'] as const, `${path}.source.kind`);
    if (kind === 'usda') c.num(source.fdcId, `${path}.source.fdcId`, { min: 1 });
    if (kind === 'dsld') c.num(source.id, `${path}.source.id`, { min: 1 });
    if (kind === 'usda' && category === 'preworkout') c.fail(`${path}.source`, 'a pre-workout label comes from DSLD');
  }

  const price = c.obj(o.price, `${path}.price`);
  if (price) {
    c.num(price.amount, `${path}.price.amount`, { min: 0.01, max: 1000 });
    c.oneOf(price.currency, ['USD'] as const, `${path}.price.currency`);
    const servings = c.num(price.servings, `${path}.price.servings`, { min: 1, max: 500 });
    if (servings !== null && !Number.isInteger(servings)) c.fail(`${path}.price.servings`, 'expected a whole number');
    c.str(price.unit, `${path}.price.unit`);
    c.str(price.pack, `${path}.price.pack`);
    const checked = c.str(price.checked, `${path}.price.checked`);
    if (checked !== null && !DATE.test(checked)) c.fail(`${path}.price.checked`, 'expected YYYY-MM-DD');
    if (typeof price.inStock !== 'boolean') c.fail(`${path}.price.inStock`, 'expected true or false');
  }

  const store = c.obj(o.store, `${path}.store`);
  if (store) {
    c.str(store.name, `${path}.store.name`);
    const url = c.str(store.url, `${path}.store.url`);
    const host = url === null ? null : httpsHost(url);
    if (url !== null && host === null) c.fail(`${path}.store.url`, 'expected an https link');
    if (host !== null && AMAZON.test(host)) c.fail(`${path}.store.url`, 'Amazon is never a store');
  }

  const affiliate = c.obj(o.affiliate, `${path}.affiliate`);
  if (affiliate) {
    if (typeof affiliate.enabled !== 'boolean') c.fail(`${path}.affiliate.enabled`, 'expected true or false');
    if (affiliate.program !== null) {
      const program = c.str(affiliate.program, `${path}.affiliate.program`);
      if (program !== null && !programs.has(program)) c.fail(`${path}.affiliate.program`, `no program "${program}"`);
    } else if (affiliate.enabled === true) {
      c.fail(`${path}.affiliate`, 'an enabled affiliate link needs its program');
    }
  }
}

/** Checks a catalog document and returns it typed, or every problem found. */
export function parseCatalog(value: unknown): CatalogParseResult {
  const c = new Checker();
  const root = c.obj(value, 'catalog');
  if (!root) return { ok: false, errors: c.errors };

  if (root.schema !== CATALOG_SCHEMA) c.fail('schema', `expected ${CATALOG_SCHEMA}`);
  const version = c.num(root.version, 'version', { min: 1 });
  if (version !== null && !Number.isInteger(version)) c.fail('version', 'expected a whole number');
  const updated = c.str(root.updated, 'updated');
  if (updated !== null && !DATE.test(updated)) c.fail('updated', 'expected YYYY-MM-DD');

  const rules = c.obj(root.rules, 'rules');
  if (rules) {
    c.num(rules.minClean, 'rules.minClean', { min: 0, max: 100 });
    const old = c.num(rules.oldAfterDays, 'rules.oldAfterDays', { min: 1 });
    const drop = c.num(rules.dropAfterDays, 'rules.dropAfterDays', { min: 1 });
    if (old !== null && drop !== null && drop <= old) c.fail('rules.dropAfterDays', 'must be above oldAfterDays');
    c.num(rules.recheckAfterDays, 'rules.recheckAfterDays', { min: 1 });
    const terms = c.arr(rules.preworkoutTerms, 'rules.preworkoutTerms');
    if (terms && terms.length < 2) c.fail('rules.preworkoutTerms', 'expected at least two terms');
    terms?.forEach((t, i) => {
      const term = c.str(t, `rules.preworkoutTerms[${i}]`);
      if (term !== null && term !== term.toLowerCase()) c.fail(`rules.preworkoutTerms[${i}]`, 'terms are lower case');
    });
  }

  const programIds = new Set<string>();
  c.arr(root.programs, 'programs')?.forEach((p, i) => {
    const o = c.obj(p, `programs[${i}]`);
    if (!o) return;
    const id = c.str(o.id, `programs[${i}].id`);
    if (id !== null) {
      if (programIds.has(id)) c.fail(`programs[${i}].id`, `duplicate id ${id}`);
      programIds.add(id);
    }
    c.str(o.name, `programs[${i}].name`);
    if (typeof o.approved !== 'boolean') c.fail(`programs[${i}].approved`, 'expected true or false');
    if (o.template !== null) {
      const t = c.str(o.template, `programs[${i}].template`);
      const tHost = t === null ? null : httpsHost(t);
      if (t !== null && (!t.includes('{url}') || tHost === null)) c.fail(`programs[${i}].template`, 'expected an https link with {url} in it');
      if (tHost !== null && AMAZON.test(tHost)) c.fail(`programs[${i}].template`, 'Amazon is never a store');
    }
    if (o.approved === true && o.template === null) c.fail(`programs[${i}]`, 'an approved program needs its template');
  });

  const products = c.arr(root.products, 'products');
  products?.forEach((p, i) => checkEntry(c, p, `products[${i}]`, programIds));
  const codes = (products ?? []).map((p) => (p as Obj | null)?.code);
  const dupes = codes.filter((code, i) => codes.indexOf(code) !== i);
  if (dupes.length > 0) c.fail('products', `duplicate barcodes: ${dupes.join(', ')}`);

  return c.errors.length === 0 ? { ok: true, catalog: value as Catalog } : { ok: false, errors: c.errors };
}

/** True when `candidate` is a newer catalog than `current`. */
export function isNewerCatalog(candidate: Pick<Catalog, 'version'>, current: Pick<Catalog, 'version'>): boolean {
  return candidate.version > current.version;
}

// ---------------------------------------------------------------- products and labels

/** A catalog food as the scores read it: the same shape as a scanned product. */
export function catalogProduct(entry: Pick<FoodEntry, 'code' | 'name' | 'brand' | 'category' | 'serving' | 'label' | 'source'>): Product {
  return {
    code: entry.code,
    name: entry.name,
    brand: entry.brand,
    // Shakes are scored with everything that is neither a bar nor a powder, as a scanned shake is.
    category: entry.category === 'shake' ? 'other' : entry.category,
    servingLabel: entry.serving,
    ...entry.label,
    source: entry.source.kind,
  };
}

/** A catalog pre-workout as the safety checks and the Clean score read it. */
export function catalogSupplement(entry: Pick<PreworkoutEntry, 'code' | 'name' | 'brand' | 'serving' | 'label' | 'source'>): SupplementLabel {
  const source = entry.source.kind === 'dsld' ? entry.source : null;
  return {
    code: entry.code,
    name: entry.name,
    brand: entry.brand,
    servingLabel: entry.serving,
    ...entry.label,
    source: { kind: 'dsld', id: source?.id ?? 0, entered: null },
  };
}

/** The rows of a label and every blend member, flattened. */
function allRows(rows: FactRow[]): FactRow[] {
  return rows.flatMap((r) => [r, ...allRows(r.members)]);
}

/**
 * True when a Supplement Facts label reads as a pre-workout: at least two different terms from
 * the catalog's list appear in its rows (names, groups and forms).
 */
export function isPreworkout(label: Pick<SupplementLabel, 'rows'>, rules: Pick<SwapRules, 'preworkoutTerms'>): boolean {
  const text = allRows(label.rows)
    .map((r) => [r.name, r.group ?? '', ...r.forms].join(' '))
    .join(' | ')
    .toLowerCase();
  return rules.preworkoutTerms.filter((t) => text.includes(t)).length >= 2;
}

// ---------------------------------------------------------------- prices and links

const DAY_MS = 24 * 60 * 60 * 1000;

/** Whole days from a YYYY-MM-DD date to `today` (local calendar days). */
export function daysSince(date: string, today: Date): number {
  const [y, m, d] = date.split('-').map(Number);
  const then = Date.UTC(y, m - 1, d);
  const now = Date.UTC(today.getFullYear(), today.getMonth(), today.getDate());
  return Math.floor((now - then) / DAY_MS);
}

export type PriceAge = 'fresh' | 'old' | 'dropped';

/** Fresh up to oldAfterDays, then old (shown as "It may have changed"), then out of the swaps. */
export function priceAge(price: Pick<CatalogPrice, 'checked'>, rules: SwapRules, today: Date): PriceAge {
  const days = daysSince(price.checked, today);
  if (days > rules.dropAfterDays) return 'dropped';
  return days > rules.oldAfterDays ? 'old' : 'fresh';
}

/** Price of one serving. */
export function pricePerServing(price: Pick<CatalogPrice, 'amount' | 'servings'>): number {
  return price.amount / price.servings;
}

/** Entries whose price was read more than recheckAfterDays ago: the weekly re-check list. */
export function staleEntries(catalog: Catalog, today: Date): { entry: CatalogEntry; days: number }[] {
  return catalog.products
    .map((entry) => ({ entry, days: daysSince(entry.price.checked, today) }))
    .filter((x) => x.days > catalog.rules.recheckAfterDays)
    .sort((a, b) => b.days - a.days || a.entry.code.localeCompare(b.entry.code));
}

/** "thinkproducts.com" for https://www.thinkproducts.com/products/... */
export function storeDomain(url: string): string {
  return (httpsHost(url) ?? url).replace(/^www\./, '');
}

export type StoreLink = { url: string; paid: boolean };

/**
 * The link a Buy button opens. It is a paid link only when the entry's affiliate flag is on and
 * its program has approved the app and has a template; otherwise it is the plain store page.
 */
export function storeLink(entry: Pick<CatalogEntry, 'store' | 'affiliate'>, programs: AffiliateProgram[]): StoreLink {
  const plain = { url: entry.store.url, paid: false };
  if (!entry.affiliate.enabled || entry.affiliate.program === null) return plain;
  const program = programs.find((p) => p.id === entry.affiliate.program);
  if (!program?.approved || !program.template) return plain;
  return { url: program.template.replace('{url}', encodeURIComponent(entry.store.url)), paid: true };
}
