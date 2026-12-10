import { readFileSync } from 'node:fs';
import { join } from 'node:path';

import label289172 from '../__fixtures__/upstream/dsld-label-289172.json';
import label41065 from '../__fixtures__/upstream/dsld-label-41065.json';
import { RULES } from '../__fixtures__/rules';
import { computeGains, isUnscorable } from '../gains';
import { dsldLabelUrl, dsldMatches, dsldQuantity, dsldSearchUrl, dsldServing, parseDsldLabel, pickDsldLabel, type DsldLabel } from '../dsld';

// Two recorded DSLD labels for the same powder: a 2023 entry without a protein row and the
// 2015 entry with one.
const newer = label289172 as DsldLabel;
const older = label41065 as DsldLabel;
const CODE = '0748927028669';

it('matches the printed UPC "7 48927 02866 9" to the canonical barcode', () => {
  expect(dsldMatches(CODE, newer)).toBe(true);
  expect(dsldMatches('0748927028670', newer)).toBe(false);
  expect(dsldMatches(CODE, { ...newer, upcSku: null })).toBe(false);
});

it('says incomplete when the label has no protein row', () => {
  expect(parseDsldLabel(CODE, newer)).toEqual({ kind: 'incomplete', name: 'Gold Standard 100% Whey Double Rich Chocolate', brand: 'Optimum Nutrition' });
});

it('reads a complete label per serving, with saturated fat from the nested row', () => {
  const out = parseDsldLabel(CODE, older);
  expect(out.kind).toBe('product');
  if (out.kind !== 'product') return;
  expect(out.product).toMatchObject({
    code: CODE,
    brand: 'ON Optimum Nutrition',
    category: 'powder',
    servingLabel: '1 rounded scoop (30.4 g)',
    proteinG: 24,
    kcal: 120,
    satFatG: 0.5,
    sodiumMg: 130,
    addedSugarG: null,
    sugarAlcoholG: null,
    source: 'dsld',
  });
  expect(out.product.ingredients).toBe(
    'Protein Blend (Whey Protein concentrate, Whey Protein isolates, Whey Protein peptides), Cocoa, Lecithin, Natural and Artificial flavor, Acesulfame Potassium, Aminogen, Lactase',
  );
});

it('works out per-100 g values from the serving weight, for the everyday score', () => {
  const out = parseDsldLabel(CODE, older);
  if (out.kind !== 'product') throw new Error('incomplete');
  expect(out.product.servingG).toBe(30.4);
  expect(out.product.kind).toBe('food');
  const per100 = out.product.per100g!;
  // 120 kcal and 24 g protein in 30.4 g, unrounded.
  expect(per100.kcal).toBeCloseTo(394.74, 2);
  expect(per100.proteinG).toBeCloseTo(78.95, 2);
  expect(per100.sodiumMg).toBeCloseTo(427.63, 2);
  expect(per100.fiberG).toBeNull();
});

it('reads a liquid label as a drink', () => {
  const liquid = { ...older, physicalState: { langualCodeDescription: 'Liquid' } };
  const out = parseDsldLabel(CODE, liquid);
  expect(out.kind === 'product' && out.product.kind).toBe('beverage');
});

it('reads the protein source a newer panel lists as its own row, ahead of other ingredients', () => {
  // Momentous Essential Protein: "Whey Protein Isolate" is a facts-panel row, not an other ingredient.
  const label = JSON.parse(readFileSync(join(__dirname, '../__fixtures__/supplements/dsld-323024.json'), 'utf8')) as DsldLabel;
  const out = parseDsldLabel('0850243008932', label);
  expect(out.kind).toBe('product');
  if (out.kind !== 'product') return;
  expect(out.product.ingredients).toBe(
    'Whey Protein Isolate, Natural Flavors, Guar Gum, Salt, Sunflower Lecithin, Silica, glucosylated Steviol Glycosides, Rebaudioside A',
  );
  const gains = computeGains(out.product, RULES.gains);
  expect(isUnscorable(gains) ? [] : gains.sources.map((s) => s.id)).toEqual(['whey']);
});

it('does not repeat a protein source the other ingredients already name', () => {
  const out = parseDsldLabel(CODE, older);
  expect(out.kind === 'product' && out.product.ingredients?.startsWith('Protein Blend (Whey')).toBe(true);
});

it('picks the label it can score over a newer one it cannot', () => {
  expect(pickDsldLabel(CODE, [newer, older])?.label.id).toBe(41065);
  expect(pickDsldLabel(CODE, [newer])?.outcome.kind).toBe('incomplete');
  expect(pickDsldLabel('0012345678905', [newer, older])).toBeNull();
});

it('searches by the 12 UPC digits', () => {
  expect(dsldSearchUrl(CODE)).toBe('https://api.ods.od.nih.gov/dsld/v9/search-filter?q=748927028669&size=5&status=2');
  expect(dsldLabelUrl(41065)).toBe('https://api.ods.od.nih.gov/dsld/v9/label/41065');
});

describe('dsldServing', () => {
  const fixture = (id: number) =>
    JSON.parse(readFileSync(join(__dirname, '..', '__fixtures__', 'supplements', `dsld-${id}.json`), 'utf8')) as DsldLabel;

  it('takes the first column when the panel prints two (1 scoop and 2 scoops)', () => {
    // Gorilla Mode: directions allow 1/2 to 2 scoops; the panel prints 15.425 g and 30.85 g.
    const label = fixture(232851);
    expect(dsldServing(label)).toEqual({ label: '1/2-2 scoops, 1 scoop ss (15.425 g)', grams: 15.425, column: 15.425 });
    const caffeine = label.ingredientRows?.find((r) => r.name === 'Caffeine Anhydrous');
    expect(dsldQuantity(caffeine, 15.425)?.quantity).toBe(175);
  });

  it('takes the printed serving, not the half scoop the directions start with', () => {
    // GHOST Legend: "1 Scoop (21.5 g)", with 10.75 g as the smallest serving allowed.
    expect(dsldServing(fixture(334784))).toEqual({ label: '1 scoop (21.5 g)', grams: 21.5, column: 21.5 });
    // Alani Nu: "1/2-1 scoop", amounts printed for 10.1 g.
    expect(dsldServing(fixture(277643))).toEqual({ label: '1/2-1 scoop (10.1 g)', grams: 10.1, column: 10.1 });
  });

  it('falls back to the smallest serving allowed when rows give no column', () => {
    const label: DsldLabel = { id: 1, servingSizes: [{ order: 1, minQuantity: 30.4, unit: 'Gram(s)', notes: '1 Rounded Scoop' }], ingredientRows: [] };
    expect(dsldServing(label)).toEqual({ label: '1 rounded scoop (30.4 g)', grams: 30.4, column: null });
  });
});
