/**
 * What every POST must look like before any route reads it: JSON, and small. A browser can send
 * a cross-site text/plain POST without asking first (no CORS preflight), so a web page could make
 * its visitors' browsers call the label reader; and a body is read only up to its route's limit,
 * so no one can make the Worker buffer a 100 MB upload.
 */
import { env } from 'cloudflare:test';
import { beforeEach, describe, expect, it } from 'vitest';
import type { Deps, Env } from '../src/env';
import { handle } from '../src/index';
import type { LabelReader } from '../src/labelReader';

const NOW = Date.UTC(2026, 11, 10, 12, 0, 0);
const db = () => (env as unknown as Env).DB;

beforeEach(async () => {
  await db().batch(['reports', 'contributed_submissions', 'upstream_reads'].map((t) => db().prepare(`DELETE FROM ${t}`)));
});

/** A rate limiter that records who it was asked about, and always lets them through. */
function countingLimiter() {
  const keys: string[] = [];
  return { keys, limiter: { limit: async ({ key }: { key: string }) => (keys.push(key), { success: true }) } as unknown as RateLimit };
}

function deps(over: Partial<Env> = {}, reader?: LabelReader): Deps {
  const d: Deps = {
    env: { ...(env as unknown as Env), SUBMITTER_SECRET: 'test-secret', ...over },
    fetch: async () => new Response('no network in tests', { status: 599 }),
    now: () => NOW,
  };
  if (reader) d.reader = reader;
  return d;
}

const REPORT = { barcode: '850000429093', reason: 'wrong-data', details: 'Label says 3 g.', appVersion: '0.2.0', rulesVersion: '1.0.0' };
const TEXT = { panel: 'Supplement Facts Serving Size 1 Scoop Caffeine 200 mg', ingredients: 'Other ingredients: citric acid' };

/** Every POST route, with a body that route would otherwise accept or at least read. */
const POST_ROUTES: [string, unknown][] = [
  ['/v1/reports', REPORT],
  ['/v1/label-text', TEXT],
  ['/v1/labels', { barcode: '0841234500665', draft: {}, appVersion: '0.3.0' }],
  ['/v1/account/sign-in', { provider: 'google', identityToken: 'x', nonce: 'n'.repeat(20) }],
];

describe('the content type of a POST', () => {
  it.each(POST_ROUTES)('%s refuses anything but JSON with 415, before its rate limiter', async (path, body) => {
    const { keys, limiter } = countingLimiter();
    const reads: unknown[] = [];
    const reader: LabelReader = { read: async (t) => (reads.push(t), { kind: 'unreadable', usage: { inputTokens: 0, outputTokens: 0 } }) };
    const d = deps({ REPORT_LIMITER: limiter, LABEL_LIMITER: limiter, SIGN_IN_LIMITER: limiter, LOOKUP_LIMITER: limiter }, reader);
    for (const type of ['text/plain', 'text/plain;charset=UTF-8', 'application/x-www-form-urlencoded', 'multipart/form-data; boundary=x', null]) {
      const headers: Record<string, string> = { 'cf-connecting-ip': '203.0.113.50', origin: 'https://evil.example' };
      if (type) headers['content-type'] = type;
      const res = await handle(new Request(`https://api.test${path}`, { method: 'POST', headers, body: JSON.stringify(body) }), d);
      expect(res.status, `${path} as ${type}`).toBe(415);
      expect(await res.json()).toEqual({ status: 'unsupported-media-type' });
    }
    expect(keys).toEqual([]);
    expect(reads).toEqual([]);
    expect((await db().prepare('SELECT COUNT(*) AS n FROM reports').first<{ n: number }>())!.n).toBe(0);
  });

  it('accepts JSON with a charset, in any case', async () => {
    for (const type of ['application/json', 'application/json; charset=utf-8', 'Application/JSON;charset=UTF-8']) {
      const res = await handle(
        new Request('https://api.test/v1/reports', { method: 'POST', headers: { 'content-type': type }, body: JSON.stringify(REPORT) }),
        deps({ REPORT_LIMITER: undefined }),
      );
      expect(res.status, type).toBe(201);
    }
  });

  it('lets sign-out through without a body: it needs a bearer token, which no page can send without a preflight', async () => {
    const res = await handle(new Request('https://api.test/v1/account/sign-out', { method: 'POST' }), deps());
    expect(res.status).toBe(401);
    expect(await res.json()).toEqual({ status: 'signed-out' });
  });
});

/** A body of `total` bytes that is never declared, sent in 16 KB chunks; `pulled` counts the chunks read. */
function undeclaredBody(total: number) {
  const chunk = new TextEncoder().encode('x'.repeat(16 * 1024));
  let sent = 0;
  const state = { pulled: 0 };
  // No buffer ahead of the reader: a chunk is made only when something reads it.
  const stream = new ReadableStream<Uint8Array>(
    {
      pull(controller) {
        if (sent >= total) return controller.close();
        state.pulled++;
        sent += chunk.length;
        controller.enqueue(chunk);
      },
    },
    { highWaterMark: 0 },
  );
  return { stream, state };
}

describe('the size of a POST body', () => {
  // The limit of each route that takes a body without a session. POST /v1/labels needs a
  // session first, and its limit is tested with it (supplements.test.ts).
  const LIMITS: [string, number][] = [
    ['/v1/reports', 4 * 1024],
    // Two photos' text, 6,000 characters each, at up to 3 bytes a character, and the JSON around it.
    ['/v1/label-text', 40 * 1024],
    ['/v1/account/sign-in', 16 * 1024],
  ];

  it.each(LIMITS)('%s refuses a declared body over %i bytes with 413, without reading it', async (path, limit) => {
    const { stream, state } = undeclaredBody(limit + 1);
    const res = await handle(
      new Request(`https://api.test${path}`, {
        method: 'POST',
        headers: { 'content-type': 'application/json', 'content-length': String(limit + 1) },
        body: stream,
        duplex: 'half',
      } as RequestInit),
      deps({ REPORT_LIMITER: undefined, LABEL_LIMITER: undefined, SIGN_IN_LIMITER: undefined }),
    );
    expect(res.status).toBe(413);
    expect(await res.json()).toEqual({ status: 'too-large', maxBytes: limit });
    expect(state.pulled).toBe(0);
  });

  it.each(LIMITS)('%s stops reading an undeclared body once it passes %i bytes', async (path, limit) => {
    const { stream, state } = undeclaredBody(10 * 1024 * 1024);
    const res = await handle(
      new Request(`https://api.test${path}`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: stream, duplex: 'half' } as RequestInit),
      deps({ REPORT_LIMITER: undefined, LABEL_LIMITER: undefined, SIGN_IN_LIMITER: undefined }),
    );
    expect(res.status).toBe(413);
    // The stream may run a chunk or two ahead of the reader, never the whole 10 MB.
    expect(state.pulled).toBeLessThanOrEqual(Math.ceil(limit / (16 * 1024)) + 2);
  });

  it('reads a body under the limit as before', async () => {
    const res = await handle(
      new Request('https://api.test/v1/reports', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(REPORT) }),
      deps({ REPORT_LIMITER: undefined }),
    );
    expect(res.status).toBe(201);
  });
});
