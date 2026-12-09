/**
 * USDA FoodData Central's bulk download in D1 (usda_branded): lookups read it before the API,
 * and a barcode it holds costs no USDA call.
 */
import { env } from 'cloudflare:test';
import { beforeEach, describe, expect, it } from 'vitest';
import type { FdcFood } from '../../src/core/usda';
import type { Deps, Env } from '../src/env';
import { handle } from '../src/index';
import { bulkCode, bulkFood, newerRecord, usdaBulkStatements, type UsdaBulkRow } from '../src/usdaBulk';
import { DSLD_SEARCH, FAILURES, FIXTURES, OFF, ok, upstream, USDA, type Answer } from './upstream';

const NOW = Date.UTC(2026, 11, 6, 12, 0, 0);
const PURE_PROTEIN = '0749826579481';
const RELEASE = '2026-10-29';

/** Pure Protein's record as the API's search gives it, the same record the download has. */
const PURE_FOOD = FIXTURES.usdaPureProtein.foods[0] as unknown as FdcFood;

function deps(routes: [string, Answer][], now = NOW) {
  const up = upstream(routes);
  // The per-connection lookup limit is tested in api.test.ts; here it is off.
  const d: Deps = { env: { ...(env as unknown as Env), LOOKUP_LIMITER: undefined }, fetch: up.fetch, now: () => now };
  return { deps: d, calls: up.calls };
}

async function get(code: string, d: Deps) {
  const res = await handle(new Request(`https://api.test/v1/products/${code}`), d);
  return { res, body: (await res.json()) as Record<string, any> };
}

const db = () => (env as unknown as Env).DB;

async function load(rows: UsdaBulkRow[], release = RELEASE) {
  await db().batch([...usdaBulkStatements(rows, release)].map((sql) => db().prepare(sql)));
}

beforeEach(async () => {
  const tables = ['usda_branded', 'usda_products', 'dsld_labels', 'off_products', 'source_misses', 'upstream_reads'];
  await db().batch(tables.map((t) => db().prepare(`DELETE FROM ${t}`)));
});

describe('a barcode missing from the USDA bulk download', () => {
  // The free plan deploys with the bulk table empty, so every food lookup takes this path.
  it('is asked of USDA’s live API, scored, and stored for the next lookup', async () => {
    expect((await db().prepare('SELECT COUNT(*) AS n FROM usda_branded').first<{ n: number }>())!.n).toBe(0);
    const { deps: d, calls } = deps([[USDA, ok(FIXTURES.usdaPureProtein)]]);
    const { res, body } = await get(PURE_PROTEIN, d);
    expect(res.status).toBe(200);
    expect(calls.map((c) => c.url)).toEqual([expect.stringContaining('query=749826579481')]);
    expect(body).toMatchObject({
      status: 'found',
      product: { code: PURE_PROTEIN, name: 'Protein Powder', brand: 'Pure Protein' },
      source: { id: 'usda', url: 'https://fdc.nal.usda.gov/food-details/2127166/nutrients', fetchedAt: new Date(NOW).toISOString() },
      scores: { gains: 91, clean: 90 },
    });

    const again = deps([]);
    expect((await get(PURE_PROTEIN, again.deps)).body.scores).toEqual(body.scores);
    expect(again.calls).toEqual([]);
  });
});

