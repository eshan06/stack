import { RULES } from '../../core/__fixtures__/rules';
import { computeClean, type CleanResult } from '../../core/clean';
import { computeGains, type GainsResult } from '../../core/gains';
import cheetosSearch from '../../core/__fixtures__/upstream/usda-search-028400589895.json';
import { parseFdcFood, pickFdcFood, type FdcSearchResponse } from '../../core/usda';
import {
  andList,
  breakdownLine,
  everydayNote,
  everydayNutrients,
  findingLine,
  foundList,
  gainsLine,
  gapsLine,
  keepHyphens,
  keepTogether,
  lookupErrorBody,
  missingList,
  per100,
  productName,
  productTitle,
  servingText,
  signed,
  sourcesTitle,
} from '../copy';

describe('keepHyphens', () => {
  it('joins each hyphenated word, and leaves dashes between words and other text alone', () => {
    expect(keepHyphens('Bars, powder, pre-workout.')).toBe('Bars, powder, pre-\u2060workout.');
    expect(keepHyphens('stack creates long-term results.')).toBe('stack creates long-\u2060term results.');
    expect(keepHyphens('3 - 5 a week')).toBe('3 - 5 a week');
    expect(keepHyphens('No hyphen here.')).toBe('No hyphen here.');
  });
});

describe('servingText', () => {
  it('lower-cases shouting serving sizes and leaves normal ones alone', () => {
    expect(servingText('1 BAR (60 g)')).toBe('1 bar (60 g)');
    expect(servingText('2 SCOOPS (62 G)')).toBe('2 scoops (62 g)');
    expect(servingText('1 portion (30.4 g)')).toBe('1 portion (30.4 g)');
  });
});

describe('productName', () => {
  it('puts all-caps names in sentence case and leaves mixed case alone', () => {
    expect(productName('CHOCOLATE CHIP ENERGY BAR')).toBe('Chocolate chip energy bar');
    expect(productName('100% Whey Gold Standard')).toBe('100% Whey Gold Standard');
  });
});

const barebells = {
  code: '0850000429093',
  name: 'Caramel-Cashew Protein Bar',
  brand: 'Barebells',
  category: 'bar' as const,
  servingLabel: '1 bar (55 g)',
  proteinG: 20,
  kcal: 200,
  addedSugarG: 0,
  satFatG: 4,
  sodiumMg: 50,
  sugarAlcoholG: null,
  ingredients: 'Calcium caseinate, whey protein isolate, sunflower oil, peanut oil, sucralose, acesulfame-K',
  source: 'usda' as const,
};
const clean = computeClean(barebells, RULES.clean, { picked: ['C10'], switchedOff: [] }) as CleanResult;
const gains = computeGains(barebells, RULES.gains) as GainsResult;
const finding = (id: string) => clean.findings.find((f) => f.rule.id === id)!;

describe('result wording, as the approved Result board reads', () => {
  it('names the product once, brand first', () => {
    expect(productTitle(barebells)).toBe('Barebells Caramel-Cashew Protein Bar');
    expect(productTitle({ brand: 'Quest', name: 'Quest Bar' })).toBe('Quest Bar');
    expect(productTitle({ brand: null, name: null })).toBe('This product');
  });

  it('writes the flag lines', () => {
    expect(findingLine(finding('C2'), 'bar')).toBe('4 g per bar. High.');
    expect(findingLine(finding('C7'), 'bar')).toBe('Sucralose, acesulfame K');
    expect(findingLine(finding('C10'), 'bar')).toBe('Sunflower and peanut oil');
    expect(foundList(['canola oil', 'soybean oil', 'corn oil'])).toBe('Canola, soybean and corn oil');
  });

  it('writes the breakdown lines', () => {
    expect(breakdownLine(finding('C1'), 'bar')).toBe('0 g per bar');
    expect(breakdownLine(finding('C2'), 'bar')).toBe('4 g per bar, high at 4 g');
    expect(breakdownLine(finding('C3'), 'powder')).toBe('50 mg per serving');
    expect(breakdownLine({ ...finding('C2'), amount: 3.5, level: 'medium' }, 'bar')).toBe('3.5 g per bar, high at 4 g');
    expect(breakdownLine(finding('C4'), 'bar')).toBe('None');
  });

  it('writes the Gains card line and the protein sources', () => {
    expect(gainsLine(gains, 20)).toBe('20 g protein. Fine.');
    expect(sourcesTitle(gains.sources)).toBe('Casein and whey');
  });

  it('signs points with a true minus', () => {
    expect([signed(-15), signed(5), signed(0)]).toEqual(['−15', '+5', '0']);
  });

  it('says which data is missing', () => {
    expect(gapsLine({ ...clean, gaps: [] })).toBeNull();
    expect(gapsLine({ ...clean, gaps: ['addedSugarG'] })).toBe('Not on record, so not counted: added sugars.');
    expect(gapsLine({ ...clean, gaps: ['ingredients', 'satFatG', 'sodiumMg'] })).toBe(
      'Not on record, so not counted: the ingredient list, saturated fat and sodium.',
    );
  });

  it('says when total sugars stood in for a missing added-sugar line', () => {
    const sugar = { ...finding('C1'), amount: 4, level: 'medium' as const, totalSugars: true as const };
    expect(findingLine(sugar, 'powder')).toBe('4 g total sugars per serving. Medium.');
    expect(breakdownLine(sugar, 'powder')).toBe('4 g total sugars per serving, high at 10 g');
    const withTotal = { ...clean, gaps: [], findings: [sugar] };
    expect(gapsLine(withTotal)).toBe('No added-sugar line on record, so total sugars count instead.');
    expect(gapsLine({ ...withTotal, gaps: ['ingredients'] })).toBe(
      'No added-sugar line on record, so total sugars count instead. Not on record, so not counted: the ingredient list.',
    );
  });
});

