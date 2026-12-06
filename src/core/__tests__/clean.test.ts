import { RULES } from '../__fixtures__/rules';
import {
  computeClean,
  deductions,
  isPersonal,
  levelFor,
  matchIngredientRule,
  matchText,
  type AvoidList,
  type CleanInput,
  type CleanResult,
} from '../clean';
import { isUnscorable } from '../gains';
import type { IngredientRule } from '../rules';

const NONE: CleanInput = {
  addedSugarG: 0,
  satFatG: 0,
  sodiumMg: 0,
  sugarAlcoholG: null,
  ingredients: 'Whey protein isolate, cocoa',
};

function clean(input: Partial<CleanInput>, avoid?: AvoidList): CleanResult {
  const result = computeClean({ ...NONE, ...input }, RULES.clean, avoid);
  if (isUnscorable(result)) throw new Error('unscorable');
  return result;
}

const rule = (id: string) => RULES.clean.rules.find((r) => r.id === id)!;
const finding = (result: CleanResult, id: string) => result.findings.find((f) => f.rule.id === id)!;
const found = (id: string, ingredients: string) => matchIngredientRule(rule(id) as IngredientRule, ingredients);
const pick = (...ids: string[]): AvoidList => ({ picked: ids, switchedOff: [] });

it('starts every product at 100', () => {
  const r = clean({});
  expect(r.score).toBe(100);
  expect(r.yourScore).toBe(100);
  expect(r.band).toBe('good');
  expect(deductions(r)).toEqual([]);
  expect(r.gaps).toEqual([]);
});

describe('levels', () => {
  it('is low at the low cut-off, high at the high cut-off, medium between', () => {
    expect(levelFor(2.5, 2.5, 10)).toBe('low');
    expect(levelFor(3, 2.5, 10)).toBe('medium');
    expect(levelFor(9.9, 2.5, 10)).toBe('medium');
    expect(levelFor(10, 2.5, 10)).toBe('high');
  });
});

describe('C1 added sugars', () => {
  it.each([
    [0, 0],
    [2.5, 0],
    [3, 10],
    [9, 10],
    [10, 25],
    [36, 25],
  ])('%p g takes off %p', (grams, points) => {
    expect(clean({ addedSugarG: grams }).score).toBe(100 - points);
    expect(finding(clean({ addedSugarG: grams }), 'C1').level).toBe(
      points === 0 ? 'low' : points === 10 ? 'medium' : 'high',
    );
  });
});

describe('C2 saturated fat', () => {
  it.each([
    [0, 0],
    [1, 0],
    [1.5, 5],
    [3.5, 5],
    [4, 15],
    [10, 15],
  ])('%p g takes off %p', (grams, points) => {
    expect(clean({ satFatG: grams }).score).toBe(100 - points);
  });
});

describe('C3 sodium', () => {
  it.each([
    [0, 0],
    [115, 0],
    [120, 3],
    [450, 3],
    [460, 10],
    [900, 10],
  ])('%p mg takes off %p', (mg, points) => {
    expect(clean({ sodiumMg: mg }).score).toBe(100 - points);
  });
});

describe('C4 certified dyes', () => {
  it.each([
    'Sugar, Red 40, salt',
    'Sugar, FD&C Red No. 40, salt',
    'sugar, red #40 lake',
    'Colors (Yellow 5, Blue 1)',
    'tartrazine',
    'FD&C YELLOW #6',
  ])('finds a dye in "%s" and takes off 10 once', (ingredients) => {
    const r = clean({ ingredients });
    expect(r.score).toBe(90);
    expect(finding(r, 'C4').found.length).toBeGreaterThan(0);
  });

  it('takes off 10 once however many dyes are listed', () => {
    const r = clean({ ingredients: 'Red 40, Yellow 5, Yellow 6, Blue 1, Blue 2, Green 3' });
    expect(r.score).toBe(90);
    expect(finding(r, 'C4').found).toEqual(['Red 40', 'Yellow 5', 'Yellow 6', 'Blue 1', 'Blue 2', 'Green 3']);
  });

  it('ignores colours from plants and numbers that are not the dye', () => {
    expect(clean({ ingredients: 'Red cabbage extract (color), beet juice, spirulina extract' }).score).toBe(100);
    expect(found('C4', 'Red 400 blend')).toEqual([]);
  });
});

describe('C5 Red No. 3', () => {
  it('takes off 20, and is not mistaken for Red 40 or Red 30', () => {
    expect(clean({ ingredients: 'Sugar, FD&C Red No. 3' }).score).toBe(80);
    expect(found('C5', 'Red 40')).toEqual([]);
    expect(found('C5', 'Red 30')).toEqual([]);
    expect(found('C5', 'erythrosine')).toEqual(['Red 3']);
  });

  it('adds to the certified dyes rule when both are listed', () => {
    expect(clean({ ingredients: 'Red 3, Red 40' }).score).toBe(70);
  });
});

