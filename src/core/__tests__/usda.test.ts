import search from '../__fixtures__/upstream/usda-search-749826579481.json';
import empty from '../__fixtures__/upstream/usda-search-empty.json';
import welchs from '../__fixtures__/upstream/usda-search-0034856840688.json';
import { fdcCategory, fdcQueriesFor, fdcSearchUrl, parseFdcFood, pickFdcFood, type FdcSearchResponse } from '../usda';

// A recorded FoodData Central /foods/search response, trimmed to two foods.
const response = search as FdcSearchResponse;

describe('pickFdcFood', () => {
  it('picks the branded food whose GTIN is the barcode, ignoring other search hits', () => {
    expect(pickFdcFood('0749826579481', response)?.fdcId).toBe(2127166);
  });

  it('finds nothing in an empty search or for another barcode', () => {
    expect(pickFdcFood('0749826579481', empty as FdcSearchResponse)).toBeNull();
    expect(pickFdcFood('0850000429093', response)).toBeNull();
  });

  it('prefers the newest record when several share the GTIN', () => {
    const food = response.foods![0];
    const older = { ...food, fdcId: 1, publishedDate: '2019-04-01' };
    const newer = { ...food, fdcId: 2, publishedDate: '2024-04-01' };
    expect(pickFdcFood('0749826579481', { foods: [older, newer] })?.fdcId).toBe(2);
  });

  it('matches GTIN-14 records with leading zeros', () => {
    const food = { ...response.foods![0], gtinUpc: '00749826579481' };
    expect(pickFdcFood('0749826579481', { foods: [food] })).not.toBeNull();
  });
});

describe('parseFdcFood', () => {
  it('works per-100 g values back to one serving, rounded as the label prints them', () => {
    const out = parseFdcFood('0749826579481', pickFdcFood('0749826579481', response)!);
    expect(out).toEqual({
      kind: 'product',
      fdcId: 2127166,
      product: {
        code: '0749826579481',
        name: 'Protein Powder',
        brand: 'Pure Protein',
        category: 'powder',
        servingLabel: '1 scoop (39 g)',
        // 64.1 g and 410 kcal per 100 g, 39 g scoop: 25.0 g and 159.9 kcal.
        proteinG: 25,
        kcal: 160,
        // Not on this record: a data gap, not zero.
        addedSugarG: null,
        // 3.85 g per 100 g: 1.50 g, to the nearest 0.5 g.
        satFatG: 1.5,
        // 256 mg per 100 g: 99.8 mg, to the nearest 5 mg.
        sodiumMg: 100,
        sugarAlcoholG: null,
        ingredients: expect.stringContaining('ULTRAFILTERED WHEY PROTEIN CONCENTRATE'),
        source: 'usda',
        servingG: 39,
        // Kept per 100 g as the record stores them, for the everyday score.
        per100g: { kcal: 410, sugarsG: 5.13, satFatG: 3.85, fatG: 6.41, carbsG: 20.5, sodiumMg: 256, fiberG: 0, proteinG: 64.1 },
        kind: 'food',
      },
    });
  });

  it('prints the serving weight as the label does, not as the 32-bit float USDA stores', () => {
    // The live search returns 26.600000381469727 for a 26.6 g scoop (fdcId 1976876).
    const food = { ...response.foods![0], servingSize: 26.600000381469727, householdServingFullText: '1 SCOOP' };
    const out = parseFdcFood('0749826579481', food);
    expect(out.kind === 'product' && out.product.servingLabel).toBe('1 scoop (26.6 g)');
  });

  it('reads a shake labeled in mL, whose amounts FoodData Central gives per 100 mL', () => {
    // Orgain Grass-Fed Protein Shake, Creamy Chocolate (fdcId 2640579), as the live search returns it.
    const food = {
      fdcId: 2640579,
      description: 'ORGANIC GRASS-FED PROTEIN 26G SHAKE, CREAMY CHOCOLATE, CREAMY CHOCOLATE',
      gtinUpc: '851770006255',
      brandName: 'ORGAIN',
      ingredients: 'FILTERED WATER, ORGAIN ORGANIC PROTEIN BLEND (GRASS FED ORGANIC MILK PROTEIN CONCENTRATE, ORGANIC WHEY PROTEIN CONCENTRATE), ORGANIC ERYTHRITOL',
      servingSize: 414.0,
      servingSizeUnit: 'MLT',
      householdServingFullText: '1 Bottle',
      foodCategory: 'Energy, Protein & Muscle Recovery Drinks',
      foodNutrients: [
        { nutrientId: 1093, value: 60.0 },
        { nutrientId: 1235, value: 0.0 },
        { nutrientId: 1258, value: 0.24 },
        { nutrientId: 1008, value: 39.0 },
        { nutrientId: 1003, value: 6.28 },
      ],
    };
    const out = parseFdcFood('0851770006255', food);
    expect(out).toMatchObject({
      kind: 'product',
      product: { servingLabel: '1 bottle (414 mL)', proteinG: 26, kcal: 160, addedSugarG: 0, satFatG: 1, sodiumMg: 250 },
    });
  });

  it('is incomplete without a serving size in grams or mL', () => {
    const food = { ...response.foods![0], servingSizeUnit: 'oz' };
    expect(parseFdcFood('x', food)).toMatchObject({ kind: 'incomplete', name: 'Protein Powder', brand: 'Pure Protein' });
  });
});

describe('helpers', () => {
  it('searches the 12-digit UPC-A first, then the 13-digit form, with the key as a parameter', () => {
    expect(fdcQueriesFor('0749826579481')).toEqual(['749826579481', '0749826579481']);
    expect(fdcQueriesFor('5000159484695')).toEqual(['5000159484695']);
    expect(fdcQueriesFor('749826579481')).toEqual(['749826579481']);
    expect(fdcSearchUrl('749826579481', 'KEY')).toBe(
      'https://api.nal.usda.gov/fdc/v1/foods/search?query=749826579481&dataType=Branded&pageSize=10&api_key=KEY',
    );
  });

  it('matches a record FoodData Central stores with the 13-digit code', () => {
    expect(pickFdcFood('0034856840688', welchs as FdcSearchResponse)?.fdcId).toBe(2674411);
  });

  it('puts bars against bars and powders against powders', () => {
    expect(fdcCategory({ fdcId: 1, foodCategory: 'Snack, Energy & Granola Bars' })).toBe('bar');
    expect(fdcCategory({ fdcId: 1, description: 'PROTEIN BAR' })).toBe('bar');
    expect(fdcCategory({ fdcId: 1, householdServingFullText: '2 SCOOPS' })).toBe('powder');
    expect(fdcCategory({ fdcId: 1, description: 'GREEK YOGURT' })).toBe('other');
  });
});
