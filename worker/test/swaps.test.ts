import { env } from 'cloudflare:test';
import { beforeEach, describe, expect, it } from 'vitest';
import dycardrol from '../../src/core/__fixtures__/supplements/dsld-210046.json';
import pulse from '../../src/core/__fixtures__/supplements/dsld-248750.json';
import { candidateFromDsld, candidateRow, CANDIDATES_SERVED, scoredWith, type Candidate } from '../../src/core/candidates';
import { parseCatalog, storeLink } from '../../src/core/catalog';
import type { DsldLabel } from '../../src/core/dsld';
import { candidateInserts } from '../src/candidateSql';
import { rescoreCandidates } from '../src/candidates';
import { CATALOG, CATALOG_BODY, CATALOG_ETAG } from '../src/catalog';
import type { Deps, Env } from '../src/env';
import { handle } from '../src/index';
import { RULES } from '../src/rules';

const db = () => (env as unknown as Env).DB;
const deps: Deps = { env: env as unknown as Env, fetch: () => Promise.reject(new Error('no network')), now: () => Date.UTC(2026, 11, 7) };

async function get(path: string, headers: HeadersInit = {}) {
  const res = await handle(new Request(`https://api.test${path}`, { headers }), deps);
  const text = await res.text();
  return { res, body: text ? (JSON.parse(text) as Record<string, any>) : null };
}

/** A dairy protein bar; `over` changes its label. */
function bar(code: string, over: Record<string, unknown> = {}, labelDate = '2024-05-01'): Candidate {
  return {
    code,
    brand: 'Brand',
    name: `Brand Bar ${code}`,
    serving: '1 bar (60 g)',
    category: 'bar',
    proteinForm: 'dairy',
    source: { kind: 'usda', fdcId: Number(code) },
    labelDate,
    label: { proteinG: 20, kcal: 200, addedSugarG: 1, satFatG: 1, sodiumMg: 100, sugarAlcoholG: 0, ingredients: 'Whey protein isolate, almonds', ...over },
  };
}

/** A real DSLD pre-workout label as a candidate, dated inside the 4-year window. */
function preworkout(label: DsldLabel, fullName?: string): Candidate {
  const out = candidateFromDsld({ ...label, entryDate: '2025-01-01', events: [], ...(fullName ? { fullName } : {}) }, CATALOG.rules, new Date(2026, 11, 7));
  if (!out.ok) throw new Error(`dsld-${label.id}: ${out.skip}`);
  return out.candidate;
}

async function load(candidates: Candidate[], rules = RULES) {
  const rows = candidates.map((c) => candidateRow(c, rules));
  await db().batch([
    db().prepare('DELETE FROM candidates'),
    db().prepare('DELETE FROM candidate_state'),
    ...candidateInserts(rows).map((sql) => db().prepare(sql)),
    db().prepare('INSERT INTO candidate_state (id, scored_with) VALUES (1, ?1)').bind(scoredWith(rules)),
  ]);
  return rows;
}

beforeEach(async () => {
  await db().batch([db().prepare('DELETE FROM candidates'), db().prepare('DELETE FROM candidate_state')]);
});

describe('GET /v1/catalog', () => {
  it('serves the checked catalog with an ETag, and answers 304 to a phone that has it', async () => {
    const { res, body } = await get('/v1/catalog');
    expect(res.status).toBe(200);
    expect(res.headers.get('etag')).toBe(CATALOG_ETAG);
    expect(parseCatalog(body).ok).toBe(true);
    expect(JSON.parse(CATALOG_BODY).products).toHaveLength(100);
    const again = await get('/v1/catalog', { 'if-none-match': CATALOG_ETAG });
    expect(again.res.status).toBe(304);
  });

  it('keeps every Buy link plain: no affiliate code and never Amazon', () => {
    for (const p of CATALOG.products) {
      const link = storeLink(p, CATALOG.programs);
      expect(link.paid).toBe(false);
      expect(link.url).toBe(p.store.url);
      expect(link.url).not.toMatch(/amazon\.|amzn\.|[?&](tag|ref|aff|affiliate|utm_[a-z]+|irclickid|clickid)=/i);
    }
  });
});

