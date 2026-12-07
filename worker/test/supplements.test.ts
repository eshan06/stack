import { env } from 'cloudflare:test';
import { beforeEach, describe, expect, it } from 'vitest';
import dsldLabel335107 from '../../src/core/__fixtures__/upstream/dsld-label-335107.json';
import dsldSearchC4 from '../../src/core/__fixtures__/upstream/dsld-search-842595133387.json';
import type { LabelDraft } from '../../src/core/labelDraft';
import { DRAFT_JSON_SCHEMA } from '../../src/core/labelDraft';
import type { Deps, Env } from '../src/env';
import { handle } from '../src/index';
import { openAiReader, type LabelReader, type ReadOutcome } from '../src/labelReader';
import openAiRead from './fixtures/openai-label-read.json';
import { DSLD_LABEL, DSLD_SEARCH, FAILURES, FIXTURES, ok, upstream, type Answer } from './upstream';

const NOW = Date.UTC(2026, 11, 6, 12, 0, 0);
const C4 = '0842595133387';

function deps(routes: [string, Answer][], extra: Partial<Deps> = {}, overrides: Partial<Env> = {}) {
  const up = upstream(routes);
  // Rate limits are tested on their own below; elsewhere they are off.
  const base = { ...(env as unknown as Env), LABEL_LIMITER: undefined, REPORT_LIMITER: undefined, LOOKUP_LIMITER: undefined, SUBMITTER_SECRET: 'test-secret' };
  const d: Deps = { env: { ...base, ...overrides }, fetch: up.fetch, now: () => NOW, ...extra };
  return { deps: d, calls: up.calls };
}

async function call(path: string, d: Deps, init: RequestInit = {}) {
  const res = await handle(new Request(`https://api.test${path}`, init), d);
  const text = await res.text();
  return { res, body: text ? (JSON.parse(text) as Record<string, any>) : null };
}

const post = (path: string, body: unknown, d: Deps, ip = '203.0.113.1') =>
  call(path, d, { method: 'POST', body: JSON.stringify(body), headers: { 'content-type': 'application/json', 'cf-connecting-ip': ip } });

const db = () => (env as unknown as Env).DB;

beforeEach(async () => {
  const tables = ['dsld_supplements', 'contributed_submissions', 'source_misses', 'dsld_labels'];
  await db().batch(tables.map((t) => db().prepare(`DELETE FROM ${t}`)));
});

const DRAFT: LabelDraft = {
  name: 'Ridgeline Pre Shift',
  brand: 'Ridgeline',
  servingLabel: '1 scoop (10 g)',
  servingG: 10,
  rows: [
    { name: 'Caffeine Anhydrous', amount: 200, unit: 'mg', blend: false, members: [] },
    { name: 'Focus Matrix', amount: 500, unit: 'mg', blend: true, members: [{ name: 'Octodrine', amount: 75, unit: 'mg' }] },
  ],
  otherIngredients: 'Citric acid, sucralose. Questions? write to someone@example.com',
  statements: ['Third party tested'],
  unsure: [{ field: 'rows.0.amount', note: 'Hard to read. 200 or 280?' }],
};

