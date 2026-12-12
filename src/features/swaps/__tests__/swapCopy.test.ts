import { readFileSync } from 'node:fs';
import { join } from 'node:path';

import catalogJson from '../../../../catalog/catalog.json';
import { RULES } from '../../../core/__fixtures__/rules';
import type { Candidate, NoPricePick } from '../../../core/candidates';
import { parseCatalog, type Catalog, type FoodEntry, type FoodLabel } from '../../../core/catalog';
import type { DsldLabel } from '../../../core/dsld';
import type { Product } from '../../../core/product';
import { parseDsldSupplement } from '../../../core/supplement';
import type { CleanResult } from '../../../core/clean';
import { dropRows, findFoodSwaps, findPreworkoutSwaps, NUTRITION_ROW, nutritionPoints, type DropRow, type Swaps } from '../../../core/swaps';
import { MINUS } from '../../../ui/copy';
import {
  beatRows,
  buyButton,
  checkedLine,
  doCount,
  dropDetail,
  dropPoints,
  dropSummary,
  kindWords,
  labelSourceTitle,
  longDate,
  money,
  monthYear,
  noPriceSourceLine,
  pickName,
  pickPriceLine,
  scoresLine,
  secondScoreLine,
  servingsText,
  shortDate,
  shownNoPrice,
  shownPriced,
  sortChoices,
  sortPicks,
  swapsTitle,
  swapVerdict,
  yourPriceLine,
  type ShownPick,
} from '../swapCopy';

const TODAY = new Date(2026, 11, 7);

function shipped(): Catalog {
  const parsed = parseCatalog(catalogJson);
  if (!parsed.ok) throw new Error('catalog/catalog.json is invalid');
  return parsed.catalog;
}
const CATALOG = shipped();

const LABEL: FoodLabel = {
  proteinG: 20,
  kcal: 200,
  addedSugarG: 1,
  satFatG: 1,
  sodiumMg: 100,
  sugarAlcoholG: 0,
  ingredients: 'Whey protein isolate, almonds, cocoa',
};

function bar(code: string, over: Partial<FoodLabel> = {}, price: Partial<FoodEntry['price']> = {}): FoodEntry {
  return {
    code,
    brand: 'Brand',
    name: `Bar ${code}`,
    category: 'bar',
    proteinForm: 'dairy',
    serving: '1 bar (60 g)',
    source: { kind: 'usda', fdcId: Number(code) },
    label: { ...LABEL, ...over },
    price: { amount: 20, currency: 'USD', servings: 10, unit: 'bar', pack: 'Box of 10', checked: '2026-12-07', inStock: true, ...price },
    store: { name: 'Store', url: `https://store.example/${code}` },
    affiliate: { enabled: false, program: null },
  };
}

/** A whey bar with a lot to drop: added sugar, saturated fat, sodium, a sweetener and a dye. */
const YOURS: Product = {
  code: '000000000017',
  name: 'Your Bar',
  brand: 'Test',
  category: 'bar',
  servingLabel: '1 bar (60 g)',
  proteinG: 20,
  kcal: 220,
  addedSugarG: 14,
  satFatG: 7,
  sodiumMg: 250,
  sugarAlcoholG: 0,
  ingredients: 'Whey protein isolate, sugar, palm kernel oil, sucralose, red 40, yellow 5, blue 1',
  source: 'usda',
};

function swapsOf(...products: FoodEntry[]): Swaps {
  return findFoodSwaps(YOURS, { ...CATALOG, products }, RULES, TODAY)!;
}

describe('dates and money', () => {
  it('reads a YYYY-MM-DD date the same on every phone, whatever its time zone', () => {
    expect(shortDate('2026-12-07')).toBe('Dec 7');
    expect(longDate('2026-01-31')).toBe('Jan 31, 2026');
    expect(monthYear('2023-11-16')).toBe('Nov 2023');
  });

  it('always shows cents', () => {
    expect(money(2.4)).toBe('$2.40');
    expect(money(0.084)).toBe('$0.08');
    expect(money(35)).toBe('$35.00');
  });
});

