/**
 * Foods saved before rules 1.3, which lack per-100 g values, are looked up again so an everyday
 * food among them scores again. The log is the real one on Node's SQLite; the API is a fake.
 */
import { DatabaseSync } from 'node:sqlite';

import { RULES } from '../../core/__fixtures__/rules';
import { computeClean } from '../../core/clean';
import { isUnscorable } from '../../core/gains';
import type { SourceInfo } from '../../core/api';
import type { Product } from '../../core/product';
import type { LookupOutcome } from '../api';
import { needsRefresh, REFRESH_LIMIT, refreshOne, refreshSavedProducts } from '../refreshSaved';
import { makeScanLog, migrate, type LogDb } from '../scanLog';

jest.mock('../api', () => ({ lookupProduct: jest.fn() }));

function nodeDb(): LogDb {
  const raw = new DatabaseSync(':memory:');
  return {
    exec: async (sql) => void raw.exec(sql),
    run: async (sql, ...params) => void raw.prepare(sql).run(...params),
    all: async <T,>(sql: string, ...params: (string | number | null)[]) => raw.prepare(sql).all(...params) as T[],
  };
}

const SOURCE: SourceInfo = {
  id: 'usda',
  name: 'USDA FoodData Central',
  url: 'https://fdc.nal.usda.gov/',
  license: 'Public domain (CC0 1.0)',
  licenseUrl: 'https://creativecommons.org/publicdomain/zero/1.0/',
  attribution: null,
  fetchedAt: '2026-12-09T00:00:00.000Z',
};

/** A chip saved before rules 1.3: per-serving lines only. */
const OLD_CHIP: Product = {
  code: '0028400589895',
  name: 'Crunchy Flamin’ Hot',
  brand: 'Cheetos',
  category: 'other',
  servingLabel: '28 g',
  proteinG: 1,
  kcal: 170,
  addedSugarG: null,
  satFatG: 1.5,
  sodiumMg: 250,
  sugarAlcoholG: null,
  ingredients: 'Enriched corn meal, vegetable oil, salt',
  source: 'usda',
};
const NEW_CHIP: Product = {
  ...OLD_CHIP,
  servingG: 28,
  per100g: { kcal: 607, sugarsG: 0, satFatG: 5.36, fatG: 39.3, carbsG: 53.6, sodiumMg: 893, fiberG: 3.6, proteinG: 3.57 },
  kind: 'food',
};
/** A bar saved before rules 1.3 that is a protein food: it scores per serving as it is. */
const OLD_BAR: Product = { ...OLD_CHIP, code: '0000000000017', name: 'Bar', proteinG: 20, kcal: 200, addedSugarG: 1 };

async function logWith(...products: Product[]) {
  const db = nodeDb();
  await migrate(db);
  let t = 1000;
  const log = makeScanLog(db, () => t++);
  for (const p of products) {
    await log.logScan(
      { code: p.code, mode: 'food', source: 'usda', clean: 80, gains: 0, safety: null, rulesVersion: '1.2.1' },
      { code: p.code, mode: 'food', name: p.name, brand: p.brand, source: 'usda', data: p, sourceInfo: SOURCE },
    );
  }
  return log;
}

const found = (product: Product): LookupOutcome => ({ kind: 'found', product, source: SOURCE });

it('picks out only an everyday food saved without per-100 g values', () => {
  expect(isUnscorable(computeClean(OLD_CHIP, RULES.clean))).toBe(true);
  expect(needsRefresh({ mode: 'food', data: OLD_CHIP }, RULES)).toBe(true);
  expect(needsRefresh({ mode: 'food', data: NEW_CHIP }, RULES)).toBe(false);
  expect(needsRefresh({ mode: 'food', data: OLD_BAR }, RULES)).toBe(false);
  expect(needsRefresh({ mode: 'supplement', data: OLD_CHIP }, RULES)).toBe(false);
  expect(needsRefresh({ mode: 'food', data: null }, RULES)).toBe(false);
});

it('stores the new copy without logging a scan, and the food scores again', async () => {
  const log = await logWith(OLD_CHIP, OLD_BAR);
  const lookup = jest.fn(async (code: string) => (code === OLD_CHIP.code ? found(NEW_CHIP) : found(OLD_BAR)));
  const onRefreshed = jest.fn();
  expect(await refreshSavedProducts(log, RULES, onRefreshed, lookup)).toBe(1);
  expect(lookup).toHaveBeenCalledTimes(1);
  expect(onRefreshed).toHaveBeenCalledWith(found(NEW_CHIP));
  const { products, scans } = await log.history();
  expect(scans).toHaveLength(2);
  const chip = products.find((p) => p.code === OLD_CHIP.code)!;
  expect(chip.data).toEqual(NEW_CHIP);
  expect(computeClean(chip.data as Product, RULES.clean)).toMatchObject({ track: 'everyday', score: 21 });
});

it('stops at the first lookup that fails, or at an API still on the old rules, and tries again next launch', async () => {
  const log = await logWith(OLD_CHIP, { ...OLD_CHIP, code: '0000000000024' });
  const offline = jest.fn(async (): Promise<LookupOutcome> => ({ kind: 'error', reason: 'offline' }));
  expect(await refreshSavedProducts(log, RULES, undefined, offline)).toBe(0);
  expect(offline).toHaveBeenCalledTimes(1);
  const oldApi = jest.fn(async () => found(OLD_CHIP));
  expect(await refreshSavedProducts(log, RULES, undefined, oldApi)).toBe(0);
  expect(oldApi).toHaveBeenCalledTimes(1);
  expect((await log.history()).products.every((p) => (p.data as Product).per100g === undefined)).toBe(true);
});

it('skips a food the API no longer finds, and keeps going', async () => {
  const log = await logWith(OLD_CHIP, { ...OLD_CHIP, code: '0000000000024' });
  const lookup = jest.fn(async (code: string): Promise<LookupOutcome> => (code === OLD_CHIP.code ? found(NEW_CHIP) : { kind: 'not-found', code }));
  expect(await refreshSavedProducts(log, RULES, undefined, lookup)).toBe(1);
  expect(lookup).toHaveBeenCalledTimes(2);
});

it(`looks up at most ${REFRESH_LIMIT} a launch, newest first`, async () => {
  const many = Array.from({ length: REFRESH_LIMIT + 5 }, (_, i) => ({ ...OLD_CHIP, code: String(1000000000000 + i) }));
  const log = await logWith(...many);
  const lookup = jest.fn(async (code: string) => found({ ...NEW_CHIP, code }));
  expect(await refreshSavedProducts(log, RULES, undefined, lookup)).toBe(REFRESH_LIMIT);
  expect(lookup.mock.calls[0][0]).toBe(many[many.length - 1].code);
});

it('refreshes one on the spot, as opening it from the stack does', async () => {
  const log = await logWith(OLD_CHIP);
  expect(await refreshOne(log, OLD_CHIP.code, async () => found(NEW_CHIP))).toEqual(found(NEW_CHIP));
  expect(await refreshOne(log, '0000000000031', async () => found({ ...NEW_CHIP, code: '0000000000031' }))).toBeNull();
});
