/**
 * GET /v1/products/:barcode when USDA or DSLD does not answer: a rate limit, a server error or a
 * timeout. A lower source never stands in for one that might have the product, so a barcode's
 * source, and its scores, never depend on an upstream's load.
 */
import { env } from 'cloudflare:test';
import { beforeEach, describe, expect, it } from 'vitest';
import type { Deps, Env } from '../src/env';
import { handle } from '../src/index';
import { DSLD_LABEL, DSLD_SEARCH, FAILURES, FIXTURES, OFF, ok, OVER_RATE_LIMIT, upstream, USDA, type Answer } from './upstream';

const NOW = Date.UTC(2026, 11, 6, 12, 0, 0);
const DAY = 24 * 3600 * 1000;

/** In USDA (the recorded search) and, in these tests, in Open Food Facts too. */
const PURE_PROTEIN = '0749826579481';
/** In DSLD only (the recorded search and labels). */
const ON_WHEY = '0748927028669';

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
const count = async (table: string) => (await db().prepare(`SELECT COUNT(*) AS n FROM ${table}`).first<{ n: number }>())!.n;
const hosts = (calls: { url: string }[]) => calls.map((c) => new URL(c.url).hostname);

beforeEach(async () => {
  const tables = ['usda_branded', 'usda_products', 'dsld_labels', 'off_products', 'source_misses', 'upstream_reads'];
  await db().batch(tables.map((t) => db().prepare(`DELETE FROM ${t}`)));
});

const OFF_HAS_IT: [string, Answer] = [OFF, ok(FIXTURES.offBarebells)];
const OFF_LACKS_IT: [string, Answer] = [OFF, { status: 404, body: FIXTURES.offMissing }];
const DSLD_LACKS_IT: [string, Answer] = [DSLD_SEARCH, ok(FIXTURES.dsldEmpty)];
const DSLD_HAS_IT: [string, Answer][] = [
  [DSLD_SEARCH, ok(FIXTURES.dsldSearchOn)],
  [`${DSLD_LABEL}289172`, ok(FIXTURES.dsldLabel289172)],
  [`${DSLD_LABEL}41065`, ok(FIXTURES.dsldLabel41065)],
];

/** The recorded USDA search with Pure Protein's calories removed, so it reads as incomplete. */
const USDA_INCOMPLETE = {
  ...FIXTURES.usdaPureProtein,
  foods: FIXTURES.usdaPureProtein.foods.map((f) => ({ ...f, foodNutrients: f.foodNutrients.filter((n) => n.nutrientId !== 1008) })),
};

describe.each(FAILURES)('when USDA does not answer (%s)', (_name, failure) => {
  it.each([
    ['has the barcode', OFF_HAS_IT],
    ['lacks the barcode', OFF_LACKS_IT],
  ])('says the lookup failed, without asking Open Food Facts, when DSLD lacks it and Open Food Facts %s', async (_off, offRoute) => {
    const { deps: d, calls } = deps([[USDA, failure], DSLD_LACKS_IT, offRoute]);
    const { res, body } = await get(PURE_PROTEIN, d);
    expect(res.status).toBe(502);
    expect(body).toEqual({ status: 'upstream-error' });
    expect(hosts(calls)).toEqual(['api.nal.usda.gov', 'api.ods.od.nih.gov']);
    expect(await count('off_products')).toBe(0);
    expect(await count('upstream_reads')).toBe(0);
  });

  it('serves DSLD’s product when DSLD has it', async () => {
    const { deps: d, calls } = deps([[USDA, failure], ...DSLD_HAS_IT, OFF_HAS_IT]);
    const { res, body } = await get(ON_WHEY, d);
    expect(res.status).toBe(200);
    expect(body).toMatchObject({ status: 'found', source: { id: 'dsld' } });
    expect(hosts(calls)).not.toContain('world.openfoodfacts.org');
  });

  it('records no miss, so the next lookup asks USDA again', async () => {
    await get(PURE_PROTEIN, deps([[USDA, failure], DSLD_LACKS_IT]).deps);
    expect((await db().prepare("SELECT COUNT(*) AS n FROM source_misses WHERE source = 'usda'").first<{ n: number }>())!.n).toBe(0);
    const again = deps([[USDA, ok(FIXTURES.usdaPureProtein)]], NOW + 60_000);
    expect((await get(PURE_PROTEIN, again.deps)).body.source.id).toBe('usda');
  });

  it('serves the USDA copy it holds, however old', async () => {
    await get(PURE_PROTEIN, deps([[USDA, ok(FIXTURES.usdaPureProtein)]]).deps);
    const later = deps([[USDA, failure], DSLD_LACKS_IT, OFF_HAS_IT], NOW + 90 * DAY);
    const { res, body } = await get(PURE_PROTEIN, later.deps);
    expect(res.status).toBe(200);
    expect(body).toMatchObject({ status: 'found', source: { id: 'usda', fetchedAt: new Date(NOW).toISOString() }, scores: { gains: 91, clean: 90 } });
    expect(hosts(later.calls)).toEqual(['api.nal.usda.gov']);
  });

  it('keeps USDA’s last answer that it lacks the barcode, so Open Food Facts still answers', async () => {
    await get(PURE_PROTEIN, deps([[USDA, ok(FIXTURES.usdaEmpty)], DSLD_LACKS_IT, OFF_HAS_IT]).deps);
    const later = deps([[USDA, failure], DSLD_LACKS_IT, OFF_HAS_IT], NOW + 10 * DAY);
    const { body } = await get(PURE_PROTEIN, later.deps);
    expect(body).toMatchObject({ status: 'found', source: { id: 'off' } });
  });

  it('serves the newer of a stored copy and a later miss', async () => {
    await get(PURE_PROTEIN, deps([[USDA, ok(FIXTURES.usdaPureProtein)]]).deps);
    // A month on, USDA no longer has it.
    await get(PURE_PROTEIN, deps([[USDA, ok(FIXTURES.usdaEmpty)], DSLD_LACKS_IT, OFF_LACKS_IT], NOW + 31 * DAY).deps);
    const later = deps([[USDA, failure], DSLD_LACKS_IT, OFF_LACKS_IT], NOW + 40 * DAY);
    const { res } = await get(PURE_PROTEIN, later.deps);
    expect(res.status).toBe(404);
  });
});

