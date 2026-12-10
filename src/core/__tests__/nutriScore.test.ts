/**
 * The Nutri-Score 2023 formula as rules.json carries it: the published thresholds, the special
 * cases for drinks, fats and cheese, and how a total lands on the app's 0 to 100 scale.
 */
import { RULES } from '../__fixtures__/rules';
import { energyPoints, isDrink, nutriScorePoints, saltFromSodium, scoreFromPoints, stepPoints, type NutriInput } from '../nutriScore';

const T = RULES.clean.everyday.nutriScore;
const TO = RULES.clean.everyday.toScore;

const NONE: NutriInput = {
  kcal: 0,
  sugarsG: 0,
  satFatG: 0,
  fatG: 0,
  sodiumMg: 0,
  fiberG: 0,
  proteinG: 0,
  fvlPct: 0,
  sweeteners: false,
  redMeat: false,
};

it('gives a point for each threshold a value is above, not at', () => {
  expect(stepPoints(3.4, T.sugarsG.food)).toBe(0);
  expect(stepPoints(3.5, T.sugarsG.food)).toBe(1);
  expect(stepPoints(100, T.sugarsG.food)).toBe(15);
  expect(stepPoints(4.1, T.fiberG)).toBe(1);
  expect(stepPoints(4.2, T.fiberG)).toBe(2);
});

it('reads salt as sodium times 2.5', () => {
  expect(saltFromSodium(400)).toBe(1);
  expect(saltFromSodium(893)).toBeCloseTo(2.2325);
});

it('scores the published food tables (Hot Cheetos per 100 g)', () => {
  const p = nutriScorePoints({ ...NONE, kcal: 607, sugarsG: 0, satFatG: 5.36, fatG: 39.3, sodiumMg: 893, fiberG: 3.6, proteinG: 3.57 }, 'food', T);
  expect(p).toEqual({
    energy: 7,
    sugars: 0,
    satFat: 5,
    salt: 11,
    sweeteners: 0,
    fiber: 1,
    protein: 1,
    fvl: 0,
    // 23 points against: protein no longer counts for a food at 11 or more.
    proteinCounts: false,
    negative: 23,
    positive: 1,
    total: 22,
  });
});

it('counts protein for a food under 11 points against', () => {
  const p = nutriScorePoints({ ...NONE, kcal: 380, sugarsG: 1, satFatG: 1.2, sodiumMg: 10, fiberG: 10, proteinG: 13 }, 'food', T);
  // 380 kcal is 1590 kJ (4 points) and 1.2 g saturated fat 1 point: 5 against.
  expect(p).toMatchObject({ negative: 5, proteinCounts: true, protein: 5, fiber: 5, total: -5 });
});

it('caps protein points at 2 when red meat leads', () => {
  const beef = { ...NONE, kcal: 250, satFatG: 6, fatG: 15, sodiumMg: 70, proteinG: 26 };
  expect(nutriScorePoints(beef, 'food', T).protein).toBe(7);
  expect(nutriScorePoints({ ...beef, redMeat: true }, 'food', T).protein).toBe(2);
});

it('counts protein for cheese however many points are against it', () => {
  const cheddar = { ...NONE, kcal: 403, sugarsG: 0.5, satFatG: 19, fatG: 33, sodiumMg: 650, proteinG: 25 };
  expect(nutriScorePoints(cheddar, 'food', T).proteinCounts).toBe(false);
  expect(nutriScorePoints(cheddar, 'cheese', T)).toMatchObject({ proteinCounts: true, protein: 7 });
});

it('scores fats, oils, nuts and seeds by energy from saturated fat and the saturated share', () => {
  const peanutButter = { ...NONE, kcal: 588, sugarsG: 9, satFatG: 10, fatG: 50, sodiumMg: 430, fiberG: 6, proteinG: 25 };
  const p = nutriScorePoints(peanutButter, 'fat', T);
  // 10 g x 37 kJ = 370 kJ: above 120, 240 and 360. 20% of the fat: at or above 10 and 16.
  expect(p).toMatchObject({ energy: 3, satFat: 2, proteinCounts: false });
  // 14 g x 37 kJ = 518 kJ: above 120 to 480. 14% of the fat: at or above 10 only.
  const oil = nutriScorePoints({ ...NONE, kcal: 884, satFatG: 14, fatG: 100 }, 'fat', T);
  expect(oil).toMatchObject({ energy: 4, satFat: 1, total: 5 });
});

it('uses the drink tables, with points for sweeteners, for a drink only', () => {
  const cola = { ...NONE, kcal: 42, sugarsG: 10.6, sodiumMg: 4 };
  expect(nutriScorePoints(cola, 'beverage', T)).toMatchObject({ energy: 3, sugars: 9, total: 12 });
  expect(nutriScorePoints({ ...NONE, sweeteners: true }, 'beverage', T)).toMatchObject({ sweeteners: 4, total: 4 });
  expect(nutriScorePoints({ ...NONE, sweeteners: true }, 'food', T).sweeteners).toBe(0);
  // A drink's protein always counts.
  expect(nutriScorePoints({ ...cola, proteinG: 3.3 }, 'beverage', T)).toMatchObject({ proteinCounts: true, protein: 7 });
});

it('counts fruit, vegetables and legumes by share, more for a drink', () => {
  expect(nutriScorePoints({ ...NONE, fvlPct: 100 }, 'food', T).fvl).toBe(5);
  expect(nutriScorePoints({ ...NONE, fvlPct: 50 }, 'food', T).fvl).toBe(1);
  expect(nutriScorePoints({ ...NONE, fvlPct: 100 }, 'beverage', T).fvl).toBe(6);
});

it('treats water and other drinks as drinks', () => {
  expect(isDrink('water')).toBe(true);
  expect(isDrink('beverage')).toBe(true);
  expect(isDrink('cheese')).toBe(false);
});

it('reads calories as the food or drink energy points, never the fats version', () => {
  expect(energyPoints(607, 'food', T)).toBe(7);
  expect(energyPoints(607, 'fat', T)).toBe(7);
  expect(energyPoints(42, 'beverage', T)).toBe(3);
});

describe('the 0 to 100 scale', () => {
  it('meets the anchors: the formula’s A to B, C, D and E boundaries', () => {
    const food = (total: number) => scoreFromPoints(total, 'food', TO);
    expect([food(-5), food(2), food(3), food(10), food(11), food(18), food(19), food(40)]).toEqual([100, 80, 79, 50, 49, 25, 24, 0]);
  });

  it('runs a straight line between anchors and holds the end values beyond them', () => {
    expect(scoreFromPoints(22, 'food', TO)).toBe(21);
    expect(scoreFromPoints(-15, 'food', TO)).toBe(100);
    expect(scoreFromPoints(55, 'food', TO)).toBe(0);
  });

  it('uses the drink and fat scales', () => {
    expect(scoreFromPoints(12, 'beverage', TO)).toBe(21);
    expect(scoreFromPoints(4, 'beverage', TO)).toBe(69);
    expect(scoreFromPoints(-12, 'fat', TO)).toBe(100);
    expect(scoreFromPoints(-5, 'fat', TO)).toBe(90);
  });

  it('gives plain water 100 whatever its points', () => {
    expect(scoreFromPoints(5, 'water', TO)).toBe(100);
  });
});
