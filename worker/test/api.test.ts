import { env } from 'cloudflare:test';
import { beforeEach, describe, expect, it } from 'vitest';
import { OFF_ATTRIBUTION } from '../../src/core/openFoodFacts';
import { takeRead } from '../src/budget';
import { readsPerMinute } from '../src/sources';
import type { Deps, Env } from '../src/env';
import { handle } from '../src/index';
import { RULES, RULES_BODY, RULES_ETAG, rulesEtag } from '../src/rules';
import { DSLD_LABEL, DSLD_SEARCH, FIXTURES, OFF, ok, upstream, USDA, type Answer } from './upstream';

const NOW = Date.UTC(2026, 11, 6, 12, 0, 0);

function deps(routes: [string, Answer][], overrides: Partial<Env> = {}, now = NOW) {
  const up = upstream(routes);
  const d: Deps = { env: { ...(env as unknown as Env), ...overrides }, fetch: up.fetch, now: () => now };
  return { deps: d, calls: up.calls };
}

async function get(path: string, d: Deps, headers: HeadersInit = {}) {
  const res = await handle(new Request(`https://api.test${path}`, { headers }), d);
  const text = await res.text();
  return { res, body: text ? (JSON.parse(text) as Record<string, any>) : null };
}

const db = () => (env as unknown as Env).DB;
const count = async (table: string) => (await db().prepare(`SELECT COUNT(*) AS n FROM ${table}`).first<{ n: number }>())!.n;

// Every test starts from empty tables.
beforeEach(async () => {
  const tables = ['usda_products', 'dsld_labels', 'off_products', 'source_misses', 'upstream_reads', 'reports'];
  await db().batch([...tables.map((t) => db().prepare(`DELETE FROM ${t}`)), db().prepare("DELETE FROM sqlite_sequence WHERE name = 'reports'")]);
});

const EVERYWHERE_MISSING: [string, Answer][] = [
  [USDA, ok(FIXTURES.usdaEmpty)],
  [DSLD_SEARCH, ok(FIXTURES.dsldEmpty)],
];

describe('GET /', () => {
  it('names the API and its rules version to the app and other API clients', async () => {
    for (const accept of [undefined, 'application/json', '*/*']) {
      const { res, body } = await get('/', deps([]).deps, accept ? { accept } : {});
      expect(res.headers.get('content-type')).toBe('application/json; charset=utf-8');
      expect(res.headers.get('vary')).toBe('Accept');
      expect(body).toEqual({ name: 'stack-api', rulesVersion: RULES.version });
    }
  });
});

describe('GET /v1/rules', () => {
  it('serves the rules with an ETag derived from their content', async () => {
    const { res, body } = await get('/v1/rules', deps([]).deps);
    expect(res.status).toBe(200);
    expect(res.headers.get('etag')).toBe(rulesEtag(RULES_BODY));
    // Never reused unasked: a changed weight must reach the very next launch.
    expect(res.headers.get('cache-control')).toBe('no-cache');
    expect(body).toEqual(JSON.parse(JSON.stringify(RULES)));
  });

  it('gives rules that differ in one weight a different ETag, even with the same version', () => {
    const changed = {
      ...RULES,
      clean: {
        ...RULES.clean,
        rules: RULES.clean.rules.map((r, i) => (i === 0 ? { ...r, points: 99 } : r)),
      },
    };
    expect(changed.version).toBe(RULES.version);
    expect(rulesEtag(JSON.stringify(changed))).not.toBe(RULES_ETAG);
  });

  it('answers 304 when the app already has these rules', async () => {
    const { res } = await get('/v1/rules', deps([]).deps, { 'if-none-match': RULES_ETAG });
    expect(res.status).toBe(304);
  });
});

const offRoutesForLimit: [string, Answer][] = [...EVERYWHERE_MISSING, [OFF, ok(FIXTURES.offBarebells)]];