describe('GET /v1/supplements/:barcode', () => {
  it('reads a DSLD label as Supplement Facts and caches it in its own table', async () => {
    const { deps: d, calls } = deps([
      [DSLD_SEARCH, ok(dsldSearchC4)],
      [DSLD_LABEL, ok(dsldLabel335107)],
    ]);
    const { res, body } = await call(`/v1/supplements/${C4}`, d);
    expect(res.status).toBe(200);
    expect(body?.status).toBe('found');
    expect(body?.source).toMatchObject({ id: 'dsld', url: 'https://dsld.od.nih.gov/label/335107', license: 'Public domain (CC0 1.0)' });
    expect(body?.label).toMatchObject({ code: C4, brand: 'Cellucor', servingWord: 'scoop', source: { kind: 'dsld', id: 335107 } });
    expect(body?.label.rows.length).toBeGreaterThan(0);
    expect(calls).toHaveLength(2);

    // The second lookup answers from D1, with no upstream call.
    const again = deps([]);
    expect((await call(`/v1/supplements/${C4}`, again.deps)).body?.status).toBe('found');
    expect(again.calls).toHaveLength(0);
    // Food mode's DSLD table is not touched.
    expect((await db().prepare('SELECT COUNT(*) AS n FROM dsld_labels').first<{ n: number }>())!.n).toBe(0);
  });

  it('caches the label as DSLD gives it and reads it on each lookup', async () => {
    const first = await call(`/v1/supplements/${C4}`, deps([[DSLD_SEARCH, ok(dsldSearchC4)], [DSLD_LABEL, ok(dsldLabel335107)]]).deps);
    const row = await db().prepare('SELECT dsld_id, label_json FROM dsld_supplements').first<{ dsld_id: number; label_json: string }>();
    expect(row?.dsld_id).toBe(335107);
    expect(JSON.parse(row!.label_json)).toMatchObject({ id: 335107, ingredientRows: expect.any(Array) });
    const again = await call(`/v1/supplements/${C4}`, deps([]).deps);
    expect(again.body?.label).toEqual(first.body?.label);
  });

  it('fetches again over a copy stored already read', async () => {
    await db()
      .prepare('INSERT INTO dsld_supplements (gtin, dsld_id, label_json, fetched_at) VALUES (?1, 335107, ?2, ?3)')
      .bind(C4, JSON.stringify({ code: C4, name: 'Old copy', rows: [] }), NOW)
      .run();
    const { deps: d, calls } = deps([
      [DSLD_SEARCH, ok(dsldSearchC4)],
      [DSLD_LABEL, ok(dsldLabel335107)],
    ]);
    const { body } = await call(`/v1/supplements/${C4}`, d);
    expect(body?.label.rows.length).toBeGreaterThan(0);
    expect(calls).toHaveLength(2);
  });

  it('says not found when DSLD and contributed labels have nothing', async () => {
    const { res, body } = await call(`/v1/supplements/${C4}`, deps([[DSLD_SEARCH, ok(FIXTURES.dsldEmpty)]]).deps);
    expect(res.status).toBe(404);
    expect(body).toEqual({ status: 'not-found', code: C4 });
  });

  it('says upstream error, not "not found", when DSLD does not answer', async () => {
    const { res, body } = await call(`/v1/supplements/${C4}`, deps([[DSLD_SEARCH, 'network-error']]).deps);
    expect(res.status).toBe(502);
    expect(body).toEqual({ status: 'upstream-error' });
  });

  it.each(FAILURES)('serves the DSLD label it holds, however old, when DSLD does not answer (%s)', async (_name, failure) => {
    await call(`/v1/supplements/${C4}`, deps([[DSLD_SEARCH, ok(dsldSearchC4)], [DSLD_LABEL, ok(dsldLabel335107)]]).deps);
    const later = deps([[DSLD_SEARCH, failure]], { now: () => NOW + 90 * 24 * 3600 * 1000 });
    const { body } = await call(`/v1/supplements/${C4}`, later.deps);
    expect(body).toMatchObject({ status: 'found', source: { id: 'dsld', fetchedAt: new Date(NOW).toISOString() } });
    expect(later.calls).toHaveLength(1);
  });

  it('rejects a bad barcode', async () => {
    expect((await call('/v1/supplements/12345', deps([]).deps)).res.status).toBe(400);
  });
});

const BARCODE = '0841234500665';
const LABEL = { barcode: BARCODE, draft: DRAFT, appVersion: '0.3.0' };
const lookup = async () => (await call(`/v1/supplements/${BARCODE}`, deps([[DSLD_SEARCH, ok(FIXTURES.dsldEmpty)]]).deps)).body;
const withCaffeine = (mg: number): LabelDraft => ({
  ...DRAFT,
  rows: [{ name: 'Caffeine Anhydrous', amount: mg, unit: 'mg', blend: false, members: [] }, DRAFT.rows[1]],
});
const withoutStimulant = (draft: LabelDraft): LabelDraft => ({ ...draft, rows: [draft.rows[0]] });

