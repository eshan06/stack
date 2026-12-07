import { RULES } from '../__fixtures__/rules';
import { findNonProteinNitrogen, findProteinSources, qualityFactor } from '../proteinSources';

const ids = (ingredients: string) => findProteinSources(ingredients).map((m) => m.id);

describe('findProteinSources', () => {
  it('lists sources in label order, each once', () => {
    expect(
      ids('Protein blend (whey protein isolate, micellar casein, milk protein isolate), cocoa, whey protein isolate'),
    ).toEqual(['whey', 'casein', 'milk']);
  });

  it('skips ingredients that come before the protein', () => {
    expect(ids('Maltodextrin, protein blend (milk protein isolate, calcium sodium caseinate)')).toEqual([
      'milk',
      'casein',
    ]);
  });

  it('reads allergen notes and Open Food Facts allergen marks out of the names', () => {
    expect(ids('Ion exchange whey [milk] protein isolate')).toEqual(['whey']);
    expect(ids('_Whey_ protein isolate (_milk_), _soy_ lecithin')).toEqual(['whey']);
  });

  it('keeps the words as printed for display', () => {
    expect(findProteinSources('Organic yellow pea protein isolate.')[0].text).toBe(
      'organic yellow pea protein isolate',
    );
  });

  it('reads a blend by its parts, not its name', () => {
    expect(
      ids(
        'Milk protein blend (whey protein isolate, whey protein concentrate, milk protein concentrate), soy protein isolate',
      ),
    ).toEqual(['whey', 'milk', 'soy']);
    expect(ids('Dairy protein blend (acid casein, whey protein isolate), wheat flour')).toEqual(['casein', 'whey']);
    expect(ids('Dairy protein blend, sugar')).toEqual(['milk']);
  });

  it('counts gelatin only when it is listed first, and collagen wherever it is', () => {
    // GNC Marvel whey powder (USDA FDC): gelatin sets the texture further down the label.
    expect(ids('Whey protein blend (whey protein concentrate, whey protein isolate), cocoa, gelatin, salt')).toEqual([
      'whey',
    ]);
    expect(ids('Whey protein isolate, bovine gelatin, milk protein isolate')).toEqual(['whey', 'milk']);
    expect(ids('Gelatin, whey protein isolate')).toEqual(['collagen', 'whey']);
    expect(ids('Whey protein isolate, hydrolyzed collagen, gelatin')).toEqual(['whey', 'collagen']);
    expect(ids('Sugar, gelatin, whey protein isolate')).toEqual(['collagen', 'whey']);
    expect(ids('Whey protein isolate, sugar, gelatin')).toEqual(['whey']);
  });

  it('finds beef protein isolate, and egg albumin spelled either way', () => {
    // REDCON1 Whole Food protein bar (USDA FDC 2271597), as printed, comma missing and all.
    expect(
      ids(
        'Protein blend (beef protein isolate, salmon protein, chicken protein egg albumin, brown rice protein, pea protein)',
      ),
    ).toEqual(['beef', 'egg', 'rice', 'pea']);
    expect(ids('Egg albumen')).toEqual(['egg']);
  });

  it('reads ultra-filtered milk as a milk protein, spelled with or without the hyphen', () => {
    // Slate and Fairlife shakes: filtered milk is where the protein comes from.
    expect(ids('Ultrafiltered skim milk blend (ultrafiltered milk, water), allulose, natural flavor')).toEqual(['milk']);
    expect(ids('Ultra-filtered reduced fat milk, cocoa')).toEqual(['milk']);
    expect(ids('Ultrafiltered whey protein concentrate')).toEqual(['whey']);
  });

  it('does not take milk chocolate or plain whey for a protein source', () => {
    expect(ids('Milk chocolate (sugar, cocoa butter, milk, whey), soy protein isolate')).toEqual(['soy']);
  });

  it.each([
    ['Hydrolyzed collagen peptides', 'collagen'],
    ['Bovine gelatin', 'collagen'],
    ['Egg white powder', 'egg'],
    ['Isolated soy protein', 'soy'],
    ['Potato protein isolate', 'potato'],
    ['Organic brown rice protein', 'rice'],
    ['Organic hemp protein powder', 'hemp'],
    ['Hemp seed protein', 'hemp'],
    ['Vital wheat gluten', 'wheat'],
    ['Almond protein powder', 'nut'],
    ['Peanut flour', 'nut'],
    ['Organic pumpkin seed protein', 'seed'],
    ['Cold-pressed watermelon seed powder', 'seed'],
    ['Sacha inchi protein powder', 'seed'],
    ['Chickpea protein concentrate', 'legume'],
    ['Nonfat dry milk', 'milk'],
    ['Sodium caseinate', 'casein'],
    ['Hydrolyzed beef protein isolate', 'beef'],
  ])('%s is %s', (ingredients, id) => {
    expect(ids(ingredients)).toEqual([id]);
  });

  it('finds nothing in an empty or missing list', () => {
    expect(findProteinSources(null)).toEqual([]);
    expect(findProteinSources('')).toEqual([]);
    expect(findProteinSources('Dates, almonds, cashews')).toEqual([]);
  });
});

describe('qualityFactor', () => {
  const q = (ingredients: string) => qualityFactor(findProteinSources(ingredients), RULES.gains.quality);

  it('uses a single source as is', () => {
    expect(q('Whey protein isolate')).toBe(1);
    expect(q('Soy protein isolate')).toBe(0.9);
    expect(q('Pea protein')).toBe(0.8);
    expect(q('Rice protein')).toBe(0.5);
    expect(q('Collagen peptides')).toBe(0);
  });

  it('weights the first two sources 2:1', () => {
    expect(q('Whey protein isolate, collagen peptides')).toBeCloseTo(2 / 3, 10);
    expect(q('Soy protein isolate, whey protein concentrate')).toBeCloseTo((2 * 0.9 + 1) / 3, 10);
    expect(q('Rice protein, hemp protein')).toBeCloseTo(0.5, 10);
  });

  it('gives a legume or potato plus grain or seed blend at least 0.8', () => {
    expect(q('Pea protein, brown rice protein')).toBe(0.8);
    expect(q('Potato protein isolate, oat protein')).toBeCloseTo(Math.max((2 * 0.9 + 0.5) / 3, 0.8), 10);
    expect(q('Rice protein, potato protein')).toBe(0.8);
    expect(q('Rice protein, pea protein')).toBe(0.8);
    expect(q('Pea protein, pumpkin seed protein, hemp seed protein')).toBe(0.8);
  });

  it('uses 0.8 when no source is listed', () => {
    expect(qualityFactor([], RULES.gains.quality)).toBe(0.8);
  });
});

describe('findNonProteinNitrogen', () => {
  it('finds free amino acids and creatine, once each, in label order', () => {
    expect(findNonProteinNitrogen('Whey protein, L-Glutamine, taurine, L-glutamine, creatine monohydrate')).toEqual([
      'l-glutamine',
      'taurine',
      'creatine monohydrate',
    ]);
  });

  it('ignores leucine, BCAAs and the word protein', () => {
    expect(findNonProteinNitrogen('Whey protein, L-leucine, BCAAs (leucine, isoleucine, valine)')).toEqual([]);
  });
});