describe('a barcode in the USDA bulk download', () => {
  it('is served from D1 with no USDA call, and reads exactly as the API’s record does', async () => {
    const live = await get(PURE_PROTEIN, deps([[USDA, ok(FIXTURES.usdaPureProtein)]]).deps);
    await db().prepare('DELETE FROM usda_products').run();

    await load([{ gtin: PURE_PROTEIN, fdcId: PURE_FOOD.fdcId, food: PURE_FOOD }]);
    const { deps: d, calls } = deps([]);
    const { res, body } = await get(PURE_PROTEIN, d);
    expect(res.status).toBe(200);
    expect(calls).toEqual([]);
    expect(body).toMatchObject({
      status: 'found',
      source: { id: 'usda', url: 'https://fdc.nal.usda.gov/food-details/2127166/nutrients', fetchedAt: `${RELEASE}T00:00:00.000Z` },
      scores: { gains: 91, clean: 90 },
    });
    expect(body.product).toEqual(live.body.product);
    expect(body.scores).toEqual(live.body.scores);
  });

  it('is served while USDA is over its limit, down or timing out', async () => {
    await load([{ gtin: PURE_PROTEIN, fdcId: PURE_FOOD.fdcId, food: PURE_FOOD }]);
    for (const [, failure] of FAILURES) {
      const { deps: d, calls } = deps([[USDA, failure]]);
      expect((await get(PURE_PROTEIN, d)).body.source.id).toBe('usda');
      expect(calls).toEqual([]);
    }
  });

  it('comes before a stored API copy', async () => {
    const older = { ...FIXTURES.usdaPureProtein, foods: [{ ...FIXTURES.usdaPureProtein.foods[0], description: 'OLDER COPY' }] };
    await get(PURE_PROTEIN, deps([[USDA, ok(older)]]).deps);
    await load([{ gtin: PURE_PROTEIN, fdcId: PURE_FOOD.fdcId, food: PURE_FOOD }]);
    const { body } = await get(PURE_PROTEIN, deps([]).deps);
    expect(body.product.name).toBe('Protein Powder');
  });

  it('comes before a recorded miss', async () => {
    await get(PURE_PROTEIN, deps([[USDA, ok(FIXTURES.usdaEmpty)], [DSLD_SEARCH, ok(FIXTURES.dsldEmpty)], [OFF, { status: 404, body: FIXTURES.offMissing }]]).deps);
    await load([{ gtin: PURE_PROTEIN, fdcId: PURE_FOOD.fdcId, food: PURE_FOOD }]);
    const { body } = await get(PURE_PROTEIN, deps([]).deps);
    expect(body.source.id).toBe('usda');
  });

  it('is replaced by a newer release, which drops barcodes the download no longer has', async () => {
    const gone = { ...PURE_FOOD, fdcId: 1, gtinUpc: '850000429093' };
    await load([
      { gtin: PURE_PROTEIN, fdcId: PURE_FOOD.fdcId, food: PURE_FOOD },
      { gtin: '0850000429093', fdcId: 1, food: gone },
    ]);
    await load([{ gtin: PURE_PROTEIN, fdcId: 7, food: { ...PURE_FOOD, fdcId: 7 } }], '2026-12-01');
    const rows = await db().prepare('SELECT gtin, fdc_id, release FROM usda_branded').all();
    expect(rows.results).toEqual([{ gtin: PURE_PROTEIN, fdc_id: 7, release: '2026-12-01' }]);
  });
});

describe('the bulk rows', () => {
  it('keep only the fields the app reads, without empty ones', () => {
    const food = bulkFood({ ...PURE_FOOD, brandName: '', foodNutrients: [...(PURE_FOOD.foodNutrients ?? []), { nutrientId: 1003 }] });
    expect(Object.keys(food).sort()).toEqual([
      'brandOwner',
      'description',
      'fdcId',
      'foodCategory',
      'foodNutrients',
      'gtinUpc',
      'householdServingFullText',
      'ingredients',
      'publishedDate',
      'servingSize',
      'servingSizeUnit',
    ]);
    expect(food.foodNutrients!.every((n) => Object.keys(n).join() === 'nutrientId,value' && typeof n.value === 'number')).toBe(true);
  });

  it('are keyed by the barcode a scan gives, and the newest record wins', () => {
    expect(bulkCode({ fdcId: 1, gtinUpc: '00749826579481' })).toBe(PURE_PROTEIN);
    expect(bulkCode({ fdcId: 1, gtinUpc: '749826579482' })).toBeNull();
    expect(newerRecord({ fdcId: 1, publishedDate: '2024-01-02' }, { fdcId: 9, publishedDate: '2024-01-01' })).toBe(true);
    expect(newerRecord({ fdcId: 2, publishedDate: '2024-01-01' }, { fdcId: 9, publishedDate: '2024-01-01' })).toBe(false);
  });

  it('are written in statements under D1’s 100 KB limit, then the older release is removed', () => {
    const rows: UsdaBulkRow[] = Array.from({ length: 400 }, (_, i) => ({
      gtin: String(i).padStart(13, '0'),
      fdcId: i,
      food: { ...PURE_FOOD, ingredients: `${PURE_FOOD.ingredients} '${i}'`.repeat(3) },
    }));
    const statements = [...usdaBulkStatements(rows, RELEASE)];
    expect(statements.length).toBeGreaterThan(2);
    for (const s of statements) expect(new TextEncoder().encode(s).length).toBeLessThan(100_000);
    expect(statements.at(-1)).toBe(`DELETE FROM usda_branded WHERE release <> '${RELEASE}';`);
    expect(() => [...usdaBulkStatements(rows, '29 Oct 2026')]).toThrow(/YYYY-MM-DD/);
  });
});
