import { RULES } from '../../../core/__fixtures__/rules';
import { EMPTY_AVOID_LIST } from '../../../core/clean';
import type { Product } from '../../../core/product';
import type { SupplementLabel } from '../../../core/supplement';
import type { StackEntry } from '../../../data/logView';
import { ADDED_SUGAR_DAILY_VALUE_G, addedSugar, labelFlags, paneRows, pullText, shortName } from '../scorePane';

function food(name: string, clean: number | null, label: Partial<Product> = {}, addedAt = 0): StackEntry {
  const data: Product = {
    code: name,
    name,
    brand: 'Brand',
    category: 'powder',
    servingLabel: null,
    proteinG: 25,
    kcal: 120,
    addedSugarG: null,
    satFatG: null,
    sodiumMg: null,
    sugarAlcoholG: null,
    ingredients: null,
    source: 'usda',
    ...label,
  };
  return {
    code: name,
    mode: 'food',
    key: `food:${name}`,
    title: `Brand ${name}`,
    addedAt,
    row: {
      code: name,
      mode: 'food',
      name,
      brand: 'Brand',
      source: 'usda',
      data,
      sourceInfo: null,
      savedAt: 0,
    },
    scores: clean === null ? null : { clean, gains: null, safety: null },
    swap: null,
  };
}

function supplement(name: string, clean: number, otherIngredients: string, addedAt = 0): StackEntry {
  const data = {
    code: name,
    name,
    brand: 'Brand',
    servingLabel: null,
    servingG: null,
    servingWord: 'a scoop',
    rows: [],
    otherIngredients,
    statements: [],
    source: 'dsld',
  } as unknown as SupplementLabel;
  return {
    code: name,
    mode: 'supplement',
    key: `supplement:${name}`,
    title: `Brand ${name}`,
    addedAt,
    row: {
      code: name,
      mode: 'supplement',
      name,
      brand: 'Brand',
      source: 'dsld',
      data,
      sourceInfo: null,
      savedAt: 0,
    },
    scores: { clean, gains: null, safety: null },
    swap: null,
  };
}

describe('paneRows', () => {
  it('lists the highest Clean first, each with its pull on the exact average, and the pulls add up to zero', () => {
    const rows = paneRows([food('a', 42, {}, 1), food('b', 95, {}, 2), food('c', 74, {}, 3)]);
    expect(rows.map((r) => r.clean)).toEqual([95, 74, 42]);
    // The exact average is 70.33..., so the pulls are 8.22, 1.22 and -9.44 (over 3 products).
    expect(rows[0].pull).toBeCloseTo((95 - 211 / 3) / 3, 10);
    expect(rows.reduce((sum, r) => sum + (r.pull ?? 0), 0)).toBeCloseTo(0, 10);
  });

  it('puts products with no Clean score last, with no pull, and leaves them out of the average', () => {
    const rows = paneRows([food('none', null, {}, 1), food('x', 80, {}, 2), food('y', 60, {}, 3)]);
    expect(rows.map((r) => r.entry.code)).toEqual(['x', 'y', 'none']);
    expect(rows[2].pull).toBeNull();
    expect(rows[0].pull).toBe(5);
  });

  it('keeps the order products were added for ties', () => {
    expect(paneRows([food('late', 70, {}, 9), food('early', 70, {}, 1)]).map((r) => r.entry.code)).toEqual(['early', 'late']);
  });
});

describe('pullText', () => {
  it('prints one decimal with a sign, and a true minus', () => {
    expect(pullText(4)).toBe('+4.0');
    expect(pullText(-4.8333)).toBe('−4.8');
    expect(pullText(0.04)).toBe('0.0');
    expect(pullText(-0.04)).toBe('0.0');
  });
});

describe('addedSugar', () => {
  it('adds one serving of each product over the labels that print the line, against the 50 g Daily Value', () => {
    const sugar = addedSugar([food('a', 90, { addedSugarG: 9 }), food('b', 80, { addedSugarG: 5 }), food('c', 70)]);
    expect(sugar).toEqual({
      grams: 14,
      known: 2,
      total: 3,
      percentOfDailyValue: 28,
    });
    expect(ADDED_SUGAR_DAILY_VALUE_G).toBe(50);
  });

  it('sums fractional grams without float noise (0.1 g + 0.2 g is 0.3 g)', () => {
    const sugar = addedSugar([food('a', 90, { addedSugarG: 0.1 }), food('b', 80, { addedSugarG: 0.2 })]);
    expect(sugar?.grams).toBe(0.3);
    expect(sugar?.percentOfDailyValue).toBe(1);
  });

  it('counts 0 g as known, and is null when no label prints it', () => {
    expect(addedSugar([food('a', 90, { addedSugarG: 0 })])).toEqual({
      grams: 0,
      known: 1,
      total: 1,
      percentOfDailyValue: 0,
    });
    expect(addedSugar([food('a', 90)])).toBeNull();
    expect(addedSugar([])).toBeNull();
  });
});

describe('labelFlags', () => {
  it('finds dyes and sweeteners across foods and supplements, counting products and naming each once', () => {
    const flags = labelFlags(
      [
        food('cake', 42, {
          ingredients: 'whey protein, sugar, red 40, yellow 5, sucralose',
        }),
        supplement('razz', 58, 'citric acid, sucralose, acesulfame potassium, blue 1'),
        food('plain', 95, {
          ingredients: 'whey protein isolate, sunflower lecithin',
        }),
      ],
      RULES.clean,
      EMPTY_AVOID_LIST,
    );
    const byId = Object.fromEntries(flags.map((f) => [f.rule.id, f]));
    expect(Object.keys(byId)).toEqual(['C4', 'C7']);
    expect(byId.C4.products).toBe(2);
    expect(byId.C4.found).toEqual(expect.arrayContaining(['Red 40', 'Yellow 5', 'Blue 1']));
    expect(byId.C7.products).toBe(2);
    expect(byId.C7.found[0]).toBe('sucralose');
  });

  it('shows an opt-in rule only when it is on the avoid list', () => {
    const stack = [food('bar', 70, { ingredients: 'peanuts, sunflower oil, salt' })];
    expect(labelFlags(stack, RULES.clean, EMPTY_AVOID_LIST)).toEqual([]);
    const picked = labelFlags(stack, RULES.clean, {
      picked: ['C10'],
      switchedOff: [],
    });
    expect(picked.map((f) => f.rule.id)).toEqual(['C10']);
  });

  it('skips a product with no ingredient list, and a stored label this engine cannot read', () => {
    const broken = {
      ...supplement('old', 60, 'sucralose'),
      row: { ...supplement('old', 60, 'sucralose').row, data: { name: 'old' } },
    };
    expect(labelFlags([food('blank', 80), broken], RULES.clean, EMPTY_AVOID_LIST)).toEqual([]);
    expect(addedSugar([broken])).toBeNull();
  });
});

describe('shortName', () => {
  it('keeps a short title whole, and cuts a long one to its first two words before the comma', () => {
    expect(shortName('Summit Whey Protein, Birthday Cake')).toBe('Summit Whey');
    expect(shortName('Slate Classic, Chocolate')).toBe('Slate Classic');
    expect(shortName('Kaged Pre-Kaged Grape')).toBe('Kaged Pre-Kaged');
    expect(shortName('Quest Bar')).toBe('Quest Bar');
  });
});
