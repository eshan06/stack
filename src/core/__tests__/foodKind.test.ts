/**
 * What kind of food a record is, for the everyday score: each source's own categories, the
 * serving unit and the ingredient list.
 */
import { fdcFoodKind, firstIngredient, fvlPercent, isRedMeatLed, offFoodKind } from '../foodKind';

describe('the ingredient list', () => {
  it('reads the first ingredient without its brackets or a "made from"', () => {
    expect(firstIngredient('Ingredients: Enriched corn meal (corn meal, iron), vegetable oil')).toBe('enriched corn meal');
    expect(firstIngredient('Made from roasted peanuts, salt')).toBe('roasted peanuts');
    expect(firstIngredient(null)).toBeNull();
    expect(firstIngredient('  ')).toBeNull();
  });

  it('sees red meat only when it leads, and not as a flavor or a broth', () => {
    expect(isRedMeatLed('Beef, water, salt')).toBe(true);
    expect(isRedMeatLed('Pork, sugar')).toBe(true);
    expect(isRedMeatLed('Beef broth, carrots')).toBe(false);
    expect(isRedMeatLed('Chicken, beef')).toBe(false);
    expect(isRedMeatLed(null)).toBe(false);
  });

  it('counts a single fruit, vegetable or legume, or its 100% juice, as all of it', () => {
    expect(fvlPercent('Apples')).toBe(100);
    expect(fvlPercent('Green beans, water, salt')).toBe(100);
    expect(fvlPercent('100% orange juice')).toBe(100);
    expect(fvlPercent('Chickpeas, water, sea salt')).toBe(100);
  });

  it('counts nothing for nuts, mixed foods or none listed (the 2023 formula leaves nuts out)', () => {
    expect(fvlPercent('Almonds')).toBe(0);
    expect(fvlPercent('Peanuts, salt')).toBe(0);
    expect(fvlPercent('Sugar, apples')).toBe(0);
    expect(fvlPercent('Corn, sunflower oil, salt')).toBe(0);
    expect(fvlPercent(null)).toBe(0);
  });
});

describe('a USDA record', () => {
  const kind = (foodCategory: string, unit: 'g' | 'mL' | null, ingredients: string | null, description = '') =>
    fdcFoodKind({ foodCategory, description }, unit, ingredients);

  it('reads drinks from the category or a serving in mL', () => {
    expect(kind('Soda', 'mL', 'Carbonated water, sugar')).toBe('beverage');
    expect(kind('Milk', 'g', 'Milk, vitamin D3')).toBe('beverage');
    expect(kind('Other Snacks', 'mL', 'Water, sugar')).toBe('beverage');
  });

  it('keeps a powder or mix in a drink category a food: it is scored as sold', () => {
    expect(kind('Other Drinks', 'g', 'Sugar, citric acid', 'Lemonade drink mix')).toBe('food');
  });

  it('calls only plain water water', () => {
    expect(kind('Water', 'mL', 'Purified water, magnesium sulfate, potassium bicarbonate')).toBe('water');
    expect(kind('Water', 'mL', null)).toBe('water');
    expect(kind('Water', 'mL', 'Water, natural flavor, sucralose')).toBe('beverage');
  });

  it('reads cheese, and fats, oils, nuts and seeds only when one leads the list', () => {
    expect(kind('Cheese', 'g', 'Pasteurized milk, salt, cultures, enzymes')).toBe('cheese');
    expect(kind('Nut & Seed Butters', 'g', 'Peanuts, salt')).toBe('fat');
    expect(kind('Nut & Seed Butters', 'g', 'Sugar, palm oil, hazelnuts, cocoa')).toBe('food');
    expect(kind('Popcorn, Peanuts, Seeds & Related Snacks', 'g', 'Roasted peanuts and sugar, salt')).toBe('fat');
    expect(kind('Popcorn, Peanuts, Seeds & Related Snacks', 'g', 'Popcorn, sunflower oil and salt')).toBe('food');
  });

  it('makes anything else a food', () => {
    expect(kind('Other Snacks', 'g', 'Enriched corn meal, vegetable oil')).toBe('food');
    expect(kind('', null, null)).toBe('food');
  });
});

describe('an Open Food Facts record', () => {
  it('reads drinks from the tags or a serving by volume', () => {
    expect(offFoodKind(['en:beverages', 'en:sodas'], '1 can (355 ml)', 'Carbonated water, sugar')).toBe('beverage');
    expect(offFoodKind(['en:snacks'], '12 fl oz', null)).toBe('beverage');
    expect(offFoodKind(['en:dairies', 'en:milks', 'en:milks-liquid-and-powder'], '240 ml', 'Milk')).toBe('beverage');
  });

  it('keeps drink mixes, yogurts and sweets foods', () => {
    expect(offFoodKind(['en:beverages', 'en:drink-mixes'], '1 scoop (10 g)', 'Sugar')).toBe('food');
    expect(offFoodKind(['en:beverages', 'en:yogurts'], '1 cup (170 g)', 'Milk')).toBe('food');
  });

  it('calls only plain unflavored water water', () => {
    expect(offFoodKind(['en:beverages', 'en:waters', 'en:spring-waters'], '500 ml', 'Spring water')).toBe('water');
    expect(offFoodKind(['en:beverages', 'en:waters', 'en:flavored-waters'], '500 ml', 'Water, natural flavors')).toBe('beverage');
  });

  it('reads cheese, but not cheese crackers or mac and cheese', () => {
    expect(offFoodKind(['en:dairies', 'en:cheeses'], '1 slice (21 g)', 'Milk, salt')).toBe('cheese');
    expect(offFoodKind(['en:cheeses', 'en:macaroni-and-cheese'], '70 g', 'Pasta, cheese')).toBe('food');
  });

  it('reads nut butters and nuts as fats, unless sweets or a sugar-led list say otherwise', () => {
    expect(offFoodKind(['en:spreads', 'en:nut-butters', 'en:peanut-butters'], '2 tbsp (32 g)', 'Roasted peanuts, sugar, salt')).toBe('fat');
    expect(offFoodKind(['en:nuts', 'en:almonds'], '28 g', null)).toBe('fat');
    expect(offFoodKind(['en:nut-butters', 'en:cocoa-and-hazelnuts-spreads'], '37 g', 'Sugar, palm oil, hazelnuts')).toBe('food');
    expect(offFoodKind(['en:nuts', 'en:bars'], '40 g', 'Almonds, honey')).toBe('food');
  });
});
