import { RULES } from '../../core/__fixtures__/rules';
import { API_URL, contributeLabel, fetchCandidates, fetchRules, LABEL_READ_TIMEOUT_MS, lookupProduct, readLabelText, sendReport } from '../api';

function response(status: number, body: unknown, headers: Record<string, string> = {}): Response {
  return {
    status,
    ok: status >= 200 && status < 300,
    json: async () => body,
    headers: new Headers(headers),
  } as Response;
}

const source = {
  id: 'usda',
  name: 'USDA FoodData Central',
  url: 'https://fdc.nal.usda.gov/food-details/2663833/nutrients',
  license: 'Public domain (CC0 1.0)',
  licenseUrl: 'https://creativecommons.org/publicdomain/zero/1.0/',
  attribution: null,
  fetchedAt: '2026-12-06T12:00:00.000Z',
};
const product = {
  code: '0850000429093',
  name: 'Caramel-Cashew Protein Bar',
  brand: 'Barebells',
  category: 'bar',
  servingLabel: '1 bar (55 g)',
  proteinG: 20,
  kcal: 200,
  addedSugarG: 0,
  satFatG: 4,
  sodiumMg: 50,
  sugarAlcoholG: null,
  ingredients: 'Milk protein',
  source: 'usda',
};
const online = async () => true;
const offline = async () => false;

describe('lookupProduct', () => {
  it('asks the stack API, not Open Food Facts', async () => {
    const fetchImpl = jest.fn().mockResolvedValue(response(200, { status: 'found', product, source, scores: {} }));
    const out = await lookupProduct('0850000429093', { fetchImpl, isOnline: online });
    expect(fetchImpl).toHaveBeenCalledTimes(1);
    expect(fetchImpl.mock.calls[0][0]).toBe(`${API_URL}/v1/products/0850000429093`);
    expect(out).toEqual({ kind: 'found', product, source });
  });

  it.each([
    [404, { status: 'not-found', code: '0089999417303' }, { kind: 'not-found', code: '0089999417303' }],
    [
      200,
      { status: 'incomplete', code: 'x', name: 'Mystery', brand: null, source },
      { kind: 'incomplete', code: 'x', name: 'Mystery', brand: null, source },
    ],
    [429, { status: 'busy', retryAfter: 42 }, { kind: 'error', reason: 'busy', retryAfter: 42 }],
    [429, { status: 'busy', retryAfter: 60, reason: 'visitor' }, { kind: 'error', reason: 'busy', retryAfter: 60, visitor: true }],
    [502, { status: 'upstream-error' }, { kind: 'error', reason: 'down' }],
    [500, 'not json', { kind: 'error', reason: 'down' }],
  ])('maps HTTP %p to the right outcome', async (status, body, expected) => {
    const fetchImpl = jest
      .fn()
      .mockResolvedValue(
        body === 'not json'
          ? ({ status, ok: false, json: async () => JSON.parse('<') } as unknown as Response)
          : response(status, body),
      );
    await expect(lookupProduct('0850000429093', { fetchImpl, isOnline: online })).resolves.toEqual(expected);
  });

  it('says offline when the phone has no connection, and down when only the API is unreachable', async () => {
    const fetchImpl = jest.fn().mockRejectedValue(new TypeError('Network request failed'));
    await expect(lookupProduct('1', { fetchImpl, isOnline: offline })).resolves.toEqual({
      kind: 'error',
      reason: 'offline',
    });
    await expect(lookupProduct('1', { fetchImpl, isOnline: online })).resolves.toEqual({
      kind: 'error',
      reason: 'down',
    });
  });
});