describe('POST /v1/labels and the lookup after it', () => {
  it('stores a submission with the date, no address and no contact details, and does not serve it yet', async () => {
    const { res, body } = await post('/v1/labels', { ...LABEL, barcode: '8 41234 50066 5' }, deps([]).deps, '198.51.100.7');
    expect(res.status).toBe(201);
    expect(body).toEqual({ status: 'saved' });
    const row = await db().prepare('SELECT * FROM contributed_submissions').first<Record<string, string>>();
    expect(row).toMatchObject({ gtin: BARCODE, confirmed_on: '2026-12-06', app_version: '0.3.0' });
    expect(Object.keys(row!).sort()).toEqual(['app_version', 'confirmed_on', 'draft_json', 'gtin', 'id', 'submitter']);
    expect(JSON.stringify(row)).not.toContain('198.51.100.7');
    expect(row!.submitter).toMatch(/^[0-9a-f]{64}$/);
    const saved = JSON.parse(row!.draft_json) as LabelDraft;
    expect(saved.otherIngredients).toBe('Citric acid, sucralose. Questions? write to [removed]');
    expect(saved.unsure).toEqual([]);

    expect((await lookup())?.status).toBe('not-found');
  });

  it('removes contact details from the serving and from units too', async () => {
    const draft: LabelDraft = {
      ...DRAFT,
      servingLabel: '1 scoop, call 555 123 4567',
      rows: [{ name: 'Caffeine', amount: 200, unit: 'mg a@b.co', blend: false, members: [{ name: 'x', amount: 1, unit: 'mg a@b.co' }] }],
    };
    await post('/v1/labels', { ...LABEL, draft }, deps([]).deps);
    const row = await db().prepare('SELECT draft_json FROM contributed_submissions').first<{ draft_json: string }>();
    const saved = JSON.parse(row!.draft_json) as LabelDraft;
    expect(saved.servingLabel).toBe('1 scoop, call [removed]');
    expect(saved.rows[0].unit).toBe('mg [removed]');
    expect(saved.rows[0].members[0].unit).toBe('mg [removed]');
  });

  it('serves nothing for two submissions from the same submitter', async () => {
    const d = deps([]).deps;
    await post('/v1/labels', LABEL, d, '198.51.100.1');
    await post('/v1/labels', LABEL, d, '198.51.100.1');
    expect((await lookup())?.status).toBe('not-found');
  });

  it('serves the label once two separate submitters agree, as a label photo with its date', async () => {
    const d = deps([]).deps;
    await post('/v1/labels', LABEL, d, '198.51.100.1');
    await post('/v1/labels', LABEL, d, '198.51.100.2');
    const found = await lookup();
    expect(found?.status).toBe('found');
    expect(found?.source).toMatchObject({ id: 'label-photo', url: null });
    expect(found?.label.source).toEqual({ kind: 'label-photo', date: '2026-12-06' });
    expect(found?.label.rows[1].members[0]).toMatchObject({ name: 'Octodrine', amount: 75, unit: 'mg' });
  });

  it.each(FAILURES)('never serves a label photo in place of DSLD when DSLD does not answer (%s)', async (_name, failure) => {
    const d = deps([]).deps;
    await post('/v1/labels', LABEL, d, '198.51.100.1');
    await post('/v1/labels', LABEL, d, '198.51.100.2');
    const { res, body } = await call(`/v1/supplements/${BARCODE}`, deps([[DSLD_SEARCH, failure]]).deps);
    expect(res.status).toBe(502);
    expect(body).toEqual({ status: 'upstream-error' });
    // Once DSLD answers that it lacks the barcode, the label photo is served.
    expect((await lookup())?.source.id).toBe('label-photo');
  });

  it('serves nothing when two submitters disagree on caffeine or on banned stimulants', async () => {
    const d = deps([]).deps;
    await post('/v1/labels', { ...LABEL, draft: withCaffeine(200) }, d, '198.51.100.1');
    await post('/v1/labels', { ...LABEL, draft: withCaffeine(100) }, d, '198.51.100.2');
    expect((await lookup())?.status).toBe('not-found');
    await post('/v1/labels', { ...LABEL, draft: withoutStimulant(withCaffeine(200)) }, d, '198.51.100.3');
    expect((await lookup())?.status).toBe('not-found');
  });

  it('shows the latest agreeing pair, so a later pair replaces a wrong one', async () => {
    const d = deps([]).deps;
    await post('/v1/labels', { ...LABEL, draft: { ...withCaffeine(20), name: 'Wrong' } }, d, '198.51.100.1');
    await post('/v1/labels', { ...LABEL, draft: { ...withCaffeine(20), name: 'Wrong' } }, d, '198.51.100.2');
    expect((await lookup())?.label.name).toBe('Wrong');
    await post('/v1/labels', { ...LABEL, draft: { ...withCaffeine(200), name: 'Right' } }, d, '198.51.100.3');
    expect((await lookup())?.label.name).toBe('Wrong');
    await post('/v1/labels', { ...LABEL, draft: { ...withCaffeine(200), name: 'Right' } }, d, '198.51.100.4');
    expect((await lookup())?.label.name).toBe('Right');
  });

  it('keeps only the latest 20 submissions for a barcode', async () => {
    const d = deps([]).deps;
    for (let i = 0; i < 23; i++) await post('/v1/labels', LABEL, d, `198.51.100.${i}`);
    const count = await db().prepare('SELECT COUNT(*) AS n FROM contributed_submissions').first<{ n: number }>();
    expect(count?.n).toBe(20);
  });

  it('answers 503 and stores nothing where no submitter secret is set', async () => {
    const { deps: d } = deps([], {}, { SUBMITTER_SECRET: undefined });
    expect((await post('/v1/labels', LABEL, d)).res.status).toBe(503);
    const count = await db().prepare('SELECT COUNT(*) AS n FROM contributed_submissions').first<{ n: number }>();
    expect(count?.n).toBe(0);
  });

  it('refuses a malformed or empty label', async () => {
    const d = deps([]).deps;
    expect((await post('/v1/labels', { ...LABEL, barcode: 'nope' }, d)).body).toEqual({ status: 'bad-label', field: 'barcode' });
    expect((await post('/v1/labels', { ...LABEL, draft: { ...DRAFT, rows: [] } }, d)).res.status).toBe(400);
    expect((await post('/v1/labels', { ...LABEL, draft: { ...DRAFT, rows: 'x' } }, d)).res.status).toBe(400);
    expect((await post('/v1/labels', { ...LABEL, appVersion: 'x' }, d)).res.status).toBe(400);
  });
});