describe('GET /v1/candidates', () => {
  it('serves the candidates that could beat any Clean score: same kind, Clean at least 50 and Gains not lower, best first', async () => {
    const rows = await load([
      bar('1001'),
      bar('1002', { addedSugarG: 8 }),
      bar('1003', { addedSugarG: 30, satFatG: 12, ingredients: 'Whey protein isolate, sugar, palm oil, red 40, sucralose, maltitol' }),
      bar('1004', { proteinG: 10 }), // still a protein food (5 g per 100 kcal), with less Gains
      bar('1005', { ingredients: 'Pea protein, almonds' }),
    ]);
    const gains = (code: string) => rows.find((r) => r.code === code)!.gains!;
    const clean = (code: string) => rows.find((r) => r.code === code)!.clean!;
    expect(rows.find((r) => r.code === '1005')!.protein_form).toBe('plant');
    expect(clean('1003')).toBeLessThan(50);

    const threshold = gains('1001');
    const { res, body } = await get(`/v1/candidates/bar/dairy?gains=${threshold}`);
    expect(res.status).toBe(200);
    expect(res.headers.get('cache-control')).toBe('public, max-age=3600');
    expect(body!.rulesVersion).toBe(RULES.version);
    expect(body!.candidates.map((c: Candidate) => c.code)).toEqual(['1001', '1002']);
    // The counts cover every dairy bar, so the phone can say how many it checked.
    expect(body!.total).toBe(4);
    expect(body!.cleanCounts).toHaveLength(101);
    expect(body!.cleanCounts.reduce((a: number, b: number) => a + b, 0)).toBe(4);
    expect(body!.cleanCounts[clean('1003')]).toBeGreaterThanOrEqual(1);
    expect(body!.passSecond).toBe(['1001', '1002', '1003', '1004'].filter((c) => gains(c) >= threshold).length);
  });

  it('serves at most 200', async () => {
    await load(Array.from({ length: CANDIDATES_SERVED + 30 }, (_, i) => bar(String(2000 + i))));
    const { body } = await get('/v1/candidates/bar/dairy?gains=0');
    expect(body!.candidates).toHaveLength(CANDIDATES_SERVED);
    expect(body!.total).toBe(CANDIDATES_SERVED + 30);
  });

  it('serves pre-workouts that pass more safety checks, never one with a stimulant FDA has acted on', async () => {
    const good = preworkout(pulse as unknown as DsldLabel, 'Pulse Stim-Free Pre-Workout Fruit Punch');
    const banned = preworkout(dycardrol as unknown as DsldLabel); // DMHA, which FDA has acted on
    const rows = await load([good, banned]);
    expect(rows.find((r) => r.code === banned.code)!.banned_stimulant).toBe(1);
    const { body } = await get('/v1/candidates/preworkout?passed=0');
    expect(body!.candidates.map((c: Candidate) => c.code)).toEqual([good.code]);
    expect(body!.form).toBeNull();
  });

  it('refuses a kind or number it does not know', async () => {
    for (const path of [
      '/v1/candidates/bar/dairy',
      '/v1/candidates/bar/dairy?gains=-1',
      '/v1/candidates/bar/dairy?gains=101',
      '/v1/candidates/bar/meat?gains=10',
      '/v1/candidates/cookie/dairy?gains=10',
      '/v1/candidates/preworkout?gains=10',
      '/v1/candidates/preworkout/dairy?passed=1',
    ]) {
      const { res, body } = await get(path);
      expect([path, res.status, body!.status]).toEqual([path, 400, 'bad-candidate-query']);
    }
    const post = await handle(
      new Request('https://api.test/v1/candidates/bar/dairy?gains=1', { method: 'POST', headers: { 'content-type': 'application/json' }, body: '{}' }),
      deps,
    );
    expect(post.status).toBe(405);
  });
});

describe('scheduled re-scoring', () => {
  const older = { ...RULES, version: '1.1.9' };

  it('scores rows from older rules again, a batch at a time, then records the rules and stops', async () => {
    // Stored with the old rules and a wrong protein form, as a build before a rules change would leave them.
    await load([bar('4001'), bar('4002'), bar('4003', { ingredients: 'Pea protein, almonds' })], older);
    await db().prepare("UPDATE candidates SET protein_form = 'dairy', clean = 1 WHERE code = '4003'").run();

    expect(await rescoreCandidates(db(), RULES, 2)).toBe(2);
    expect((await db().prepare('SELECT scored_with FROM candidate_state').first<{ scored_with: string }>())!.scored_with).toBe(scoredWith(older));
    expect(await rescoreCandidates(db(), RULES, 2)).toBe(1);
    const state = await db().prepare('SELECT scored_with FROM candidate_state').first<{ scored_with: string }>();
    expect(state!.scored_with).toBe(scoredWith(RULES));
    expect(await rescoreCandidates(db(), RULES, 2)).toBe(0);

    const { results } = await db().prepare('SELECT code, protein_form, clean, scored_with FROM candidates ORDER BY code').all<Record<string, unknown>>();
    expect(results.every((r) => r.scored_with === scoredWith(RULES))).toBe(true);
    const pea = results.find((r) => r.code === '4003')!;
    expect(pea.protein_form).toBe('plant');
    expect(pea.clean).toBe(candidateRow(bar('4003', { ingredients: 'Pea protein, almonds' }), RULES).clean);
  });

  it('does nothing before a build is loaded', async () => {
    expect(await rescoreCandidates(db(), RULES)).toBe(0);
  });
});
