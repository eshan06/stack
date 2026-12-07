/** Every scan writes one log row with the rules version; label photos keep the confirmed fields. */
import { DatabaseSync } from 'node:sqlite';

import { RULES } from '../../core/__fixtures__/rules';
import { EMPTY_AVOID_LIST } from '../../core/clean';
import { draftToLabel, type LabelDraft } from '../../core/labelDraft';
import { parseDsldSupplement } from '../../core/supplement';
import { computeSafety } from '../../core/safety';
import { makeScanLog, migrate, type LogDb } from '../scanLog';
import { foodRecord, recordScan, supplementRecord } from '../scanRecords';
import type { Product } from '../../core/product';
import type { SourceInfo } from '../../core/api';

const USDA: SourceInfo = {
  id: 'usda',
  name: 'USDA FoodData Central',
  url: 'https://fdc.nal.usda.gov/food-details/2669717/nutrients',
  license: 'Public domain (CC0 1.0)',
  licenseUrl: 'https://creativecommons.org/publicdomain/zero/1.0/',
  attribution: null,
  fetchedAt: '2026-12-07T12:00:00.000Z',
};
const DSLD = { id: 'dsld', name: 'NIH Dietary Supplement Label Database', url: 'https://dsld.od.nih.gov/label/298797', license: 'Public domain (CC0 1.0)', fetchedAt: '2026-12-07T12:00:00.000Z' } as const;
const PHOTOS = { id: 'label-photo', name: 'Your label photos', url: null, license: 'Facts from the label', fetchedAt: '2026-12-07T12:00:00.000Z' } as const;

function nodeDb(): LogDb {
  const raw = new DatabaseSync(':memory:');
  return {
    exec: async (sql) => void raw.exec(sql),
    run: async (sql, ...params) => void raw.prepare(sql).run(...params),
    all: async <T,>(sql: string, ...params: (string | number | null)[]) => raw.prepare(sql).all(...params) as T[],
  };
}

async function freshLog() {
  const db = nodeDb();
  await migrate(db);
  return { db, log: makeScanLog(db) };
}

const BAR: Product = {
  code: '0888849000470',
  name: 'Coconut Cashew Protein Bar',
  brand: 'Quest',
  category: 'bar',
  servingLabel: '1 bar (60 g)',
  kcal: 190,
  proteinG: 20,
  addedSugarG: 1,
  satFatG: 2.5,
  sodiumMg: 200,
  sugarAlcoholG: 3,
  ingredients: 'Protein blend (milk protein isolate, whey protein isolate), almonds, water',
  source: 'usda',
};

describe('scan records', () => {
  it('a food scan writes one row with its scores and the rules version', async () => {
    const { db, log } = await freshLog();
    await recordScan(log, foodRecord(BAR, USDA, RULES, EMPTY_AVOID_LIST));
    const rows = await db.all<Record<string, unknown>>('SELECT * FROM scans');
    expect(rows).toHaveLength(1);
    expect(rows[0]).toMatchObject({ code: BAR.code, mode: 'food', source: 'usda', rules_version: RULES.version, safety_passed: null });
    expect(typeof rows[0].gains).toBe('number');
    expect(typeof rows[0].clean).toBe('number');
  });

  it('keeps the product with its data source in full, so a saved product opens again after a restart', async () => {
    const { log } = await freshLog();
    await recordScan(log, foodRecord(BAR, USDA, RULES, EMPTY_AVOID_LIST));
    const { products } = await log.history();
    expect(products).toEqual([expect.objectContaining({ code: BAR.code, mode: 'food', source: 'usda', data: BAR, sourceInfo: USDA })]);
  });

  it('a supplement scan writes one row with its safety passes and the rules version', async () => {
    const { db, log } = await freshLog();
    const label = parseDsldSupplement('0855894008935', require('../../core/__fixtures__/supplements/dsld-298797.json'));
    const card = computeSafety(label, RULES.safety)!;
    await recordScan(log, supplementRecord(label, DSLD, card, RULES, EMPTY_AVOID_LIST));
    const rows = await db.all<Record<string, unknown>>('SELECT * FROM scans');
    expect(rows).toEqual([expect.objectContaining({ mode: 'supplement', source: 'dsld', gains: null, safety_passed: 2, safety_total: 5, rules_version: RULES.version })]);
  });

  it('a label from photos keeps the fields the person confirmed', async () => {
    const { db, log } = await freshLog();
    const draft: LabelDraft = {
      name: 'Northfield Daily Whey, Chocolate',
      brand: 'Northfield',
      servingLabel: '1 scoop (32 g)',
      servingG: 32,
      rows: [{ name: 'Protein', amount: 23, unit: 'g', blend: false, members: [] }],
      otherIngredients: 'Whey protein isolate, sucralose',
      statements: [],
      unsure: [],
    };
    const label = draftToLabel('0841234500665', draft, '2026-12-06');
    await recordScan(log, supplementRecord(label, PHOTOS, computeSafety(label, RULES.safety)!, RULES, EMPTY_AVOID_LIST));
    const [row] = await db.all<{ data_json: string; source: string }>('SELECT data_json, source FROM products');
    expect(row.source).toBe('label-photo');
    expect(JSON.parse(row.data_json)).toEqual(label);
    expect(JSON.parse(row.data_json).rows[0]).toMatchObject({ name: 'Protein', amount: 23, unit: 'g' });
  });

  it('two labels from photos without a barcode stay two products with their own names', async () => {
    const { db, log } = await freshLog();
    const draft = (name: string): LabelDraft => ({
      name,
      brand: null,
      servingLabel: '1 scoop (32 g)',
      servingG: 32,
      rows: [{ name: 'Protein', amount: 23, unit: 'g', blend: false, members: [] }],
      otherIngredients: null,
      statements: [],
      unsure: [],
    });
    for (const [name, id] of [['First Whey', 'photo-aaa'], ['Second Whey', 'photo-bbb']] as const) {
      const label = { ...draftToLabel(null, draft(name), '2026-12-06'), localId: id };
      await recordScan(log, supplementRecord(label, PHOTOS, computeSafety(label, RULES.safety)!, RULES, EMPTY_AVOID_LIST));
    }
    const products = await db.all<{ code: string; name: string }>('SELECT code, name FROM products ORDER BY code');
    expect(products).toEqual([{ code: 'photo-aaa', name: 'First Whey' }, { code: 'photo-bbb', name: 'Second Whey' }]);
    expect((await db.all<{ code: string }>('SELECT code FROM scans ORDER BY id')).map((r) => r.code)).toEqual(['photo-aaa', 'photo-bbb']);
  });

  it('never throws when the log is missing or fails', async () => {
    await expect(recordScan(null, foodRecord(BAR, USDA, RULES, EMPTY_AVOID_LIST))).resolves.toBeUndefined();
    const warn = jest.spyOn(console, 'warn').mockImplementation(() => {});
    const broken = { logScan: () => Promise.reject(new Error('disk full')) } as never;
    await expect(recordScan(broken, foodRecord(BAR, USDA, RULES, EMPTY_AVOID_LIST))).resolves.toBeUndefined();
    expect(warn).toHaveBeenCalled();
    warn.mockRestore();
  });
});
