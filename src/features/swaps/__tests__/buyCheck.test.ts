/**
 * Public behavior: a swap's store button only opens the link and keeps the pick to ask about;
 * "Did you buy it?" is asked once, about a buy from the last day, and says what Yes does.
 * Oracle: the owner's ask (a store tap is not a purchase; Yes swaps the stack too).
 */
import { Linking } from 'react-native';

import { RULES } from '../../../core/__fixtures__/rules';
import catalogJson from '../../../../catalog/catalog.json';
import { catalogProduct, parseCatalog, type Catalog, type FoodEntry } from '../../../core/catalog';
import { findFoodSwaps } from '../../../core/swaps';
import type { Product } from '../../../core/product';
import { KEYS, readJson } from '../../../data/storage';
import { BUY_MAX_AGE_MS, buyOf, openStore, takeBuy, waitingBuy } from '../buyCheck';
import { boughtCopy, shownPriced } from '../swapCopy';

const PICK: FoodEntry = {
  code: '0753656709222',
  brand: 'Pure Protein',
  name: 'Chocolate Deluxe',
  category: 'bar',
  proteinForm: 'dairy',
  serving: '1 bar (50 g)',
  source: { kind: 'usda', fdcId: 1 },
  label: { proteinG: 21, kcal: 190, addedSugarG: 1, satFatG: 1, sodiumMg: 100, sugarAlcoholG: 0, ingredients: 'Whey protein isolate, almonds, cocoa' },
  price: { amount: 20, currency: 'USD', servings: 12, unit: 'bar', pack: 'Box of 12', checked: '2026-12-07', inStock: true },
  store: { name: 'Pure Protein', url: 'https://pureprotein.example/bar' },
  affiliate: { enabled: false, program: null },
};

const YOURS: Product = {
  code: '0748927055726',
  name: 'Deliciously Whipped Protein Snack',
  brand: 'ON',
  category: 'bar',
  servingLabel: '1 bar (44 g)',
  proteinG: 20,
  kcal: 200,
  addedSugarG: 14,
  satFatG: 7,
  sodiumMg: 250,
  sugarAlcoholG: 0,
  ingredients: 'Whey protein isolate, sugar, palm kernel oil, red 3',
  source: 'usda',
};

function shipped(): Catalog {
  const parsed = parseCatalog(catalogJson);
  if (!parsed.ok) throw new Error('catalog/catalog.json is invalid');
  return parsed.catalog;
}
const swaps = findFoodSwaps(YOURS, { ...shipped(), products: [PICK] }, RULES, new Date(2026, 11, 8))!;
const pick = shownPriced(swaps.picks[0]);
const NOW = new Date(2026, 11, 12, 12).getTime();

beforeEach(async () => {
  await takeBuy();
  jest.spyOn(Linking, 'openURL').mockResolvedValue(undefined);
});

describe('a store button', () => {
  it('keeps the pick, its label and its scores, and what it was swapped away from', () => {
    const buy = buyOf(swaps, { code: YOURS.code, name: 'ON Deliciously Whipped Protein Snack' }, pick, NOW);
    expect(buy).toEqual({
      from: { code: YOURS.code, mode: 'food' },
      fromName: 'ON Deliciously Whipped Protein Snack',
      pick: { code: PICK.code, mode: 'food', name: PICK.name, brand: PICK.brand, source: 'usda', data: catalogProduct(PICK) },
      pickName: 'Pure Protein Chocolate Deluxe',
      pickScores: { clean: pick.clean.yourScore, gains: pick.gains!.score },
      at: NOW,
    });
  });

  it('only opens the link, and keeps the buy on the phone to ask about', async () => {
    const buy = buyOf(swaps, { code: YOURS.code, name: 'Yours' }, pick, NOW);
    await openStore(buy, PICK.store.url);
    expect(Linking.openURL).toHaveBeenCalledWith(PICK.store.url);
    expect(await readJson(KEYS.buy)).toEqual(buy);
  });
});

describe('the question', () => {
  it('is asked once: the buy is gone from memory and the phone once taken', async () => {
    const buy = buyOf(swaps, { code: null, name: 'Your label' }, pick, NOW);
    expect(buy.from).toBeNull();
    await openStore(buy, PICK.store.url);
    expect(await waitingBuy(NOW + 60_000)).toEqual(buy);
    expect(await takeBuy()).toEqual(buy);
    expect(await waitingBuy(NOW + 120_000)).toBeNull();
    expect(await readJson(KEYS.buy)).toBeNull();
  });

  it('is not asked about a buy from more than a day ago', async () => {
    await openStore(buyOf(swaps, { code: YOURS.code, name: 'Yours' }, pick, NOW), PICK.store.url);
    expect(await waitingBuy(NOW + BUY_MAX_AGE_MS + 1)).toBeNull();
  });

  it('says what Yes does, for a product in the stack and for one only scanned', () => {
    expect(boughtCopy('Pure Protein Chocolate Deluxe', 'ON Snack', true)).toEqual({
      title: 'Did you buy Pure Protein Chocolate Deluxe?',
      body: 'Yes swaps it into your stack in place of ON Snack, so your stack score and this week move together.',
      counted: 'This week counts Pure Protein Chocolate Deluxe in place of ON Snack.',
    });
    expect(boughtCopy('Pure Protein Chocolate Deluxe', 'ON Snack', false).body).toBe('Yes counts it this week in place of ON Snack.');
  });
});