function fakeReader(outcome: ReadOutcome): LabelReader & { seen: { panel: string; ingredients: string }[] } {
  const seen: { panel: string; ingredients: string }[] = [];
  return { seen, read: async (text) => (seen.push(text), outcome) };
}

describe('POST /v1/label-text', () => {
  const TEXT = { panel: 'Supplement Facts Serving Size 1 Scoop (10 g) Caffeine 200 mg', ingredients: 'Other ingredients: citric acid' };

  it('answers with the draft the reader made', async () => {
    const reader = fakeReader({ kind: 'read', draft: DRAFT, usage: { inputTokens: 1, outputTokens: 1 } });
    const { res, body } = await post('/v1/label-text', TEXT, deps([], { reader }).deps);
    expect(res.status).toBe(200);
    expect(body).toEqual({ status: 'read', draft: DRAFT });
    expect(reader.seen).toEqual([TEXT]);
  });

  it('says unreadable for text that is not a label, and upstream error when the reader fails', async () => {
    const un = await post('/v1/label-text', TEXT, deps([], { reader: fakeReader({ kind: 'unreadable', usage: { inputTokens: 1, outputTokens: 1 } }) }).deps);
    expect([un.res.status, un.body]).toEqual([422, { status: 'unreadable' }]);
    const err = await post('/v1/label-text', TEXT, deps([], { reader: fakeReader({ kind: 'error', reason: 'x' }) }).deps);
    expect([err.res.status, err.body]).toEqual([502, { status: 'upstream-error' }]);
  });

  it('answers with the recorded label when the local Worker runs with LABEL_READER=fixture', async () => {
    const d = deps([], {}, { OPENAI_API_KEY: undefined, LABEL_READER: 'fixture' }).deps;
    const { res, body } = await post('/v1/label-text', TEXT, d);
    expect(res.status).toBe(200);
    expect(body?.draft.name).toBe('Northfield Daily Whey, Chocolate');
    const un = await post('/v1/label-text', { panel: 'a shopping list', ingredients: '' }, d);
    expect(un.res.status).toBe(422);
  });

  it('says the reader is unavailable when no key is set', async () => {
    const { res, body } = await post('/v1/label-text', TEXT, deps([], {}, { OPENAI_API_KEY: undefined }).deps);
    expect([res.status, body]).toEqual([503, { status: 'reader-unavailable' }]);
  });

  it('limits label reads per connection', async () => {
    let allowed = 2;
    const LABEL_LIMITER = { limit: async () => ({ success: allowed-- > 0 }) } as unknown as RateLimit;
    const d = deps([], { reader: fakeReader({ kind: 'read', draft: DRAFT, usage: { inputTokens: 1, outputTokens: 1 } }) }, { LABEL_LIMITER }).deps;
    const statuses = [];
    for (let i = 0; i < 3; i++) statuses.push((await post('/v1/label-text', TEXT, d)).res.status);
    expect(statuses).toEqual([200, 200, 429]);
  });

  it('refuses empty or oversized text', async () => {
    const d = deps([], { reader: fakeReader({ kind: 'error', reason: 'x' }) }).deps;
    expect((await post('/v1/label-text', { panel: ' ', ingredients: '' }, d)).res.status).toBe(400);
    expect((await post('/v1/label-text', { panel: 'x'.repeat(6001), ingredients: '' }, d)).res.status).toBe(400);
    expect((await post('/v1/label-text', { panel: 'x' }, d)).res.status).toBe(400);
  });
});

