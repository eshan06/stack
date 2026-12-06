import { bandFor, computeGains, isUnscorable, linearPoints, type GainsInput, type GainsResult } from '../gains';

function gains(input: Partial<GainsInput>): GainsResult {
  const result = computeGains({ proteinG: 20, kcal: 200, ingredients: null, category: 'other', ...input });
  if (isUnscorable(result)) throw new Error(`unscorable: ${result.unscorable}`);
  return result;
}

describe('linearPoints', () => {
  it('is 0 at or below the floor and full at or above the top', () => {
    expect(linearPoints(5, 5, 18, 50)).toBe(0);
    expect(linearPoints(2, 5, 18, 50)).toBe(0);
    expect(linearPoints(18, 5, 18, 50)).toBe(50);
    expect(linearPoints(40, 5, 18, 50)).toBe(50);
    expect(linearPoints(11.5, 5, 18, 50)).toBeCloseTo(25);
  });
});

describe('raw Gains score: the method sanity checks', () => {
  // The research report's worked examples, on the one scale (category "other").
  it('whey isolate, 25 g in 120 kcal, scores 100', () => {
    const g = gains({ proteinG: 25, kcal: 120, ingredients: 'Whey protein isolate, sunflower lecithin' });
    expect(g.raw).toBeCloseTo(100, 5);
    expect(g.score).toBe(100);
  });

  it('pea isolate, 20 g in 110 kcal, scores about 54', () => {
    const g = gains({ proteinG: 20, kcal: 110, ingredients: 'Pea protein isolate' });
    expect(g.quality).toBe(0.8);
    expect(g.raw).toBeCloseTo(54.3, 1);
  });

  it('a milk-protein bar, 20 g in 200 kcal, scores about 49 before bar scaling', () => {
    const g = gains({ proteinG: 20, kcal: 200, ingredients: 'Milk protein isolate, almonds, sugar' });
    expect(g.raw).toBeCloseTo(49.1, 1);
  });

  it('a typical bar, 15 g in 220 kcal, scores about 21 before bar scaling', () => {
    const g = gains({ proteinG: 15, kcal: 220, ingredients: 'Milk protein isolate, peanuts, sugar' });
    expect(g.raw).toBeCloseTo(21.1, 1);
  });

  it('collagen, 18 g in 70 kcal, scores 0', () => {
    const g = gains({ proteinG: 18, kcal: 70, ingredients: 'Hydrolyzed collagen peptides' });
    expect(g.quality).toBe(0);
    expect(g.score).toBe(0);
  });
});

describe('the three parts', () => {
  it('uses corrected protein for density and per serving, plain protein for leucine', () => {
    // Rice protein: Q 0.5, leucine 7.3 percent.
    const g = gains({ proteinG: 24, kcal: 120, ingredients: 'Brown rice protein isolate, cocoa' });
    expect(g.correctedProteinG).toBe(12);
    expect(g.correctedDensity).toBe(10);
    expect(g.points.density).toBeCloseTo((50 * 5) / 13, 6);
    expect(g.points.perServing).toBeCloseTo((30 * 2) / 15, 6);
    expect(g.leucineG).toBeCloseTo(1.752, 6);
    expect(g.points.leucine).toBeCloseTo((20 * 0.752) / 1.5, 6);
    expect(g.proteinPer100Kcal).toBe(20);
  });

  it('gives a product with no listed protein source the 0.8 factor and 7 percent leucine', () => {
    const g = gains({ proteinG: 20, kcal: 100, ingredients: null });
    expect(g.sources).toEqual([]);
    expect(g.quality).toBe(0.8);
    expect(g.leucineG).toBeCloseTo(1.4, 6);
  });
});

describe('category scaling', () => {
  const bar = { proteinG: 20, kcal: 200, ingredients: 'Milk protein isolate' };

  it('scales bars against bars', () => {
    const g = gains({ ...bar, category: 'bar' });
    // raw 49.1 -> 49.1 / 60 = 81.8
    expect(g.score).toBe(82);
    expect(g.band).toBe('good');
  });

  it('scales powders against powders', () => {
    const g = gains({ proteinG: 20, kcal: 110, ingredients: 'Pea protein isolate', category: 'powder' });
    // raw 54.3 -> 54.3 / 100 = 54.3
    expect(g.score).toBe(54);
  });

  it('never leaves 0 to 100', () => {
    expect(gains({ proteinG: 3, kcal: 250, category: 'bar' }).score).toBe(0);
    expect(gains({ proteinG: 30, kcal: 120, ingredients: 'Whey protein isolate', category: 'bar' }).score).toBe(100);
  });
});

describe('the 70 cap for free amino acids and creatine', () => {
  const strongPowder = { proteinG: 25, kcal: 120, category: 'powder' as const };

  it.each([
    'Whey protein isolate, L-glutamine',
    'Whey protein isolate, glycine, cocoa',
    'Whey protein isolate, taurine',
    'Whey protein isolate, creatine monohydrate',
    'Whey protein isolate, beta-alanine',
    'Whey protein isolate, L-arginine, L-citrulline',
  ])('caps "%s" at 70', (ingredients) => {
    const g = gains({ ...strongPowder, ingredients });
    expect(g.score).toBe(70);
    expect(g.capped).toBe(true);
    expect(g.capReasons.length).toBeGreaterThan(0);
  });

  it('does not cap added leucine or BCAAs', () => {
    const g = gains({ ...strongPowder, ingredients: 'Whey protein isolate, L-leucine, BCAAs' });
    expect(g.score).toBe(100);
    expect(g.capReasons).toEqual([]);
  });

  it('reports the reason but changes nothing when the score is already under 70', () => {
    const g = gains({ proteinG: 10, kcal: 200, ingredients: 'Soy protein isolate, glycine', category: 'bar' });
    expect(g.score).toBeLessThan(70);
    expect(g.capped).toBe(false);
    expect(g.capReasons).toEqual(['glycine']);
  });
});

describe('unscorable labels', () => {
  it('needs protein and calories', () => {
    expect(computeGains({ proteinG: 0, kcal: 200, ingredients: null, category: 'bar' })).toEqual({ unscorable: 'missing-numbers' });
    expect(computeGains({ proteinG: 20, kcal: 0, ingredients: null, category: 'bar' })).toEqual({ unscorable: 'missing-numbers' });
    expect(computeGains({ proteinG: NaN, kcal: 100, ingredients: null, category: 'bar' })).toEqual({ unscorable: 'missing-numbers' });
  });

  it('refuses calories too low to hold the protein', () => {
    // 20 g protein alone is 80 kcal: a label saying 8 kcal is a data error.
    expect(computeGains({ proteinG: 20, kcal: 8, ingredients: null, category: 'powder' })).toEqual({
      unscorable: 'numbers-do-not-add-up',
    });
  });
});

describe('bandFor', () => {
  it.each([
    [100, 'good'],
    [80, 'good'],
    [79, 'caution'],
    [50, 'caution'],
    [49, 'bad'],
    [0, 'bad'],
  ] as const)('%i is %s', (score, band) => {
    expect(bandFor(score)).toBe(band);
  });
});
