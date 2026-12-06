import search from '../__fixtures__/upstream/usda-search-749826579481.json';
import empty from '../__fixtures__/upstream/usda-search-empty.json';
import { fdcCategory, fdcQueryFor, fdcSearchUrl, parseFdcFood, pickFdcFood, tidyName, type FdcSearchResponse } from '../usda';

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
      },
    });
  });

  it('is incomplete without a gram serving size', () => {
    const food = { ...response.foods![0], servingSizeUnit: 'ml' };
    expect(parseFdcFood('x', food)).toMatchObject({ kind: 'incomplete', name: 'Protein Powder', brand: 'Pure Protein' });
  });
});

describe('helpers', () => {
  it('searches for the 12-digit UPC-A that FoodData Central stores, with the key as a parameter', () => {
    expect(fdcQueryFor('0749826579481')).toBe('749826579481');
    expect(fdcQueryFor('5000159484695')).toBe('5000159484695');
    expect(fdcSearchUrl('0749826579481', 'KEY')).toBe(
      'https://api.nal.usda.gov/fdc/v1/foods/search?query=749826579481&dataType=Branded&pageSize=10&api_key=KEY',
    );
  });

  it('title-cases names stored in capitals and leaves mixed case alone', () => {
    expect(tidyName('PURE PROTEIN')).toBe('Pure Protein');
    expect(tidyName('CHOCOLATE (DOUBLE RICH)')).toBe('Chocolate (Double Rich)');
    expect(tidyName('Quest Nutrition')).toBe('Quest Nutrition');
    expect(tidyName('  ')).toBeNull();
  });

  it('puts bars against bars and powders against powders', () => {
    expect(fdcCategory({ fdcId: 1, foodCategory: 'Snack, Energy & Granola Bars' })).toBe('bar');
    expect(fdcCategory({ fdcId: 1, description: 'PROTEIN BAR' })).toBe('bar');
    expect(fdcCategory({ fdcId: 1, householdServingFullText: '2 SCOOPS' })).toBe('powder');
    expect(fdcCategory({ fdcId: 1, description: 'GREEK YOGURT' })).toBe('other');
  });
});
