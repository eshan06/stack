/**
 * Reading USDA FoodData Central Branded Foods records (the /foods/search API) into a Product.
 * FoodData Central stores label nutrients per 100 g, worked out from the label's
 * per-serving values; this file works them back to one serving and rounds them the way the
 * label prints them, and keeps the per-100 g values as they are for the everyday score.
 *
 * USDA FoodData Central data are in the public domain (CC0 1.0).
 * Pure TypeScript with no React Native imports, so the server can share it.
 */

import { normalizeBarcode } from './barcode';
import { fdcFoodKind } from './foodKind';
import { tidyName } from './names';
import { labelRound, perServingFrom100g, type Per100g, type Product, type ProductCategory } from './product';

export const FDC_API_URL = 'https://api.nal.usda.gov/fdc/v1';

/** FoodData Central nutrient ids. */
export const FDC_NUTRIENT = {
  protein: 1003,
  kcal: 1008,
  satFat: 1258,
  sodium: 1093,
  addedSugars: 1235,
  sugarAlcohols: 1086,
  /** Total sugars, as the label prints them. */
  sugars: 2000,
  fiber: 1079,
  fat: 1004,
  carbs: 1005,
} as const;

/**
 * Every nutrient id the app reads, as the bulk extractors (worker/scripts/extract_*.py) take
 * them, so a record from the bulk download reads the same as one from the API.
 */
export const FDC_NUTRIENT_IDS: string = Object.values(FDC_NUTRIENT).join(',');

export type FdcNutrient = { nutrientId?: number; value?: number | null; unitName?: string };

export type FdcFood = {
  fdcId: number;
  description?: string;
  dataType?: string;
  gtinUpc?: string;
  brandOwner?: string;
  brandName?: string;
  ingredients?: string;
  foodCategory?: string;
  servingSize?: number | null;
  servingSizeUnit?: string;
  householdServingFullText?: string;
  publishedDate?: string;
  marketCountry?: string;
  foodNutrients?: FdcNutrient[];
};

export type FdcSearchResponse = { totalHits?: number; foods?: FdcFood[] };

/** A search of branded foods for one form of a barcode (see fdcQueriesFor). */
export function fdcSearchUrl(query: string, apiKey: string): string {
  const params = new URLSearchParams({ query, dataType: 'Branded', pageSize: '10', api_key: apiKey });
  return `${FDC_API_URL}/foods/search?${params}`;
}

/**
 * The forms of a barcode to search for, in order. FoodData Central usually stores a UPC-A
 * code as 12 digits but some records keep the 13-digit form (Welch's Mixed Fruit Fruit Snacks
 * is 0034856840688), and search is a text match, so a 13-digit code that starts with 0 is
 * searched as 12 digits first and as 13 digits only when that finds nothing.
 */
export function fdcQueriesFor(code: string): string[] {
  return code.length === 13 && code.startsWith('0') ? [code.slice(1), code] : [code];
}

/** The public page for a food, for the source link. */
export function fdcFoodPageUrl(fdcId: number): string {
  return `https://fdc.nal.usda.gov/food-details/${fdcId}/nutrients`;
}

const BAR_CATEGORIES = ['Snack, Energy & Granola Bars', 'Cereal/Muesli Bars', 'Wrapped Snacks - Nut Bars', 'Wrapped Snacks - Muesli Bars'];
const POWDER_CATEGORIES = ['Powdered Drinks', 'Energy, Protein & Muscle Recovery Drinks', 'Meal Replacement Supplements', 'Drinks - Powdered'];

export function fdcCategory(food: FdcFood): ProductCategory {
  const name = (food.description ?? '').toLowerCase();
  const serving = (food.householdServingFullText ?? '').toLowerCase();
  if (BAR_CATEGORIES.includes(food.foodCategory ?? '') || /\bbars?\b/.test(name) || /\bbars?\b/.test(serving)) return 'bar';
  if (
    POWDER_CATEGORIES.includes(food.foodCategory ?? '') ||
    /\b(powder|whey|isolate)\b/.test(name) ||
    /\bscoops?\b/.test(serving)
  ) {
    return 'powder';
  }
  return 'other';
}

function nutrient(food: FdcFood, id: number): number | null {
  const n = food.foodNutrients?.find((x) => x.nutrientId === id);
  return typeof n?.value === 'number' && Number.isFinite(n.value) ? n.value : null;
}

