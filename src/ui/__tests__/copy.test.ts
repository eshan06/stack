import { RULES } from '../../core/__fixtures__/rules';
import { computeClean, type CleanResult } from '../../core/clean';
import { computeGains, type GainsResult } from '../../core/gains';
import {
  breakdownLine,
  findingLine,
  foundList,
  gainsLine,
  gapsLine,
  keepHyphens,
  lookupErrorBody,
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
});

describe('lookupErrorBody', () => {
  it('blames Open Food Facts only for its shared limit, and the visitor for their own', () => {
    expect(lookupErrorBody(false)).toBe("Open Food Facts allows 15 lookups a minute for everyone on stack, and they're used up.");
    expect(lookupErrorBody(true)).toBe("That's a lot of lookups in one minute. Give it a minute, then try again.");
  });
});