describe('names for the kind of product', () => {
  it('titles the screen by category', () => {
    expect(swapsTitle('bar')).toBe('Better bars');
    expect(swapsTitle('preworkout')).toBe('Better pre-workouts');
  });

  it('names the protein form, one or many', () => {
    expect(checkedLine({ category: 'bar', form: 'dairy' }, 544)).toBe('544 dairy bars checked');
    expect(kindWords({ category: 'powder', form: 'plant' }, 1)).toBe('plant powder');
    expect(kindWords({ category: 'bar', form: 'other' }, 2)).toBe('other-protein bars');
    expect(checkedLine({ category: 'preworkout', form: null }, 9)).toBe('9 pre-workouts checked');
  });

  it('counts servings in their own unit', () => {
    expect(servingsText(10, 'bar')).toBe('10 bars');
    expect(servingsText(1, 'scoop')).toBe('1 scoop');
    expect(servingsText(20, 'serving')).toBe('20 servings');
  });

  it('says the brand once', () => {
    expect(pickName({ brand: 'Quest', name: 'Protein Bar, Apple Pie' })).toBe('Quest Protein Bar, Apple Pie');
    expect(pickName({ brand: 'Quest', name: 'QUEST Protein Bar' })).toBe('QUEST Protein Bar');
    expect(pickName({ brand: '', name: 'Protein Bar' })).toBe('Protein Bar');
  });
});

describe('a priced pick', () => {
  const swaps = swapsOf(bar('1', {}, { amount: 30 }), bar('2', { proteinG: 26, kcal: 240 }, { amount: 20 }));
  const [first, second] = swaps.picks.map(shownPriced);

  it('is shown with its name, scores and price', () => {
    expect(first.key).toBe('2');
    expect(first.name).toBe('Brand Bar 2');
    expect(first.proteinG).toBe(26);
    expect(first.noPrice).toBeNull();
    expect(scoresLine(first)).toBe(`Clean ${first.clean.yourScore} · Gains ${first.gains!.score}`);
    // The row shows Clean as its tile, so its line gives only the second score.
    expect(secondScoreLine(first)).toBe(`Gains ${first.gains!.score}`);
    expect(pickPriceLine(swaps.picks[0])).toBe('$0.08/g protein');
    expect(pickPriceLine(swaps.picks[1])).toBe('$0.15/g protein');
  });

  it('says your price is not tracked when your product is not in the catalog', () => {
    expect(yourPriceLine(swaps)).toBe('Price not tracked');
  });

  it('leads the verdict with the protein difference, then how much junk goes', () => {
    expect(swapVerdict(swaps, first)).toBe('6 g more protein. Way less junk.');
    expect(swapVerdict(swaps, second)).toBe('Same protein. Way less junk.');
    expect(swapVerdict(swaps, { ...second, proteinG: 17 })).toBe('3 g less protein. Way less junk.');
    const yours = swaps.yours.clean!.yourScore;
    const at = (gain: number) => swapVerdict(swaps, { ...second, clean: { ...second.clean, yourScore: yours + gain } });
    expect(at(29)).toBe('Same protein. Less junk.');
    expect(at(14)).toBe('Same protein. A little less junk.');
  });
});

