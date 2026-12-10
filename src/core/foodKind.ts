/**
 * What kind of food a product is, for the everyday Clean score (nutriScore.ts): a drink, plain
 * water, a fat, oil, nut or seed, a cheese, or any other food. Each source says it its own way,
 * so USDA records are read by their food category and serving unit, and Open Food Facts records
 * by their category tags and serving text. The ingredient list settles the close calls, and
 * says whether red meat leads and whether the product is a single fruit, vegetable or legume.
 *
 * Pure TypeScript with no React Native imports, so the server can share it.
 */
import type { FoodKind } from './product';

/** The first item of an ingredient list, lower case, without what is in brackets ("made from" dropped). */
export function firstIngredient(ingredients: string | null): string | null {
  if (!ingredients) return null;
  const first = ingredients
    .toLowerCase()
    .replace(/^\s*ingredients?\s*:\s*/, '')
    .replace(/^made from\s+/, '')
    .split(/[,;(.[]/)[0]
    .trim();
  return first === '' ? null : first;
}

const MEAT = /\b(beef|pork|lamb|veal|bison|venison)\b/;
const NOT_MEAT = /\b(flavou?r(ed|ing)?|stock|broth|extract|fat|tallow|gelatin|collagen|bouillon)\b/;

/** True when red meat is the first ingredient: the formula caps its protein points. */
export function isRedMeatLed(ingredients: string | null): boolean {
  const first = firstIngredient(ingredients);
  return first !== null && MEAT.test(first) && !NOT_MEAT.test(first);
}

/**
 * Single plant foods and 100% juices: fruit, vegetables and legumes, as the 2023 formula counts
 * them. Nuts and peanuts counted only in the original formula, so they are not here.
 */
const PLANT =
  /^(?:(?:organic|fresh|frozen|whole|cut|chopped|sliced|diced|dried|cooked|prepared|pure|100%|not from concentrate|pure squeezed|pasteurized|unsweetened|baby|sweet|green|red|yellow|black|white|pinto|kidney|navy|great northern|cannellini|garbanzo)\s+)*(?:apples?|apricots?|bananas?|blackberries|blueberries|cherries|cranberries|grapes?|grapefruit|kiwis?|lemons?|limes?|mangos?|mangoes|melons?|nectarines?|oranges?|papayas?|peaches|pears?|pineapples?|plums?|raspberries|strawberries|tangerines?|watermelon|asparagus|beets?|broccoli|brussels sprouts|cabbage|carrots?|cauliflower|celery|sweet corn|cucumbers?|eggplant|green beans|kale|lettuce|mushrooms?|okra|onions?|peas|peppers?|pumpkin|spinach|squash|tomatoes|tomato|zucchini|beans|chickpeas|lentils|edamame|soybeans)(?:\s+(?:florets|puree|juice|halves|slices|pieces))?(?:\s+(?:from concentrate|not from concentrate))?$/;
const ALLOWED = /^(water|filtered water|salt|sea salt|calcium chloride|citric acid|ascorbic acid.*|vitamin c.*|disodium edta.*|calcium disodium edta.*|contains? .*|less than \d+% of.*)$/;

/**
 * Fruit, vegetables and legumes, as a percent: 100 when every ingredient is one plain fruit,
 * vegetable or legume (or its 100% juice), allowing water, salt and the usual acids; else 0.
 * Labels rarely print the share, so anything mixed counts as none.
 */
export function fvlPercent(ingredients: string | null): number {
  if (!ingredients) return 0;
  const parts = ingredients
    .toLowerCase()
    .replace(/^\s*ingredients?\s*:\s*/, '')
    .replace(/\.\s*$/, '')
    .split(/\s*[,;]\s*/)
    .map((s) => s.trim())
    .filter((s) => s !== '' && !ALLOWED.test(s));
  return parts.length > 0 && parts.every((s) => PLANT.test(s)) ? 100 : 0;
}

/** Plain water: nothing but water and minerals. */
function plainWater(ingredients: string | null): boolean {
  if (!ingredients) return true;
  return ingredients
    .toLowerCase()
    .replace(/\.\s*$/, '')
    .split(/\s*[,;()]\s*/)
    .filter((s) => s.trim() !== '')
    .every((s) =>
      /^(?:(?:purified|spring|mineral|natural|alkaline|artesian|distilled|filtered|sparkling|carbonated|deionized)\s+)*water$|^(?:calcium|magnesium|potassium|sodium)\s+(?:chloride|sulfate|bicarbonate|carbonate)$|^(?:electrolytes|minerals|added for taste|for taste|contains? .*)$/.test(
        s.trim(),
      ),
    );
}

const NUT_OR_FAT =
  /\b(almonds?|peanuts?|cashews?|walnuts?|pecans?|pistachios?|hazelnuts?|filberts?|macadamias?|brazil nuts?|pine nuts?|mixed nuts|nuts|seeds|sunflower kernels|pepitas|tahini|oil|butter|ghee|lard|shortening|margarine)\b/;

/**
 * A fat, oil, nut or seed product: one that its first ingredient says is one ("roasted peanuts
 * and sugar" leads with peanuts; "sugar, palm oil, hazelnuts" does not).
 */
function fatLed(ingredients: string | null): boolean {
  const first = firstIngredient(ingredients);
  if (first === null) return false;
  const lead = first.split(/\s+(?:and|&)\s+/)[0];
  return NUT_OR_FAT.test(lead) && !/\b(sugar|syrup|flour|chocolate|cocoa)\b/.test(lead);
}

// ------------------------------------------------------------------ USDA

const FDC_DRINKS = [
  'Soda',
  'Fruit & Vegetable Juice, Nectars & Fruit Drinks',
  'Iced & Bottle Tea',
  'Sport Drinks',
  'Energy Drinks',
  'Milk',
  'Plant Based Milk',
  'Other Drinks',
  'Water',
];
const FDC_WATER = ['Water'];
const FDC_CHEESE = ['Cheese'];
/** Categories of nothing but fats, oils, nuts and seeds (a cocoa spread still fails fatLed). */
const FDC_FATS = ['Nut & Seed Butters', 'Vegetable & Cooking Oils', 'Butter & Spread', 'Nuts & Seeds - Prepackaged Bulk'];
/** A category that mixes nuts with other snacks: only a nut or seed first ingredient makes it a fat. */
const FDC_MIXED_NUTS = ['Popcorn, Peanuts, Seeds & Related Snacks'];

/** The kind of a USDA FoodData Central record, from its category, serving unit and ingredients. */
export function fdcFoodKind(
  food: { foodCategory?: string; description?: string },
  servingUnit: 'g' | 'mL' | null,
  ingredients: string | null,
): FoodKind {
  const category = food.foodCategory ?? '';
  const name = (food.description ?? '').toLowerCase();
  const dry = /\b(powder|mix|granules|crystals)\b/.test(name);
  if (FDC_WATER.includes(category) && plainWater(ingredients)) return 'water';
  if (!dry && (servingUnit === 'mL' || FDC_DRINKS.includes(category))) return 'beverage';
  if (FDC_CHEESE.includes(category)) return 'cheese';
  if (FDC_FATS.includes(category) && (ingredients === null || fatLed(ingredients))) return 'fat';
  if (FDC_MIXED_NUTS.includes(category) && fatLed(ingredients)) return 'fat';
  return 'food';
}

// ------------------------------------------------------------------ Open Food Facts

const has = (tags: string[], re: RegExp) => tags.some((t) => re.test(t));

/** The kind of an Open Food Facts record, from its category tags, serving text and ingredients. */
export function offFoodKind(tags: string[], servingText: string | null, ingredients: string | null): FoodKind {
  const serving = (servingText ?? '').toLowerCase();
  const byVolume = /\d\s*(ml|cl|l)\b|fl\.?\s*oz/.test(serving) && !/\d\s*(g|grams?)\s*\)?\s*$/.test(serving.trim());
  // Sold dry, as a powder or mix ("en:milks-liquid-and-powder" says nothing either way).
  const dry = has(tags, /^en:(dehydrated-|powdered-|instant-beverages|drink-mixes)|powders$/);
  const notDrink = has(tags, /^en:(yogurts|cottage-cheeses|cheeses|desserts|candies|chocolates|confectioneries|sweets)$/);
  if (has(tags, /^en:(waters|spring-waters|mineral-waters|natural-mineral-waters)$/) && !has(tags, /flavou?red/) && plainWater(ingredients)) {
    return 'water';
  }
  const drinkTag = has(tags, /^en:(beverages|sodas|energy-drinks|sports-drinks|juices|fruit-juices|milks|plant-based-milks|drinkable-yogurts|iced-teas|waters)$/);
  if (!dry && (byVolume || (drinkTag && !notDrink))) return 'beverage';
  if (has(tags, /^en:cheeses$/) && !has(tags, /snack|cracker|pasta|macaroni|dinners/)) return 'cheese';
  const fatTag = has(tags, /^en:(nuts|nut-butters|peanut-butters|almonds|cashew-nuts|walnuts|pistachios|seeds|vegetable-oils|olive-oils|oils|butters)$/);
  const sweetTag = has(tags, /confectioner|candies|cookies|biscuits|cereals|bars$|sandwich|cocoa/);
  if (fatTag && !sweetTag && (ingredients === null || fatLed(ingredients))) return 'fat';
  return 'food';
}
