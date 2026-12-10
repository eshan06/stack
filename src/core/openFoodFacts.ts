/**
 * Reading Open Food Facts product records (API v2) into a Product. The server stores each
 * record exactly as fetched and reads it with this file on every lookup, so nothing derived
 * from Open Food Facts is ever stored.
 *
 * Open Food Facts data is © Open Food Facts contributors, under the Open Database License;
 * every response that uses it carries OFF_ATTRIBUTION and a link to the product page.
 * Pure TypeScript with no React Native imports, so the server can share it.
 */

import { offFoodKind } from './foodKind';
import { tidyName } from './names';
import { labelRound, type Per100g, type Product, type ProductCategory } from './product';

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

/** The notice the Open Database License asks for, shown wherever the data is used. */
export const OFF_ATTRIBUTION = 'Contains data from Open Food Facts, available under the Open Database License (ODbL).';
export const OFF_LICENSE_URL = 'https://opendatacommons.org/licenses/odbl/1-0/';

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

export type ParseOutcome =
  | { kind: 'product'; product: Product }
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
 * The grams in one serving, in order of trust: the serving size on the record, then (bars
 * only) the pack weight, since one bar is one serving.
 */
function servingGrams(p: OffProduct, category: ProductCategory): number | null {
  const grams = num(p.serving_quantity);
  if (grams !== null && grams > 0) return grams;
  if (category !== 'bar') return null;
  const pack = num(p.product_quantity);
  return pack !== null && pack > 0 && pack <= MAX_SINGLE_BAR_G ? pack : null;
}

/**
 * One nutrient per serving: the serving value on the record, else the per-100 g value times
 * the serving size. `scale` converts Open Food Facts' unit (grams) to ours.
 */
function perServing(n: Record<string, Num>, key: string, grams: number | null, scale = 1): number | null {
  const serving = num(n[`${key}_serving`]);
  if (serving !== null) return serving * scale;
  const per100 = num(n[`${key}_100g`]);
  return per100 === null || grams === null ? null : (per100 * grams * scale) / 100;
}

function kcalPerServing(n: Record<string, Num>, grams: number | null): number | null {
  const serving = kcalFor(n, 'serving');
  if (serving !== null) return serving;
  const per100 = kcalFor(n, '100g');
  return per100 === null || grams === null ? null : (per100 * grams) / 100;
}

/**
 * One nutrient per 100 g (or 100 mL): the per-100 g value on the record, else the serving
 * value scaled up by the serving size.
 */
function per100(n: Record<string, Num>, key: string, grams: number | null, scale = 1): number | null {
  const value = num(n[`${key}_100g`]);
  if (value !== null) return value * scale;
  const serving = num(n[`${key}_serving`]);
  return serving === null || grams === null || grams <= 0 ? null : (serving * 100 * scale) / grams;
}

function kcalPer100(n: Record<string, Num>, grams: number | null): number | null {
  const value = kcalFor(n, '100g');
  if (value !== null) return value;
  const serving = kcalFor(n, 'serving');
  return serving === null || grams === null || grams <= 0 ? null : (serving * 100) / grams;
}

/** The record's values per 100 g or 100 mL, for the everyday score. */
export function offPer100g(n: Record<string, Num>, grams: number | null): Per100g {
  return {
    kcal: kcalPer100(n, grams),
    sugarsG: per100(n, 'sugars', grams),
    satFatG: per100(n, 'saturated-fat', grams),
    fatG: per100(n, 'fat', grams),
    carbsG: per100(n, 'carbohydrates', grams),
    sodiumMg: per100(n, 'sodium', grams, 1000),
    fiberG: per100(n, 'fiber', grams),
    proteinG: per100(n, 'proteins', grams),
  };
}

export function parseOffResponse(code: string, response: OffResponse): ParseOutcome {
  const p = response.product;
  if (response.status !== 1 || !p) return { kind: 'not-found' };

  const name = tidyName(p.product_name_en) ?? tidyName(p.product_name);
  const brand = tidyName(p.brands?.split(',')[0]);
  const n = p.nutriments ?? {};
  const category = detectCategory(p, num(n.proteins_100g));
  const grams = servingGrams(p, category);
  const protein = perServing(n, 'proteins', grams);
  const kcal = kcalPerServing(n, grams);
  if (protein === null || kcal === null) return { kind: 'incomplete', name, brand };

  const round = (v: number | null, f: (x: number) => number) => (v === null ? null : f(v));
  const ingredients = text(p.ingredients_text_en) ?? text(p.ingredients_text);
  return {
    kind: 'product',
    product: {
      code,
      name,
      brand,
      category,
      servingLabel: text(p.serving_size),
      proteinG: labelRound.grams(protein),
      kcal: labelRound.kcal(kcal),
      addedSugarG: round(perServing(n, 'added-sugars', grams), labelRound.grams),
      satFatG: round(perServing(n, 'saturated-fat', grams), labelRound.fat),
      sodiumMg: round(perServing(n, 'sodium', grams, 1000), labelRound.sodium),
      sugarAlcoholG: round(perServing(n, 'polyols', grams), labelRound.grams),
      ingredients,
      source: 'off',
      servingG: grams === null ? null : labelRound.serving(grams),
      per100g: offPer100g(n, grams),
      kind: offFoodKind(p.categories_tags ?? [], text(p.serving_size), ingredients),
    },
  };
}