describe('C6 titanium dioxide', () => {
  it('takes off 10', () => {
    expect(clean({ ingredients: 'Sugar, titanium dioxide (color)' }).score).toBe(90);
    expect(clean({ ingredients: 'Sugar, color (E171)' }).score).toBe(90);
  });
});

describe('C7 sweeteners', () => {
  it('takes off 5 once for the whole class', () => {
    const r = clean({ ingredients: 'Whey, sucralose, acesulfame-K, stevia leaf extract' });
    expect(r.score).toBe(95);
    expect(finding(r, 'C7').found).toEqual(['sucralose', 'acesulfame K', 'stevia']);
  });

  it.each([
    'aspartame',
    'saccharin',
    'acesulfame potassium',
    'Reb M',
    'monk fruit extract',
    'luo han guo',
    'neotame',
    'advantame',
  ])('finds %s', (s) => {
    expect(clean({ ingredients: `Whey, ${s}` }).score).toBe(95);
  });

  it('does not count sugar alcohols or allulose as sweeteners', () => {
    expect(clean({ ingredients: 'Whey, erythritol, maltitol, allulose' }).score).toBe(100);
  });

  it('can be switched off for your own score only', () => {
    const r = clean({ ingredients: 'Whey, sucralose' }, { picked: [], switchedOff: ['C7'] });
    expect(r.score).toBe(95);
    expect(r.yourScore).toBe(100);
    expect(isPersonal(r)).toBe(true);
    expect(deductions(r)).toEqual([]);
  });
});

describe('C8 erythritol, opt-in', () => {
  it('shows a note but takes nothing off unless picked', () => {
    const r = clean({ ingredients: 'Whey, erythritol' });
    expect(r.score).toBe(100);
    expect(finding(r, 'C8').status).toBe('info');
  });

  it('takes 5 off your score only when picked', () => {
    const r = clean({ ingredients: 'Whey, erythritol' }, pick('C8'));
    expect(r.score).toBe(100);
    expect(r.yourScore).toBe(95);
    expect(finding(r, 'C8')).toMatchObject({ status: 'deducts', standardPoints: 0, yourPoints: 5 });
  });
});

describe('C9 sugar alcohols, opt-in', () => {
  it('counts 10 g or more a serving', () => {
    expect(clean({ sugarAlcoholG: 9 }, pick('C9')).yourScore).toBe(100);
    expect(clean({ sugarAlcoholG: 10 }, pick('C9')).yourScore).toBe(95);
    expect(finding(clean({ sugarAlcoholG: 12 }), 'C9').status).toBe('info');
  });

  it('treats a missing sugar alcohol line as none declared, not a data gap', () => {
    const r = clean({ sugarAlcoholG: null }, pick('C9'));
    expect(r.yourScore).toBe(100);
    expect(r.gaps).toEqual([]);
  });
});

describe('C10 seed oils, opt-in', () => {
  it('finds named seed oils in label order', () => {
    expect(found('C10', 'Cashew, milk powder, sunflower oil, cocoa mass, peanut paste (peanuts, peanut oil)')).toEqual([
      'sunflower oil',
      'peanut oil',
    ]);
    expect(found('C10', 'Soybean oil, canola oil')).toEqual(['soybean oil', 'canola oil']);
  });

  it('reads oils named in brackets or joined by and/or', () => {
    expect(found('C10', 'Sugar, vegetable oil (soybean and/or canola), salt')).toEqual(['soybean oil', 'canola oil']);
    expect(found('C10', 'High oleic sunflower and/or safflower oil')).toEqual(['sunflower oil', 'safflower oil']);
    expect(found('C10', 'Vegetable oil [corn, cottonseed]')).toEqual(['corn oil', 'cottonseed oil']);
    expect(found('C10', 'Hydrogenated vegetable oils (cottonseed, soybean, rapeseed), salt')).toEqual([
      'cottonseed oil',
      'soybean oil',
      'canola oil',
    ]);
  });

  it('ignores lecithin, protein, seeds, nuts and corn syrup', () => {
    expect(
      found('C10', 'Sunflower lecithin, soy protein isolate, sunflower seeds, peanuts, corn syrup, palm kernel oil'),
    ).toEqual([]);
    expect(found('C10', 'Lecithin (sunflower and/or soy lecithin), palm oil')).toEqual([]);
    expect(found('C10', 'Vegetable oil [palm kernel and palm oil], whey')).toEqual([]);
  });

  it('takes 5 off your score only when picked', () => {
    const ingredients = 'Whey, sunflower oil';
    expect(clean({ ingredients }).score).toBe(100);
    expect(finding(clean({ ingredients }), 'C10').status).toBe('clear');
    const r = clean({ ingredients }, pick('C10'));
    expect(r.score).toBe(100);
    expect(r.yourScore).toBe(95);
  });
});