describe.each(FAILURES)('when DSLD does not answer (%s)', (_name, failure) => {
  it.each([
    ['has the barcode', OFF_HAS_IT],
    ['lacks the barcode', OFF_LACKS_IT],
  ])('says the lookup failed, without asking Open Food Facts, when Open Food Facts %s', async (_off, offRoute) => {
    const { deps: d, calls } = deps([[USDA, ok(FIXTURES.usdaEmpty)], [DSLD_SEARCH, failure], offRoute]);
    const { res, body } = await get(ON_WHEY, d);
    expect(res.status).toBe(502);
    expect(body).toEqual({ status: 'upstream-error' });
    expect(hosts(calls)).toEqual(['api.nal.usda.gov', 'api.nal.usda.gov', 'api.ods.od.nih.gov']);
    expect(await count('source_misses')).toBe(1); // USDA's miss, not DSLD's
  });

  it('says the lookup failed when a label read fails after the search', async () => {
    const { res } = await get(ON_WHEY, deps([[USDA, ok(FIXTURES.usdaEmpty)], [DSLD_SEARCH, ok(FIXTURES.dsldSearchOn)], [DSLD_LABEL, failure], OFF_HAS_IT]).deps);
    expect(res.status).toBe(502);
  });

  it('says the lookup failed rather than serve USDA’s incomplete record, which a DSLD label would replace', async () => {
    const { res, body } = await get(PURE_PROTEIN, deps([[USDA, ok(USDA_INCOMPLETE)], [DSLD_SEARCH, failure], OFF_HAS_IT]).deps);
    expect(res.status).toBe(502);
    expect(body).toEqual({ status: 'upstream-error' });
  });

  it('serves the DSLD copy it holds, however old', async () => {
    await get(ON_WHEY, deps([[USDA, ok(FIXTURES.usdaEmpty)], ...DSLD_HAS_IT]).deps);
    const later = deps([[USDA, ok(FIXTURES.usdaEmpty)], [DSLD_SEARCH, failure], OFF_HAS_IT], NOW + 90 * DAY);
    const { body } = await get(ON_WHEY, later.deps);
    expect(body).toMatchObject({ status: 'found', source: { id: 'dsld', url: 'https://dsld.od.nih.gov/label/41065' } });
    expect(hosts(later.calls)).toEqual(['api.nal.usda.gov', 'api.nal.usda.gov', 'api.ods.od.nih.gov']);
  });
});

describe('a barcode’s source never changes because an upstream did not answer', () => {
  type Case = { name: string; code: string; source: string; answering: [string, Answer][]; failing: (f: Answer) => [string, Answer][] };
  const cases: Case[] = [
    { name: 'USDA', code: PURE_PROTEIN, source: 'usda', answering: [[USDA, ok(FIXTURES.usdaPureProtein)]], failing: (f) => [[USDA, f], DSLD_LACKS_IT] },
    {
      name: 'DSLD',
      code: ON_WHEY,
      source: 'dsld',
      answering: [[USDA, ok(FIXTURES.usdaEmpty)], ...DSLD_HAS_IT],
      failing: (f) => [
        [USDA, ok(FIXTURES.usdaEmpty)],
        [DSLD_SEARCH, f],
      ],
    },
  ];
  it.each(cases)('for a product in $name, with Open Food Facts always answering', async ({ code, source, answering, failing }) => {
    // Day 0: the source fails before it ever answered. Day 1: it answers. Then, each time its copy
    // is out of date, it fails in every way it can.
    const timeline: { day: number; routes: [string, Answer][] }[] = [
      { day: 0, routes: failing(OVER_RATE_LIMIT) },
      { day: 1, routes: answering },
      ...FAILURES.map(([, f], i) => ({ day: 40 + i * 40, routes: failing(f) })),
    ];
    const seen: string[] = [];
    for (const { day, routes } of timeline) {
      const { body } = await get(code, deps([...routes, OFF_HAS_IT], NOW + day * DAY).deps);
      seen.push(body.status === 'found' ? `${body.source.id} ${body.scores.gains}/${body.scores.clean}` : body.status);
    }
    const scored = seen.filter((s) => s !== 'upstream-error');
    expect(seen[0]).toBe('upstream-error');
    expect(scored).toHaveLength(timeline.length - 1);
    expect(new Set(scored).size).toBe(1);
    expect(scored[0]).toMatch(new RegExp(`^${source} `));
  });
});