describe('GET /v1/products/:barcode', () => {
  it('refuses something that is not a barcode', async () => {
    const { res, body } = await get('/v1/products/12345', deps([]).deps);
    expect(res.status).toBe(400);
    expect(body).toEqual({ status: 'bad-barcode' });
  });

  it('finds a food in USDA FoodData Central, scores it, and asks no one else', async () => {
    const { deps: d, calls } = deps([[USDA, ok(FIXTURES.usdaPureProtein)]]);
    const { res, body } = await get('/v1/products/749826579481', d);
    expect(res.status).toBe(200);
    expect(body).toMatchObject({
      status: 'found',
      product: { code: '0749826579481', name: 'Protein Powder', brand: 'Pure Protein', proteinG: 25, kcal: 160, satFatG: 1.5, sodiumMg: 100, source: 'usda' },
      source: { id: 'usda', name: 'USDA FoodData Central', attribution: null, url: 'https://fdc.nal.usda.gov/food-details/2127166/nutrients' },
      // Gains 91 as in the golden file; Clean 100 - 5 (saturated fat, medium) - 5 (sweeteners).
      scores: { rulesVersion: RULES.version, gains: 91, clean: 90 },
    });
    expect(calls.map((c) => c.url)).toEqual([expect.stringContaining('query=749826579481')]);
    expect(calls[0].url).toContain('api_key=TEST_KEY');
    expect(JSON.stringify(body)).not.toContain('TEST_KEY');
  });

  it('answers the second lookup from D1 without calling USDA again', async () => {
    await get('/v1/products/749826579481', deps([[USDA, ok(FIXTURES.usdaPureProtein)]]).deps);
    const again = deps([]);
    const { body } = await get('/v1/products/0749826579481', again.deps);
    expect(body?.status).toBe('found');
    expect(again.calls).toEqual([]);
  });

  it('asks USDA again once its cached copy is a month old', async () => {
    await get('/v1/products/749826579481', deps([[USDA, ok(FIXTURES.usdaPureProtein)]]).deps);
    const later = deps([[USDA, ok(FIXTURES.usdaPureProtein)]], {}, NOW + 31 * 24 * 3600 * 1000);
    await get('/v1/products/749826579481', later.deps);
    expect(later.calls).toHaveLength(1);
  });

  it('asks USDA again for a copy stored before rules 1.3, which has no per-100 g values', async () => {
    await get('/v1/products/749826579481', deps([[USDA, ok(FIXTURES.usdaPureProtein)]]).deps);
    const row = await (env as unknown as Env).DB.prepare('SELECT outcome_json FROM usda_products').first<{ outcome_json: string }>();
    const stored = JSON.parse(row!.outcome_json);
    expect(stored.product.per100g).toMatchObject({ kcal: 410, satFatG: 3.85 });
    const { servingG: _g, per100g: _p, kind: _k, ...old } = stored.product;
    await (env as unknown as Env).DB.prepare('UPDATE usda_products SET outcome_json = ?1').bind(JSON.stringify({ ...stored, product: old })).run();

    const later = deps([[USDA, ok(FIXTURES.usdaPureProtein)]], {}, NOW + 24 * 3600 * 1000);
    const { body } = await get('/v1/products/749826579481', later.deps);
    expect(later.calls).toHaveLength(1);
    expect(body?.product.per100g).toMatchObject({ kcal: 410 });
  });

  it('searches USDA again with the 13-digit code when the 12-digit one finds nothing', async () => {
    const { deps: d, calls } = deps([
      [`${USDA}?query=034856840688&`, ok(FIXTURES.usdaEmpty)],
      [`${USDA}?query=0034856840688&`, ok(FIXTURES.usdaWelchs)],
    ]);
    const { body } = await get('/v1/products/0034856840688', d);
    expect(body).toMatchObject({
      status: 'found',
      product: { code: '0034856840688', source: 'usda' },
      source: { id: 'usda', url: 'https://fdc.nal.usda.gov/food-details/2674411/nutrients' },
    });
    expect(calls.map((c) => new URL(c.url).searchParams.get('query'))).toEqual(['034856840688', '0034856840688']);
    expect(await count('source_misses')).toBe(0);
  });

  it('asks USDA only once when the 12-digit code finds the food', async () => {
    const { deps: d, calls } = deps([[USDA, ok(FIXTURES.usdaPureProtein)]]);
    await get('/v1/products/0749826579481', d);
    expect(calls).toHaveLength(1);
  });

  it('falls back to NIH DSLD for a supplement, picking the label it can score', async () => {
    const { deps: d, calls } = deps([
      [USDA, ok(FIXTURES.usdaEmpty)],
      [DSLD_SEARCH, ok(FIXTURES.dsldSearchOn)],
      [`${DSLD_LABEL}289172`, ok(FIXTURES.dsldLabel289172)],
      [`${DSLD_LABEL}41065`, ok(FIXTURES.dsldLabel41065)],
    ]);
    const { body } = await get('/v1/products/748927028669', d);
    expect(body).toMatchObject({
      status: 'found',
      product: { code: '0748927028669', proteinG: 24, kcal: 120, source: 'dsld' },
      source: { id: 'dsld', url: 'https://dsld.od.nih.gov/label/41065', attribution: null },
    });
    expect(calls.some((c) => c.url.includes(OFF))).toBe(false);
  });

  it('answers 400 for a barcode that is not valid percent-encoding', async () => {
    const { res, body } = await get('/v1/products/%E0%A4%A', deps([]).deps);
    expect(res.status).toBe(400);
    expect(body).toMatchObject({ status: 'bad-barcode' });
  });

  describe('per-connection lookup limit', () => {
    const limiter = (success: boolean) => {
      const keys: string[] = [];
      return { keys, limit: async ({ key }: { key: string }) => (keys.push(key), { success }) } as unknown as RateLimit & { keys: string[] };
    };

    it('lets a lookup through while the connection is under its limit', async () => {
      const l = limiter(true);
      const { deps: d } = deps([...EVERYWHERE_MISSING, [OFF, ok(FIXTURES.offBarebells)]], { LOOKUP_LIMITER: l });
      const { res } = await get('/v1/products/0850000429093', d, { 'cf-connecting-ip': '198.51.100.20' });
      expect(res.status).toBe(200);
      expect(l.keys).toEqual(['198.51.100.20']);
    });

    it('says busy over the limit, before any cache or upstream work', async () => {
      const { deps: d, calls } = deps(offRoutesForLimit, { LOOKUP_LIMITER: limiter(false) });
      const { res, body } = await get('/v1/products/0850000429093', d);
      expect(res.status).toBe(429);
      expect(body).toEqual({ status: 'busy', retryAfter: 60, reason: 'visitor' });
      expect(res.headers.get('retry-after')).toBe('60');
      expect(calls).toHaveLength(0);
      expect(await count('off_products')).toBe(0);
      expect(await count('upstream_reads')).toBe(0);
    });
  });

  describe('Open Food Facts', () => {
    const offRoutes: [string, Answer][] = [...EVERYWHERE_MISSING, [OFF, ok(FIXTURES.offBarebells)]];

    it('is asked last, with the app’s User-Agent, and every answer carries its attribution', async () => {
      const { deps: d, calls } = deps(offRoutes);
      const { body } = await get('/v1/products/0850000429093', d);
      expect(body).toMatchObject({
        status: 'found',
        product: { code: '0850000429093', brand: 'Barebells', proteinG: 20, source: 'off' },
        source: { id: 'off', attribution: OFF_ATTRIBUTION, url: 'https://world.openfoodfacts.org/product/0850000429093' },
      });
      expect(calls.map((c) => c.url.split('?')[0].split('/')[2])).toEqual(['api.nal.usda.gov', 'api.nal.usda.gov', 'api.ods.od.nih.gov', 'world.openfoodfacts.org']);
      expect(calls[3].headers.get('user-agent')).toBe((env as unknown as Env).OFF_USER_AGENT);
    });

    it('is stored exactly as fetched, in its own table only', async () => {
      await get('/v1/products/0850000429093', deps(offRoutes).deps);
      const row = await db().prepare('SELECT http_status, body, fetched_at FROM off_products WHERE code = ?1').bind('0850000429093').first();
      expect(row).toEqual({ http_status: 200, body: JSON.stringify(FIXTURES.offBarebells), fetched_at: NOW });
      expect(await count('usda_products')).toBe(0);
      expect(await count('dsld_labels')).toBe(0);
    });

    it('is read again from its table, with its attribution, without another request', async () => {
      await get('/v1/products/0850000429093', deps(offRoutes).deps);
      const again = deps([]);
      const { body } = await get('/v1/products/0850000429093', again.deps);
      expect(body?.source.attribution).toBe(OFF_ATTRIBUTION);
      expect(again.calls).toEqual([]);
    });

    it('says not found when no source has the barcode', async () => {
      const { res, body } = await get('/v1/products/0089999417303', deps([...EVERYWHERE_MISSING, [OFF, { status: 404, body: FIXTURES.offMissing }]]).deps);
      expect(res.status).toBe(404);
      expect(body).toEqual({ status: 'not-found', code: '0089999417303' });
    });

    it('shares 15 reads a minute among every user, then says when to try again', async () => {
      const stmt = db().prepare('INSERT INTO upstream_reads (source, at) VALUES (?1, ?2)');
      await db().batch(Array.from({ length: 15 }, (_, i) => stmt.bind('off', NOW - 42_000 + i)));
      const { deps: d, calls } = deps(offRoutes);
      const { res, body } = await get('/v1/products/0850000429093', d);
      expect(res.status).toBe(429);
      expect(body).toEqual({ status: 'busy', retryAfter: 18 });
      expect(res.headers.get('retry-after')).toBe('18');
      expect(calls.some((c) => c.url.includes(OFF))).toBe(false);
    });

    it('is not asked at all when its reads are set to 0', async () => {
      const { deps: d, calls } = deps(offRoutes, { OFF_READS_PER_MINUTE: '0' });
      const { res, body } = await get('/v1/products/0850000429093', d);
      expect(res.status).toBe(429);
      expect(body).toEqual({ status: 'busy', retryAfter: 60 });
      expect(calls.some((c) => c.url.includes(OFF))).toBe(false);
    });

    it('reads its limit as a whole number, falling back to 15', () => {
      expect([readsPerMinute('15'), readsPerMinute('0'), readsPerMinute('4')]).toEqual([15, 0, 4]);
      expect([readsPerMinute(undefined), readsPerMinute(''), readsPerMinute('fast'), readsPerMinute('-1'), readsPerMinute('2.5')]).toEqual([15, 15, 15, 15, 15]);
    });

    it('does not spend the budget on a product it already holds', async () => {
      await get('/v1/products/0850000429093', deps(offRoutes).deps);
      const stmt = db().prepare('INSERT INTO upstream_reads (source, at) VALUES (?1, ?2)');
      await db().batch(Array.from({ length: 15 }, (_, i) => stmt.bind('off', NOW + i)));
      const { res } = await get('/v1/products/0850000429093', deps([]).deps);
      expect(res.status).toBe(200);
    });
  });

  it('says the lookup failed, not "not found", when a source is down', async () => {
    const { res, body } = await get('/v1/products/0089999417303', deps([[USDA, { status: 500, body: {} }], [DSLD_SEARCH, ok(FIXTURES.dsldEmpty)], [OFF, { status: 404, body: FIXTURES.offMissing }]]).deps);
    expect(res.status).toBe(502);
    expect(body).toEqual({ status: 'upstream-error' });
  });

  it('treats a network failure the same way', async () => {
    const { res } = await get('/v1/products/0089999417303', deps([[USDA, 'network-error'], [DSLD_SEARCH, 'network-error'], [OFF, 'network-error']]).deps);
    expect(res.status).toBe(502);
  });

  it('remembers a miss for a week, so a barcode no one has does not cost three calls a scan', async () => {
    const routes: [string, Answer][] = [...EVERYWHERE_MISSING, [OFF, { status: 404, body: FIXTURES.offMissing }]];
    await get('/v1/products/0089999417303', deps(routes).deps);
    const again = deps(routes, {}, NOW + 60_000);
    await get('/v1/products/0089999417303', again.deps);
    expect(again.calls).toEqual([]);
  });
});