describe('a pick with no price yet', () => {
  const candidate: Candidate = {
    code: '0099999000017',
    brand: 'Dymatize',
    name: 'Dymatize ISO100 Gourmet Vanilla',
    serving: '1 scoop (31 g)',
    category: 'powder',
    proteinForm: 'dairy',
    source: { kind: 'usda', fdcId: 1 },
    labelDate: '2023-11-16',
    label: LABEL,
  };

  it('names its label database and the month the label was updated', () => {
    expect(noPriceSourceLine(candidate)).toBe('Dymatize · USDA, Nov 2023');
    expect(noPriceSourceLine({ ...candidate, brand: '', source: { kind: 'dsld', id: 3 } })).toBe('NIH DSLD, Nov 2023');
    expect(labelSourceTitle(candidate.source)).toBe('Label from USDA FoodData Central');
    expect(labelSourceTitle({ kind: 'dsld', id: 3 })).toBe('Label from NIH DSLD');
  });

  it('is shown like a priced pick, without the price', () => {
    const priced = swapsOf(bar('1')).picks[0];
    const pick: NoPricePick = { candidate, clean: priced.clean, gains: priced.gains, safety: null };
    const shown = shownNoPrice(pick);
    expect(shown.key).toBe('0099999000017');
    expect(shown.name).toBe('Dymatize ISO100 Gourmet Vanilla');
    expect(shown.proteinG).toBe(20);
    expect(shown.priced).toBeNull();
    expect(shown.noPrice).toBe(pick);
  });
});

describe('order', () => {
  it('offers cheapest first only when a pick has a price, and protein for foods only', () => {
    expect(sortChoices('food', true).map((c) => c.label)).toEqual(['Cheapest per gram', 'Cleanest', 'Most protein']);
    expect(sortChoices('food', false).map((c) => c.id)).toEqual(['cleanest', 'protein']);
    expect(sortChoices('preworkout', true).map((c) => c.label)).toEqual(['Cheapest per serving', 'Cleanest', 'Most checks passed']);
  });

  const pick = (key: string, clean: number, gains: number, proteinG: number, passed = 0): ShownPick =>
    ({
      key,
      clean: { yourScore: clean },
      gains: { score: gains },
      safety: { passed },
      proteinG,
    }) as unknown as ShownPick;
  const picks = [pick('a', 90, 80, 20, 3), pick('b', 95, 70, 25, 1), pick('c', 95, 90, 18, 3), pick('d', 90, 80, 30, 2)];
  const keys = (list: ShownPick[]) => list.map((p) => p.key).join('');

  it('keeps the engine order for cheapest', () => {
    expect(keys(sortPicks(picks, 'cheapest'))).toBe('abcd');
  });

  it('sorts by Clean then Gains, by protein, or by checks passed, and keeps ties in engine order', () => {
    expect(keys(sortPicks(picks, 'cleanest'))).toBe('cbad');
    expect(keys(sortPicks(picks, 'protein'))).toBe('dbac');
    expect(keys(sortPicks(picks, 'safest'))).toBe('acdb');
  });
});

describe('what you drop', () => {
  const swaps = swapsOf(bar('1'));
  const pick = swaps.picks[0];
  const yours = swaps.yours.clean!;
  const row = (title: string) => dropRows(yours, pick.clean).find((r) => r.title === title)!;

  it('gives amounts for nutrients, in mg for sodium', () => {
    expect(dropDetail(row('Added sugars'), yours, pick.clean)).toBe('14 g in yours, 1 g in this one');
    expect(dropDetail(row('Saturated fat'), yours, pick.clean)).toBe('7 g in yours, 1 g in this one');
  });

  it('gives the points off for the nutrition row of an everyday food', () => {
    const r = { ruleId: NUTRITION_ROW, title: 'Calories, sugar, fat and salt', points: 70 };
    const everyday = { ...yours, track: 'everyday', everyday: { base: 22 }, findings: [] } as unknown as CleanResult;
    expect(dropDetail(r, everyday, pick.clean)).toBe(`${MINUS}78 in yours, ${MINUS}${nutritionPoints(pick.clean)} in this one`);
  });

  it('lists what was found for ingredients, two by name and the rest as a count', () => {
    expect(dropDetail(row('Certified dyes'), yours, pick.clean)).toBe('Red 40, Yellow 5 and 1 more in yours');
    expect(dropDetail(row('Sweeteners'), yours, pick.clean)).toBe('Sucralose in yours');
  });

  it('says a single-ingredient rule plainly: yours lists it, the pick does not', () => {
    const red3 = { ...YOURS, ingredients: 'Whey protein isolate, cocoa, FD&C Red No. 3' };
    const s = findFoodSwaps(red3, { ...CATALOG, products: [bar('1')] }, RULES, TODAY)!;
    const r = dropRows(s.yours.clean!, s.picks[0].clean).find((x) => x.title === 'Red No. 3')!;
    expect(dropDetail(r, s.yours.clean!, s.picks[0].clean)).toBe("Yours lists it. This one doesn't.");
  });

  it('shows points as gained, or lost with a true minus sign', () => {
    expect(dropPoints(10)).toBe('+10');
    expect(dropPoints(-5)).toBe(`${MINUS}5`);
  });

  it('shows the top three rows and folds the rest into one row that keeps the total', () => {
    const rows: DropRow[] = [10, 5, 5, 3, 2].map((points, i) => ({ ruleId: `r${i}`, title: `Rule ${i}`, points }));
    const { shown, rest } = dropSummary(rows);
    expect(shown.map((r) => r.ruleId)).toEqual(['r0', 'r1', 'r2']);
    expect(rest).toEqual({ titles: 'Rule 3, Rule 4', points: 5, count: 2 });
    expect(dropSummary(rows.slice(0, 3)).rest).toBeNull();
  });
});

