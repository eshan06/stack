import { detectCategory, offApiUrl, offProductPageUrl, parseOffResponse, type OffProduct } from '../openFoodFacts';

// Record shapes follow Open Food Facts API v2 responses; the products are made up.
const bar: OffProduct = {
  code: '0841234500214',
  product_name: 'Cookie Dough Protein Bar',
  brands: 'Summit Crunch, Summit Foods',
  categories_tags: ['en:snacks'],
  serving_size: '1 bar (60 g)',
  serving_quantity: 60,
  nutriments: { proteins_serving: 20, 'energy-kcal_serving': 200, proteins_100g: 33.3, 'energy-kcal_100g': 333 },
  ingredients_text_en: 'Protein blend (milk protein isolate, whey protein isolate), soluble corn fiber, almonds',
};

describe('parseOffResponse', () => {
  it('reads a found product with serving values', () => {
    expect(parseOffResponse('0841234500214', { status: 1, product: bar })).toEqual({
      kind: 'product',
      product: {
        code: '0841234500214',
        name: 'Cookie Dough Protein Bar',
        brand: 'Summit Crunch',
        category: 'bar',
        servingLabel: '1 bar (60 g)',
        proteinG: 20,
        kcal: 200,
        ingredients: 'Protein blend (milk protein isolate, whey protein isolate), soluble corn fiber, almonds',
        addedSugarG: null,
        satFatG: null,
        sodiumMg: null,
        sugarAlcoholG: null,
        source: 'off',
        servingG: 60,
        // The record's own per-100 g values; the rest are not on it.
        per100g: { kcal: 333, sugarsG: null, satFatG: null, fatG: null, carbsG: null, sodiumMg: null, fiberG: null, proteinG: 33.3 },
        kind: 'food',
      },
    });
  });

  it('reads the Clean score nutrients per serving, sodium in mg, rounded as a label rounds them', () => {
    const p: OffProduct = {
      ...bar,
      nutriments: {
        ...bar.nutriments,
        'added-sugars_serving': 3.4,
        'saturated-fat_100g': 6.6,
        sodium_serving: 0.2125,
        polyols_serving: 11.2,
      },
    };
    const out = parseOffResponse('x', { status: 1, product: p });
    expect(out.kind === 'product' && [out.product.addedSugarG, out.product.satFatG, out.product.sodiumMg, out.product.sugarAlcoholG]).toEqual([
      3, 4, 210, 11,
    ]);
  });

  it('works per serving from per-100 g values and the serving size', () => {
    const p: OffProduct = {
      ...bar,
      nutriments: { proteins_100g: '80', 'energy-kcal_100g': 400 },
      serving_quantity: '30',
      serving_size: '1 scoop (30 g)',
    };
    const out = parseOffResponse('x', { status: 1, product: p });
    expect(out.kind === 'product' && [out.product.proteinG, out.product.kcal]).toEqual([24, 120]);
  });

  it('turns kJ into kcal when kcal is missing', () => {
    const p: OffProduct = { ...bar, nutriments: { proteins_serving: 20, 'energy-kj_serving': 836.8 } };
    const out = parseOffResponse('x', { status: 1, product: p });
    expect(out.kind === 'product' && out.product.kcal).toBe(200);
  });

  it('treats a whole bar as one serving when no serving size is given', () => {
    const p: OffProduct = {
      ...bar,
      serving_quantity: undefined,
      serving_size: undefined,
      product_quantity: 45,
      nutriments: { proteins_100g: 40, 'energy-kcal_100g': 400 },
    };
    const out = parseOffResponse('x', { status: 1, product: p });
    expect(out.kind === 'product' && [out.product.proteinG, out.product.kcal]).toEqual([18, 180]);
  });

  it('says incomplete when protein or calories cannot be worked out per serving', () => {
    const p: OffProduct = { ...bar, categories_tags: [], product_name: 'Whey', serving_quantity: undefined, serving_size: undefined, nutriments: { proteins_100g: 80, 'energy-kcal_100g': 400 } };
    expect(parseOffResponse('x', { status: 1, product: p })).toEqual({ kind: 'incomplete', name: 'Whey', brand: 'Summit Crunch' });
  });

  it('says not found for status 0 or no product', () => {
    expect(parseOffResponse('x', { status: 0, status_verbose: 'product not found' })).toEqual({ kind: 'not-found' });
    expect(parseOffResponse('x', { status: 1 })).toEqual({ kind: 'not-found' });
  });

  it('falls back to the local-language name and ingredients', () => {
    const p: OffProduct = { ...bar, product_name: 'Barre protéinée', ingredients_text_en: '', ingredients_text: 'Isolat de protéines de lait' };
    const out = parseOffResponse('x', { status: 1, product: p });
    expect(out.kind === 'product' && [out.product.name, out.product.ingredients]).toEqual(['Barre protéinée', 'Isolat de protéines de lait']);
  });
});

describe('detectCategory', () => {
  it.each([
    [{ categories_tags: ['en:protein-bars'] }, null, 'bar'],
    [{ product_name: 'Chocolate Chip Bar' }, null, 'bar'],
    [{ serving_size: '1 BAR (68 g)' }, null, 'bar'],
    [{ categories_tags: ['en:protein-powders'] }, null, 'powder'],
    [{ product_name: '100% Whey Gold Standard' }, null, 'powder'],
    [{ serving_size: '1 scoop (31 g)' }, null, 'powder'],
    [{ product_name: 'Protein shake' }, 75, 'powder'],
    [{ product_name: 'Protein shake' }, 6, 'other'],
  ] as [OffProduct, number | null, string][])('%j (%p g/100 g) is %s', (p, protein100g, expected) => {
    expect(detectCategory(p, protein100g)).toBe(expected);
  });
});

describe('URLs', () => {
  it('asks API v2 for only the fields the app reads', () => {
    expect(offApiUrl('0841234500214')).toBe(
      'https://world.openfoodfacts.org/api/v2/product/0841234500214.json?fields=code,product_name,product_name_en,brands,categories_tags,nutriments,serving_size,serving_quantity,product_quantity,ingredients_text,ingredients_text_en',
    );
    expect(offProductPageUrl('0841234500214')).toBe('https://world.openfoodfacts.org/product/0841234500214');
  });
});