describe('fetchRules', () => {
  it('sends the ETag it has and accepts 304 as "no change"', async () => {
    const fetchImpl = jest.fn().mockResolvedValue(response(304, null));
    await expect(fetchRules('"rules-1.0.0"', { fetchImpl })).resolves.toEqual({ kind: 'same' });
    expect(fetchImpl.mock.calls[0][1].headers).toEqual({ 'if-none-match': '"rules-1.0.0"' });
  });

  it('accepts a good rules document with its ETag', async () => {
    const fetchImpl = jest.fn().mockResolvedValue(response(200, RULES, { etag: '"rules-1.0.0"' }));
    await expect(fetchRules(null, { fetchImpl })).resolves.toEqual({
      kind: 'new',
      rules: RULES,
      etag: '"rules-1.0.0"',
    });
  });

  it('refuses a document that fails its checks, and network failures', async () => {
    const broken = { ...RULES, clean: { ...RULES.clean, rules: [{ ...RULES.clean.rules[0], sources: [] }] } };
    await expect(fetchRules(null, { fetchImpl: jest.fn().mockResolvedValue(response(200, broken)) })).resolves.toEqual({
      kind: 'failed',
    });
    await expect(fetchRules(null, { fetchImpl: jest.fn().mockRejectedValue(new TypeError('x')) })).resolves.toEqual({
      kind: 'failed',
    });
  });
});

describe('sendReport', () => {
  const report = {
    barcode: '0850000429093',
    reason: 'wrong-data' as const,
    details: '',
    appVersion: '0.2.0',
    rulesVersion: '1.0.0',
  };

  it('posts the report and nothing else', async () => {
    const fetchImpl = jest.fn().mockResolvedValue(response(201, { status: 'received' }));
    await expect(sendReport(report, { fetchImpl, isOnline: online })).resolves.toBe('sent');
    const [url, init] = fetchImpl.mock.calls[0];
    expect(url).toBe(`${API_URL}/v1/reports`);
    expect(JSON.parse(init.body)).toEqual(report);
  });

  it.each([
    [429, 'busy'],
    [400, 'refused'],
    [500, 'down'],
  ])('maps %p to %p', async (status, expected) => {
    await expect(
      sendReport(report, { fetchImpl: jest.fn().mockResolvedValue(response(status, {})), isOnline: online }),
    ).resolves.toBe(expected);
  });
});

describe('readLabelText', () => {
  const draft = { name: 'Pre', brand: null, servingLabel: null, servingG: null, rows: [], otherIngredients: null, statements: [], unsure: [] };
  // Answers after `ms`, or fails when the app gives up first.
  const slow = (ms: number): typeof fetch => (_url, init) =>
    new Promise((resolve, reject) => {
      const t = setTimeout(() => resolve(response(200, { status: 'read', draft })), ms);
      init?.signal?.addEventListener('abort', () => {
        clearTimeout(t);
        reject(new Error('aborted'));
      });
    });

  beforeEach(() => jest.useFakeTimers());
  afterEach(() => jest.useRealTimers());

  it('waits past the lookup timeout for a slow read', async () => {
    const out = readLabelText({ panel: 'p', ingredients: 'i' }, { fetchImpl: slow(15_000), isOnline: async () => true });
    await jest.advanceTimersByTimeAsync(15_000);
    await expect(out).resolves.toEqual({ kind: 'read', draft });
  });

  it('gives up after the API has had its 30 seconds', async () => {
    const out = readLabelText({ panel: 'p', ingredients: 'i' }, { fetchImpl: slow(60_000), isOnline: async () => true });
    await jest.advanceTimersByTimeAsync(LABEL_READ_TIMEOUT_MS);
    await expect(out).resolves.toEqual({ kind: 'error', reason: 'down' });
  });

  it('sends the text as JSON', async () => {
    const fetchImpl = jest.fn(async () => response(200, { status: 'read', draft }));
    await readLabelText({ panel: 'p', ingredients: 'i' }, { fetchImpl });
    expect(fetchImpl).toHaveBeenCalledWith(`${API_URL}/v1/label-text`, expect.objectContaining({ method: 'POST', headers: { 'content-type': 'application/json' } }));
  });

  it("shows the reader as unavailable when the day's reads for everyone are used up", async () => {
    const fetchImpl = async () => response(503, { status: 'reader-busy' }, { 'retry-after': '86400' });
    await expect(readLabelText({ panel: 'p', ingredients: 'i' }, { fetchImpl, isOnline: async () => true })).resolves.toEqual({ kind: 'error', reason: 'down' });
  });
});