describe('no better swap yet', () => {
  it('asks a food swap to beat your Clean and keep your Gains', () => {
    const swaps = swapsOf();
    const clean = swaps.yours.clean!.yourScore;
    const rows = beatRows(swaps, { passClean: 473, passSecond: 6 });
    expect(rows[0]).toEqual({ title: `Clean of 50 or more`, detail: 'Never a bad score as the fix', count: 473 });
    expect(clean).toBeLessThan(50);
    expect(rows[1].title).toBe(`Gains of ${swaps.yours.gains!.score}${swaps.yours.gains!.score < 100 ? ' or more' : ''}`);
    expect(rows[1].detail).toBe("Gains can't drop on a swap");
  });

  it('says "Clean above" once your score is already 50 or more', () => {
    const swaps = { ...swapsOf(), cleanToBeat: { above: 60, atLeast: 50 } };
    expect(beatRows(swaps, { passClean: 1, passSecond: 0 })[0]).toEqual({
      title: 'Clean above 60',
      detail: 'Fewer deductions than this bar',
      count: 1,
    });
  });

  it('asks a pre-workout swap to pass more checks with no banned stimulant', () => {
    const dsld = JSON.parse(readFileSync(join(__dirname, '../../../core/__fixtures__/supplements/dsld-3416.json'), 'utf8')) as DsldLabel;
    const swaps = findPreworkoutSwaps(parseDsldSupplement('000000000055', dsld), CATALOG, RULES, TODAY)!;
    const rows = beatRows(swaps, { passClean: 3, passSecond: 2 });
    expect(rows[0].detail).toBe('No more deductions than this one');
    expect(rows[1]).toEqual({ title: `More than ${swaps.yours.safety!.passed} checks passed`, detail: 'And no banned stimulant', count: 2 });
    const best = shownPriced(swaps.picks[0]);
    expect(swapVerdict(swaps, best)).toMatch(/^(One more check|\d+ more checks) passed\. /);
  });

  it('counts how many clear each bar', () => {
    expect(doCount(0)).toBe('None do');
    expect(doCount(1)).toBe('1 does');
    expect(doCount(473)).toBe('473 do');
  });
});

describe('buyButton', () => {
  it('asks for the Paid link label next to a paid link, and keeps the detail text', () => {
    expect(buyButton(true, 'iHerb')).toEqual({ label: 'Buy at iHerb', showPaidLabel: true });
    expect(buyButton(true)).toEqual({ label: 'Buy', showPaidLabel: true });
  });

  it('shows no Paid link label next to a plain link', () => {
    expect(buyButton(false, 'iHerb')).toEqual({ label: 'Buy at iHerb', showPaidLabel: false });
    expect(buyButton(false)).toEqual({ label: 'Buy', showPaidLabel: false });
  });
});
