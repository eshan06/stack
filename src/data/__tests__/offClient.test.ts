import { lookupBarcode, offReadLimiter, USER_AGENT } from '../offClient';
import { SlidingWindowLimiter } from '../rateLimit';

function jsonResponse(status: number, body: unknown): Response {
  return { status, ok: status >= 200 && status < 300, json: async () => body } as Response;
}

const product = {
  status: 1,
  product: {
    product_name: 'Whey Isolate',
    serving_size: '1 scoop (30 g)',
    nutriments: { proteins_serving: 25, 'energy-kcal_serving': 120 },
    ingredients_text: 'Whey protein isolate, sunflower lecithin',
  },
};

describe('lookupBarcode', () => {
  // A fresh limiter per test, so each starts with all 15 reads free.
  let limiter: SlidingWindowLimiter;
  beforeEach(() => {
    limiter = offReadLimiter();
  });
  const lookup = (code: string, fetchImpl: jest.Mock) => lookupBarcode(code, { fetchImpl, limiter });

  it('makes one API v2 call with a User-Agent naming the app and the repository', async () => {
    const fetchMock = jest.fn().mockResolvedValue(jsonResponse(200, product));
    const outcome = await lookup('0036000291452', fetchMock);

    expect(fetchMock).toHaveBeenCalledTimes(1);
    const [url, init] = fetchMock.mock.calls[0];
    expect(url).toMatch(/^https:\/\/world\.openfoodfacts\.org\/api\/v2\/product\/0036000291452\.json\?fields=/);
    expect(init.headers['User-Agent']).toBe(USER_AGENT);
    expect(USER_AGENT).toMatch(/^stack\/\d+\.\d+\.\d+ \(https:\/\/github\.com\/eshan06\/stack\)$/);
    expect(USER_AGENT).not.toMatch(/@/);

    expect(outcome.kind).toBe('scored');
    expect(outcome.kind === 'scored' && outcome.gains.score).toBe(100);
  });

  it('reads a 404 with a "not found" body as not found', async () => {
    const fetchMock = jest.fn().mockResolvedValue(jsonResponse(404, { status: 0, status_verbose: 'product not found' }));
    await expect(lookup('0036000291452', fetchMock)).resolves.toEqual({ kind: 'not-found' });
  });

  it('reports a record without numbers as incomplete', async () => {
    const fetchMock = jest.fn().mockResolvedValue(jsonResponse(200, { status: 1, product: { product_name: 'Mystery' } }));
    await expect(lookup('0036000291452', fetchMock)).resolves.toEqual({ kind: 'incomplete', name: 'Mystery', brand: null });
  });

  it('reports numbers that cannot be right as unscorable', async () => {
    const body = { status: 1, product: { nutriments: { proteins_serving: 20, 'energy-kcal_serving': 8 } } };
    const fetchMock = jest.fn().mockResolvedValue(jsonResponse(200, body));
    await expect(lookup('0036000291452', fetchMock)).resolves.toMatchObject({ kind: 'unscorable' });
  });

  it('maps failures to calm error kinds', async () => {
    await expect(lookup('1', jest.fn().mockRejectedValue(new TypeError('Network request failed')))).resolves.toEqual({
      kind: 'error',
      reason: 'offline',
    });
    await expect(lookup('1', jest.fn().mockResolvedValue(jsonResponse(429, {})))).resolves.toEqual({
      kind: 'error',
      reason: 'rate-limited',
    });
    await expect(lookup('1', jest.fn().mockResolvedValue(jsonResponse(503, {})))).resolves.toEqual({
      kind: 'error',
      reason: 'server',
    });
  });

  it('stops at 15 reads a minute without calling the API', async () => {
    const fetchMock = jest.fn().mockResolvedValue(jsonResponse(200, product));
    for (let i = 0; i < 15; i++) await lookup('0036000291452', fetchMock);
    await expect(lookup('0036000291452', fetchMock)).resolves.toEqual({ kind: 'error', reason: 'rate-limited' });
    expect(fetchMock).toHaveBeenCalledTimes(15);
  });
});

describe('SlidingWindowLimiter', () => {
  it('frees a slot once the oldest take leaves the window', () => {
    let now = 0;
    const limiter = new SlidingWindowLimiter(2, 60_000, () => now);
    expect(limiter.tryTake()).toBe(true);
    now = 30_000;
    expect(limiter.tryTake()).toBe(true);
    expect(limiter.tryTake()).toBe(false);
    now = 59_999;
    expect(limiter.tryTake()).toBe(false);
    now = 60_000;
    expect(limiter.tryTake()).toBe(true);
    expect(limiter.tryTake()).toBe(false);
  });
});
