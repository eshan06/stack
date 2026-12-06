import label289172 from '../__fixtures__/upstream/dsld-label-289172.json';
import label41065 from '../__fixtures__/upstream/dsld-label-41065.json';
import { dsldLabelUrl, dsldMatches, dsldSearchUrl, parseDsldLabel, pickDsldLabel, type DsldLabel } from '../dsld';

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

it('picks the label it can score over a newer one it cannot', () => {
  expect(pickDsldLabel(CODE, [newer, older])?.label.id).toBe(41065);
  expect(pickDsldLabel(CODE, [newer])?.outcome.kind).toBe('incomplete');
  expect(pickDsldLabel('0012345678905', [newer, older])).toBeNull();
});

it('searches by the 12 UPC digits', () => {
  expect(dsldSearchUrl(CODE)).toBe('https://api.ods.od.nih.gov/dsld/v9/search-filter?q=748927028669&size=5&status=2');
  expect(dsldLabelUrl(41065)).toBe('https://api.ods.od.nih.gov/dsld/v9/label/41065');
});