describe('the shared read budget', () => {
  it('never lets more than the limit through, even all at once', async () => {
    const results = await Promise.all(Array.from({ length: 25 }, () => takeRead(db(), 'off', 15, NOW)));
    expect(results.filter((r) => r.ok)).toHaveLength(15);
    expect(results.find((r) => !r.ok)).toEqual({ ok: false, retryAfterSeconds: 60 });
  });

  it('frees a read once it is a minute old', async () => {
    for (let i = 0; i < 15; i++) await takeRead(db(), 'off', 15, NOW);
    expect((await takeRead(db(), 'off', 15, NOW + 59_999)).ok).toBe(false);
    expect((await takeRead(db(), 'off', 15, NOW + 60_000)).ok).toBe(true);
  });
});

describe('POST /v1/reports', () => {
  // The rate limiter counts per connection and outlives a test: give each test its own.
  let lastIp = 0;
  const post = (body: unknown, d: Deps, ip = `203.0.113.${++lastIp}`) =>
    handle(
      new Request('https://api.test/v1/reports', {
        method: 'POST',
        headers: { 'content-type': 'application/json', 'cf-connecting-ip': ip },
        body: typeof body === 'string' ? body : JSON.stringify(body),
      }),
      d,
    );
  const report = {
    barcode: '850000429093',
    reason: 'wrong-data',
    details: 'Label says 3 g saturated fat, not 4. Write me at someone@example.com or 555 123 4567.',
    appVersion: '0.2.0',
    rulesVersion: '1.0.0',
  };

  it('stores the report with no contact details and nothing else about the sender', async () => {
    const res = await post(report, deps([]).deps);
    expect(res.status).toBe(201);
    const row = await db().prepare('SELECT * FROM reports').first();
    expect(row).toEqual({
      id: 1,
      created_at: NOW,
      barcode: '0850000429093',
      reason: 'wrong-data',
      details: 'Label says 3 g saturated fat, not 4. Write me at [removed] or [removed].',
      app_version: '0.2.0',
      rules_version: '1.0.0',
    });
  });

  it.each([
    [{ ...report, barcode: 'abc' }, 'barcode'],
    [{ ...report, reason: 'spam' }, 'reason'],
    [{ ...report, details: 'x'.repeat(501) }, 'details'],
    [{ ...report, appVersion: 'latest' }, 'appVersion'],
    [{ ...report, rulesVersion: undefined }, 'rulesVersion'],
    ['not json', 'body'],
  ])('refuses a bad report (%#)', async (body, field) => {
    const res = await post(body, deps([]).deps);
    expect(res.status).toBe(400);
    expect(await res.json()).toEqual({ status: 'bad-report', field });
    expect(await count('reports')).toBe(0);
  });

  it('allows 5 reports a minute from one connection', async () => {
    const statuses: number[] = [];
    for (let i = 0; i < 6; i++) statuses.push((await post(report, deps([]).deps, '198.51.100.9')).status);
    expect(statuses).toEqual([201, 201, 201, 201, 201, 429]);
  });
});