describe('contributeLabel', () => {
  const body = {
    barcode: '0841234500665',
    draft: { name: 'Pre', brand: null, servingLabel: null, servingG: null, rows: [], otherIngredients: null, statements: [], unsure: [] },
    appVersion: '0.4.0',
  };

  it('sends the label as JSON with the session that signs the person in', async () => {
    const fetchImpl = jest.fn(async () => response(201, { status: 'saved' }));
    await expect(contributeLabel(body, 'session-token', { fetchImpl })).resolves.toBe('saved');
    expect(fetchImpl).toHaveBeenCalledWith(
      `${API_URL}/v1/labels`,
      expect.objectContaining({
        method: 'POST',
        headers: { 'content-type': 'application/json', authorization: 'Bearer session-token' },
        body: JSON.stringify(body),
      }),
    );
  });

  it.each([
    [401, { status: 'signed-out' }, 'signed-out'],
    [429, { status: 'busy', retryAfter: 60 }, 'busy'],
    [400, { status: 'bad-label', field: 'draft.size' }, 'refused'],
    [503, { status: 'labels-busy' }, 'down'],
    [503, { status: 'labels-unavailable' }, 'down'],
  ])('reads a %i answer', async (status, answer, outcome) => {
    await expect(contributeLabel(body, 's', { fetchImpl: async () => response(status, answer) })).resolves.toBe(outcome);
  });
});

describe('fetchCandidates', () => {
  const candidate = {
    code: '0749826000190',
    brand: 'Pure Protein',
    name: 'Pure Protein Chocolate Deluxe Bar',
    serving: '1 bar (50 g)',
    category: 'bar',
    proteinForm: 'dairy',
    source: { kind: 'usda', fdcId: 1 },
    labelDate: '2023-09-01',
    label: { proteinG: 20, kcal: 180, addedSugarG: 1, satFatG: 3, sodiumMg: 200, sugarAlcoholG: 4, ingredients: 'Milk protein isolate' },
  };
  const body = { rulesVersion: RULES.version, category: 'bar', form: 'dairy', total: 1, cleanCounts: Array(101).fill(0), passSecond: 1, candidates: [candidate] };

  it('asks the path it is given and accepts a good answer', async () => {
    const fetchImpl = jest.fn().mockResolvedValue(response(200, body));
    await expect(fetchCandidates('/v1/candidates/bar/dairy?gains=60', { fetchImpl })).resolves.toEqual({ kind: 'ok', response: body });
    expect(fetchImpl.mock.calls[0][0]).toBe(`${API_URL}/v1/candidates/bar/dairy?gains=60`);
  });

  it('drops a malformed candidate and keeps the rest', async () => {
    const fetchImpl = jest.fn().mockResolvedValue(response(200, { ...body, candidates: [candidate, { code: 7 }] }));
    await expect(fetchCandidates('/v1/candidates/bar/dairy', { fetchImpl })).resolves.toEqual({ kind: 'ok', response: body });
  });

  it('fails on an error status, a malformed answer or no connection, so the screen can offer a retry', async () => {
    for (const fetchImpl of [
      jest.fn().mockResolvedValue(response(500, null)),
      jest.fn().mockResolvedValue(response(200, { ...body, cleanCounts: [1, 2] })),
      jest.fn().mockRejectedValue(new TypeError('Network request failed')),
    ]) {
      await expect(fetchCandidates('/v1/candidates/bar/dairy', { fetchImpl })).resolves.toEqual({ kind: 'failed' });
    }
  });
});
