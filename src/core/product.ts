/**
 * One product, read from any data source, in the shape both scores need: per-serving label
 * numbers and the ingredient list. Every number is per serving, rounded the way a US
 * Nutrition Facts label rounds it (21 CFR 101.9(c)), so a value worked back from per-100 g
 * data matches what is printed on the pack.
 *
 * Pure TypeScript with no React Native imports, so the server can share it.
 */

export type ProductCategory = 'bar' | 'powder' | 'other';

/** Where a product's data came from. Each response uses exactly one source, never a merge. */
export type DataSource = 'usda' | 'off' | 'dsld';

/**
 * What kind of food the everyday score treats a product as (rules.json "clean.everyday"):
 * drinks, plain water, fats, oils, nuts and seeds, cheese, or any other food. Each has its own
 * version of the formula.
 */
export type FoodKind = 'food' | 'cheese' | 'fat' | 'beverage' | 'water';
export const FOOD_KINDS: readonly FoodKind[] = ['food', 'cheese', 'fat', 'beverage', 'water'];

/**
 * Label values per 100 g, or per 100 mL for a drink, as the data source stores them (not
 * rounded). Null where the source does not record a value.
 */
export type Per100g = {
  kcal: number | null;
  /** Total sugars. */
  sugarsG: number | null;
  satFatG: number | null;
  fatG: number | null;
  carbsG: number | null;
  sodiumMg: number | null;
  fiberG: number | null;
  proteinG: number | null;
};
export const PER100G_KEYS = ['kcal', 'sugarsG', 'satFatG', 'fatG', 'carbsG', 'sodiumMg', 'fiberG', 'proteinG'] as const;

export type Product = {
  /** Canonical barcode (see barcode.ts). */
  code: string;
  name: string | null;
  brand: string | null;
  category: ProductCategory;
  /** The serving as printed, such as "1 bar (60 g)", when known. */
  servingLabel: string | null;
  proteinG: number;
  kcal: number;
  /** Null when the source does not record it. */
  addedSugarG: number | null;
  satFatG: number | null;
  sodiumMg: number | null;
  /** The voluntary "Sugar Alcohol" line; usually null. */
  sugarAlcoholG: number | null;
  /** Ingredient list as printed, or null when unknown. */
  ingredients: string | null;
  source: DataSource;
  /**
   * The serving's weight in grams (or volume in mL for a drink), when known. The next three
   * fields came with rules 1.3; a product saved on a phone before then has none of them.
   */
  servingG?: number | null;
  /** The source's values per 100 g or 100 mL, which the everyday score uses. */
  per100g?: Per100g | null;
  /** The kind of food, from the source's own category and the serving unit. */
  kind?: FoodKind;
};

function nearest(value: number, step: number): number {
  return Math.round(value / step) * step;
}

/** Rounding as on a US Nutrition Facts label, 21 CFR 101.9(c). */
export const labelRound = {
  /** Calories: under 5 is 0; to the nearest 5 up to 50; to the nearest 10 above. */
  kcal(v: number): number {
    if (v < 5) return 0;
    return v <= 50 ? nearest(v, 5) : nearest(v, 10);
  },
  /** Protein, sugars, added sugars, sugar alcohols: under 0.5 g is 0; else the nearest gram. */
  grams(v: number): number {
    return v < 0.5 ? 0 : Math.round(v);
  },
  /** Fats: under 0.5 g is 0; to the nearest 0.5 g under 5 g; the nearest gram above. */
  fat(v: number): number {
    if (v < 0.5) return 0;
    return v < 5 ? nearest(v, 0.5) : Math.round(v);
  },
  /**
   * A serving's weight as the label prints it. FoodData Central stores it as a 32-bit float,
   * so a 26.6 g scoop arrives as 26.600000381469727; three decimals keeps a printed "15.425 g" and drops the noise.
   */
  serving(v: number): number {
    return Number(v.toFixed(3));
  },
  /** Sodium: under 5 mg is 0; to the nearest 5 mg up to 140 mg; the nearest 10 mg above. */
  sodium(v: number): number {
    if (v < 5) return 0;
    return v <= 140 ? nearest(v, 5) : nearest(v, 10);
  },
};

/** Per-serving amount from a per-100 g value, or null when either is unknown. */
export function perServingFrom100g(per100: number | null, servingG: number | null): number | null {
  if (per100 === null || servingG === null || !(servingG > 0)) return null;
  return (per100 * servingG) / 100;
}

/** The product's name with its brand, for headings: "Barebells Caramel-Cashew Protein Bar". */
export function displayName(product: Pick<Product, 'name' | 'brand'>): string {
  const name = product.name ? productName(product.name) : null;
  if (!name) return product.brand ?? 'This product';
  if (!product.brand) return name;
  return name.toLowerCase().startsWith(product.brand.toLowerCase()) ? name : `${product.brand} ${name}`;
}

/** Names typed in capitals ("CHOCOLATE CHIP ENERGY BAR") read better in sentence case. */
export function productName(name: string): string {
  if (/[a-z]/.test(name)) return name;
  const lower = name.toLowerCase();
  return lower.charAt(0).toUpperCase() + lower.slice(1);
}