function text(value: string | undefined): string | null {
  const t = value?.trim();
  return t ? t : null;
}

export type FdcParseOutcome =
  | { kind: 'product'; product: Product; fdcId: number }
  | { kind: 'incomplete'; name: string | null; brand: string | null; fdcId: number };

/**
 * "1 bar (60 g)": the household serving with the weight or volume after it, unless the household
 * text already gives it ("1 bar (60g)").
 */
function servingText(household: string | null, amount: number | null, unit: 'g' | 'mL' | null): string | null {
  if (!amount || !unit) return household;
  if (!household) return `${amount} ${unit}`;
  const lower = household.toLowerCase();
  const says = new RegExp(`(^|[^\\d.])${String(amount).replace('.', '\\.')}\\s*${unit === 'g' ? '(g|grams?)' : 'ml'}\\b`).test(lower);
  return says ? lower : `${lower} (${amount} ${unit})`;
}

/** The record's per-100 g (or 100 mL) values, as FoodData Central stores them. */
export function fdcPer100g(food: FdcFood): Per100g {
  return {
    kcal: nutrient(food, FDC_NUTRIENT.kcal),
    sugarsG: nutrient(food, FDC_NUTRIENT.sugars),
    satFatG: nutrient(food, FDC_NUTRIENT.satFat),
    fatG: nutrient(food, FDC_NUTRIENT.fat),
    carbsG: nutrient(food, FDC_NUTRIENT.carbs),
    sodiumMg: nutrient(food, FDC_NUTRIENT.sodium),
    fiberG: nutrient(food, FDC_NUTRIENT.fiber),
    proteinG: nutrient(food, FDC_NUTRIENT.protein),
  };
}

/** One FoodData Central food as a Product, or incomplete when protein or kcal cannot be worked out. */
export function parseFdcFood(code: string, food: FdcFood): FdcParseOutcome {
  const name = tidyName(food.description);
  const brand = tidyName(food.brandName) ?? tidyName(food.brandOwner);
  // FoodData Central gives amounts per 100 g, or per 100 mL for a liquid labeled in mL.
  const unit = (food.servingSizeUnit ?? '').toLowerCase();
  const servingUnit = unit === 'g' || unit === 'grm' ? 'g' : unit === 'ml' || unit === 'mlt' ? 'mL' : null;
  const serving = servingUnit && typeof food.servingSize === 'number' ? labelRound.serving(food.servingSize) : null;
  const per = (id: number) => perServingFrom100g(nutrient(food, id), serving);

  const protein = per(FDC_NUTRIENT.protein);
  const kcal = per(FDC_NUTRIENT.kcal);
  if (protein === null || kcal === null) return { kind: 'incomplete', name, brand, fdcId: food.fdcId };

  const round = <T,>(v: number | null, f: (n: number) => T) => (v === null ? null : f(v));
  const household = text(food.householdServingFullText);
  return {
    kind: 'product',
    fdcId: food.fdcId,
    product: {
      code,
      name,
      brand,
      category: fdcCategory(food),
      servingLabel: servingText(household, serving, servingUnit),
      proteinG: labelRound.grams(protein),
      kcal: labelRound.kcal(kcal),
      addedSugarG: round(per(FDC_NUTRIENT.addedSugars), labelRound.grams),
      satFatG: round(per(FDC_NUTRIENT.satFat), labelRound.fat),
      sodiumMg: round(per(FDC_NUTRIENT.sodium), labelRound.sodium),
      sugarAlcoholG: round(per(FDC_NUTRIENT.sugarAlcohols), labelRound.grams),
      ingredients: text(food.ingredients),
      source: 'usda',
      servingG: serving,
      per100g: fdcPer100g(food),
      kind: fdcFoodKind(food, servingUnit, text(food.ingredients)),
    },
  };
}

/**
 * The food in a search response whose GTIN is this barcode. Search is full-text, so other
 * foods can come back too; when several records share the GTIN, the newest wins.
 */
export function pickFdcFood(code: string, response: FdcSearchResponse): FdcFood | null {
  const matches = (response.foods ?? []).filter(
    (f) => f.dataType === 'Branded' && f.gtinUpc && normalizeBarcode(f.gtinUpc)?.code === code,
  );
  matches.sort((a, b) => (b.publishedDate ?? '').localeCompare(a.publishedDate ?? ''));
  return matches[0] ?? null;
}