describe('everyday food wording, as the approved Hot Cheetos mock reads', () => {
  const food = pickFdcFood('0028400589895', cheetosSearch as FdcSearchResponse)!;
  const parsed = parseFdcFood('0028400589895', food);
  if (parsed.kind !== 'product') throw new Error('incomplete');
  const cheetos = computeClean(parsed.product, RULES.clean) as CleanResult;
  const cheetosGains = computeGains(parsed.product, RULES.gains) as GainsResult;

  it('names calories, sugar, saturated fat and salt per 100 g, with a word each', () => {
    expect(everydayNutrients(cheetos.everyday!).map((l) => [l.title, l.detail, l.level])).toEqual([
      ['High calories', '607 kcal per 100 g', 'high'],
      ['No sugar', '0 g per 100 g', 'low'],
      ['High saturated fat', '5.4 g per 100 g', 'high'],
      ['High salt', '893 mg sodium per 100 g', 'high'],
    ]);
  });

  it('says low rather than no when there is some, and per 100 mL for a drink', () => {
    const e = { ...cheetos.everyday!, kind: 'beverage' as const, per100: { ...cheetos.everyday!.per100, sugarsG: 2.4 }, levels: { ...cheetos.everyday!.levels, sugarsG: 'low' as const } };
    expect(everydayNutrients(e)[1]).toMatchObject({ title: 'Low sugar', detail: '2.4 g per 100 mL' });
    expect(per100('water')).toBe('per 100 mL');
  });

  it('writes the note and the Gains line for a food that is not a protein food', () => {
    expect(everydayNote('food')).toBe('Scored per 100 g, like every snack and drink. Protein foods are scored per serving.');
    expect(everydayNote('beverage')).toBe('Scored per 100 mL, like every snack and drink. Protein foods are scored per serving.');
    expect(gainsLine(cheetosGains, 1, false)).toBe('1 g protein. Not a protein food.');
  });

  it('names what a record lacks', () => {
    expect(missingList(['sodiumMg'])).toBe('sodium');
    expect(missingList(['kcal', 'satFatG', 'sodiumMg'])).toBe('calories, saturated fat and sodium');
    expect(andList([])).toBe('');
  });
});

describe('lookupErrorBody', () => {
  it('blames Open Food Facts only for its shared limit, and the visitor for their own', () => {
    expect(lookupErrorBody(false)).toBe("Open Food Facts allows 15 lookups a minute for everyone on stack, and they're used up.");
    expect(lookupErrorBody(true)).toBe("That's a lot of lookups in one minute. Give it a minute, then try again.");
  });
});

describe('keepTogether', () => {
  it('keeps each amount on one line with its unit', () => {
    expect(keepTogether('607 kcal per 100 g')).toBe('607\u00A0kcal per 100\u00A0g');
    expect(keepTogether('its sugars per 100 mL, so I won\'t guess')).toBe('its sugars per 100\u00A0mL, so I won\'t guess');
    expect(keepTogether('893 mg sodium, 2.5 g leucine, 400 IU')).toBe('893\u00A0mg sodium, 2.5\u00A0g leucine, 400\u00A0IU');
  });

  it('keeps a dye with its number, and acesulfame K whole', () => {
    expect(keepTogether('In 1 of 3 products · Red 40, Yellow 5')).toBe('In 1 of 3 products · Red\u00A040, Yellow\u00A05');
    expect(keepTogether('sucralose, acesulfame K')).toBe('sucralose, acesulfame\u00A0K');
    expect(keepTogether('Red No. 3')).toBe('Red No. 3');
  });

  it('leaves counts and words alone', () => {
    expect(keepTogether('30 scans in these 4 weeks')).toBe('30 scans in these 4 weeks');
    expect(keepTogether('5 grams, 3 gummies')).toBe('5 grams, 3 gummies');
  });
});