describe('the OpenAI reader', () => {
  const OPENAI = 'api.openai.com/v1/responses';

  it('asks for the draft schema strictly, without storing, and reads the answer', async () => {
    const up = upstream([[OPENAI, ok(openAiRead)]]);
    const reader = openAiReader({ apiKey: 'sk-test', model: 'gpt-6-luna', fetch: up.fetch });
    const out = await reader.read({ panel: 'Nutrition Facts ...', ingredients: 'Whey protein isolate ...' });
    expect(out.kind).toBe('read');
    if (out.kind !== 'read') return;
    expect(out.draft.name).toBe('Northfield Daily Whey, Chocolate');
    expect(out.draft.rows[2]).toMatchObject({ blend: true, members: [{ name: 'Protease', amount: null }, { name: 'Lactase', amount: null }] });
    expect(out.draft.unsure).toEqual([{ field: 'rows.1.amount', note: 'Hard to read. 25 or 23?' }]);
    expect(out.usage).toEqual({ inputTokens: 742, outputTokens: 251 });
    expect(up.calls[0].headers.get('authorization')).toBe('Bearer sk-test');
  });

  it('sends only text, with a strict JSON Schema and no storage', async () => {
    let sent: Record<string, any> = {};
    const reader = openAiReader({
      apiKey: 'sk-test',
      model: 'gpt-6-luna',
      fetch: async (_url, init) => {
        sent = JSON.parse(String(init?.body));
        return new Response(JSON.stringify(openAiRead), { status: 200 });
      },
    });
    await reader.read({ panel: 'P', ingredients: 'I' });
    expect(sent.model).toBe('gpt-6-luna');
    expect(sent.store).toBe(false);
    expect(sent.text.format).toEqual({ type: 'json_schema', name: 'supplement_label', strict: true, schema: JSON.parse(JSON.stringify(DRAFT_JSON_SCHEMA)) });
    expect(sent.input).toBe('FACTS PANEL:\nP\n\nINGREDIENT LIST:\nI');
  });

  it('treats a non-JSON, off-schema, failed or refused answer as an error', async () => {
    const answer = (text: string | null, extra: Record<string, unknown> = {}) => ({
      status: 'completed',
      output: [{ type: 'message', content: text === null ? [{ type: 'refusal', refusal: 'no' }] : [{ type: 'output_text', text }] }],
      ...extra,
    });
    const cases: [Answer, string][] = [
      [ok(answer('not json')), 'not-json'],
      [ok(answer(JSON.stringify({ name: 1 }))), 'schema name'],
      [ok(answer(null)), 'refusal'],
      [ok(answer('{}', { status: 'incomplete' })), 'response incomplete'],
      [{ status: 500, body: {} }, 'status 500'],
    ];
    for (const [a, reason] of cases) {
      const out = await openAiReader({ apiKey: 'k', model: 'm', fetch: upstream([[OPENAI, a]]).fetch }).read({ panel: 'p', ingredients: 'i' });
      expect(out).toEqual({ kind: 'error', reason });
    }
  });

  it('gives up on a read that hangs, as a timeout', async () => {
    const hang: typeof fetch = (_url, init) =>
      new Promise((_resolve, reject) => init?.signal?.addEventListener('abort', () => reject(init.signal?.reason)));
    const out = await openAiReader({ apiKey: 'k', model: 'm', fetch: hang, timeoutMs: 20 }).read({ panel: 'p', ingredients: 'i' });
    expect(out).toEqual({ kind: 'error', reason: 'timeout' });
  });

  it('says unreadable when the model finds no facts panel', async () => {
    const empty = { name: null, brand: null, servingLabel: null, servingG: null, rows: [], otherIngredients: null, statements: [], unsure: [{ field: 'label', note: 'Not a facts panel' }] };
    const a = ok({ status: 'completed', output: [{ type: 'message', content: [{ type: 'output_text', text: JSON.stringify(empty) }] }], usage: {} });
    const out = await openAiReader({ apiKey: 'k', model: 'm', fetch: upstream([[OPENAI, a]]).fetch }).read({ panel: 'p', ingredients: 'i' });
    expect(out.kind).toBe('unreadable');
  });
});