describe('C11 carrageenan, opt-in', () => {
  it('takes 5 off your score only when picked', () => {
    expect(clean({ ingredients: 'Milk, carrageenan' }).score).toBe(100);
    expect(clean({ ingredients: 'Milk, carrageenan' }, pick('C11')).yourScore).toBe(95);
  });
});

describe('the reference bar: Barebells Caramel-Cashew', () => {
  // USDA FDC 2663833, 55 g bar. Saturated fat 7.27 g per 100 g -> 4 g on the label.
  const barebells: CleanInput = {
    addedSugarG: 0,
    satFatG: 4,
    sodiumMg: 50,
    sugarAlcoholG: null,
    ingredients:
      'PROTEIN BLEND (CALCIUM CASEINATE, WHEY PROTEIN CONCENTRATE, WHEY PROTEIN ISOLATE), GLYCEROL, COLLAGEN, MALITIOL, POLYDEXTROSE, COCOA BUTTER, WATER, CASHEW, MILK POWDER, SUNFLOWER OIL, COCOA MASS, PEANUT PASTE PEANUTS, PEANUT OIL), COCOA POWDER, NATURAL AND ARTIFICIAL FLAVORS, SOY LECITHIN, SUCRALOSE, ACESULFAME-K.',
  };

  it('scores 80: saturated fat high (-15) and sweeteners (-5)', () => {
    const r = computeClean(barebells, RULES.clean);
    if (isUnscorable(r)) throw new Error('unscorable');
    expect(r.score).toBe(80);
    expect(deductions(r).map((f) => [f.rule.id, f.yourPoints])).toEqual([
      ['C2', 15],
      ['C7', 5],
    ]);
    expect(finding(r, 'C7').found).toEqual(['sucralose', 'acesulfame K']);
  });

  it('scores 75 for someone avoiding seed oils, and stays 80 as the standard score', () => {
    const r = computeClean(barebells, RULES.clean, pick('C10'));
    if (isUnscorable(r)) throw new Error('unscorable');
    expect(r.score).toBe(80);
    expect(r.yourScore).toBe(75);
    expect(r.yourBand).toBe('caution');
    expect(finding(r, 'C10').found).toEqual(['sunflower oil', 'peanut oil']);
  });
});

describe('missing data', () => {
  it('takes nothing off for a missing nutrient and lists it as a gap', () => {
    const r = clean({ addedSugarG: null });
    expect(r.score).toBe(100);
    expect(finding(r, 'C1').status).toBe('unknown');
    expect(r.gaps).toEqual(['addedSugarG']);
  });

  it('lists a missing ingredient list as a gap', () => {
    const r = clean({ ingredients: null });
    expect(r.gaps).toEqual(['ingredients']);
    expect(finding(r, 'C4').status).toBe('unknown');
  });

  it('cannot score a product with no ingredients and no nutrients', () => {
    expect(
      computeClean(
        { addedSugarG: null, satFatG: null, sodiumMg: null, sugarAlcoholG: null, ingredients: null },
        RULES.clean,
      ),
    ).toEqual({
      unscorable: 'no-label-data',
    });
  });
});

it('never goes below 0', () => {
  const r = clean(
    {
      addedSugarG: 30,
      satFatG: 10,
      sodiumMg: 600,
      ingredients: 'Red 3, Red 40, titanium dioxide, sucralose, erythritol, canola oil, carrageenan',
    },
    pick('C8', 'C10', 'C11'),
  );
  expect(r.score).toBe(100 - 25 - 15 - 10 - 20 - 10 - 10 - 5);
  expect(r.yourScore).toBe(0);
});

it('writes colour names one way before matching', () => {
  expect(matchText('FD&C Red No. 40 Lake, Yellow #5')).toBe('red 40 lake, yellow 5');
});

it('follows the rules it is given, so a changed weight changes the score', () => {
  const changed = {
    ...RULES.clean,
    rules: RULES.clean.rules.map((r) => (r.id === 'C7' && r.kind === 'ingredient' ? { ...r, points: 10 } : r)),
  };
  const r = computeClean({ ...NONE, ingredients: 'Whey, sucralose' }, changed);
  if (isUnscorable(r)) throw new Error('unscorable');
  expect(r.score).toBe(90);
});
