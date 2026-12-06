/**
 * Reading Open Food Facts product records (API v2) into what the Gains score needs.
 * Fetching lives in src/data/offClient.ts; this file only parses, so it stays pure
 * TypeScript with no React Native imports and the server can share it.
 *
 * Open Food Facts data is © Open Food Facts contributors, under the Open Database License.
 */

import type { ProductCategory } from './gains';

export const OFF_BASE_URL = 'https://world.openfoodfacts.org';

/** Only the fields the app reads, which keeps each response small and fast. */
export const OFF_FIELDS = [
  'code',
  'product_name',
  'product_name_en',
  'brands',
  'categories_tags',
  'nutriments',
  'serving_size',
  'serving_quantity',
  'product_quantity',
  'ingredients_text',
  'ingredients_text_en',
] as const;

export function offApiUrl(code: string): string {
  return `${OFF_BASE_URL}/api/v2/product/${encodeURIComponent(code)}.json?fields=${OFF_FIELDS.join(',')}`;
}

/** The public product page, for attribution. */
export function offProductPageUrl(code: string): string {
  return `${OFF_BASE_URL}/product/${encodeURIComponent(code)}`;
}

type Num = number | string | undefined | null;

export type OffProduct = {
  code?: string;
  product_name?: string;
  product_name_en?: string;
  brands?: string;
  categories_tags?: string[];
  nutriments?: Record<string, Num>;
  serving_size?: string;
  serving_quantity?: Num;
  product_quantity?: Num;
  ingredients_text?: string;
  ingredients_text_en?: string;
};

export type OffResponse = {
  status?: number;
  status_verbose?: string;
  product?: OffProduct;
};

export type ScannedProduct = {
  code: string;
  name: string | null;
  brand: string | null;
  category: ProductCategory;
  /** The serving as printed, such as "1 bar (60 g)", when known. */
  servingLabel: string | null;
  proteinG: number;
  kcal: number;
  ingredients: string | null;
};

export type ParseOutcome =
  | { kind: 'product'; product: ScannedProduct }
  | { kind: 'not-found' }
  | { kind: 'incomplete'; name: string | null; brand: string | null };

function num(value: Num): number | null {
  if (value === undefined || value === null || value === '') return null;
  const n = typeof value === 'number' ? value : Number(String(value).replace(',', '.'));
  return Number.isFinite(n) ? n : null;
}

function text(value: string | undefined): string | null {
  const t = value?.trim();
  return t ? t : null;
}

const KJ_PER_KCAL = 4.184;

/** kcal for a basis ("serving" or "100g"), from kcal when present, else from kJ. */
function kcalFor(n: Record<string, Num>, basis: 'serving' | '100g'): number | null {
  const kcal = num(n[`energy-kcal_${basis}`]);
  if (kcal !== null) return kcal;
  const kj = num(n[`energy-kj_${basis}`]) ?? num(n[`energy_${basis}`]);
  return kj === null ? null : kj / KJ_PER_KCAL;
}

const BAR_TAGS = ['en:bars', 'en:protein-bars', 'en:energy-bars', 'en:cereal-bars', 'en:nutrition-bars'];
const POWDER_TAGS = ['en:protein-powders', 'en:whey-proteins', 'en:protein-powder'];

/** Bars against bars, powders against powders; anything else is scored on the one scale. */
export function detectCategory(p: OffProduct, protein100g: number | null): ProductCategory {
  const tags = p.categories_tags ?? [];
  const name = `${p.product_name_en ?? ''} ${p.product_name ?? ''}`.toLowerCase();
  const serving = (p.serving_size ?? '').toLowerCase();

  if (tags.some((t) => BAR_TAGS.includes(t)) || /\bbars?\b/.test(name) || /\bbars?\b/.test(serving)) {
    return 'bar';
  }
  if (
    tags.some((t) => POWDER_TAGS.includes(t)) ||
    /\b(powder|whey|isolate)\b/.test(name) ||
    /\bscoops?\b/.test(serving) ||
    (protein100g !== null && protein100g >= 50)
  ) {
    return 'powder';
  }
  return 'other';
}

/** A whole bar is one serving when the pack weighs no more than this. */
const MAX_SINGLE_BAR_G = 120;

/**
 * Per-serving protein and kcal, in order of trust:
 * the serving values on the record, then per-100 g values times the serving size,
 * then (bars only) per-100 g values times the pack weight, since one bar is one serving.
 */
function perServing(
  p: OffProduct,
  category: ProductCategory,
): { proteinG: number; kcal: number } | null {
  const n = p.nutriments ?? {};
  const protein = num(n.proteins_serving);
  const kcal = kcalFor(n, 'serving');
  if (protein !== null && kcal !== null) return { proteinG: protein, kcal };

  const protein100 = num(n.proteins_100g);
  const kcal100 = kcalFor(n, '100g');
  if (protein100 === null || kcal100 === null) return null;

  let grams = num(p.serving_quantity);
  if ((grams === null || grams <= 0) && category === 'bar') {
    const pack = num(p.product_quantity);
    grams = pack !== null && pack > 0 && pack <= MAX_SINGLE_BAR_G ? pack : null;
  }
  if (grams === null || grams <= 0) return null;
  return { proteinG: (protein100 * grams) / 100, kcal: (kcal100 * grams) / 100 };
}

export function parseOffResponse(code: string, response: OffResponse): ParseOutcome {
  const p = response.product;
  if (response.status !== 1 || !p) return { kind: 'not-found' };

  const name = text(p.product_name_en) ?? text(p.product_name);
  const brand = text(p.brands?.split(',')[0]);
  const category = detectCategory(p, num(p.nutriments?.proteins_100g));
  const serving = perServing(p, category);
  if (!serving) return { kind: 'incomplete', name, brand };

  return {
    kind: 'product',
    product: {
      code,
      name,
      brand,
      category,
      servingLabel: text(p.serving_size),
      proteinG: serving.proteinG,
      kcal: serving.kcal,
      ingredients: text(p.ingredients_text_en) ?? text(p.ingredients_text),
    },
  };
}
