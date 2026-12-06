/**
 * The stack API.
 *
 *   GET  /v1/products/:barcode   one product from USDA, DSLD or Open Food Facts
 *   GET  /v1/rules               the scoring rules, as data
 *   POST /v1/reports             "Report a problem"
 *   GET  /                       name and rules version
 */
import { normalizeBarcode } from '../../src/core/barcode';
import type { Deps, Env, Fetch } from './env';
import { error, json } from './http';
import { lookup } from './lookup';
import { parseReport, saveReport } from './reports';
import { RULES, RULES_BODY, RULES_ETAG } from './rules';

export async function handle(request: Request, deps: Deps): Promise<Response> {
  const url = new URL(request.url);
  const path = url.pathname.replace(/\/+$/, '') || '/';

  if (path === '/' && request.method === 'GET') {
    return json({ name: 'stack-api', rulesVersion: RULES.version });
  }

  if (path === '/v1/rules') {
    if (request.method !== 'GET') return error(405, 'method-not-allowed');
    // no-cache: a phone or proxy may keep a copy but must ask every time, so a rules change
    // reaches the next app launch. The ETag makes an unchanged answer an empty 304.
    const headers = { etag: RULES_ETAG, 'cache-control': 'no-cache' };
    if (request.headers.get('if-none-match') === RULES_ETAG) return new Response(null, { status: 304, headers });
    return new Response(RULES_BODY, { headers: { ...headers, 'content-type': 'application/json; charset=utf-8' } });
  }

  const product = /^\/v1\/products\/([^/]+)$/.exec(path);
  if (product) {
    if (request.method !== 'GET') return error(405, 'method-not-allowed');
    const limiter = deps.env.LOOKUP_LIMITER;
    if (limiter) {
      const key = request.headers.get('cf-connecting-ip') ?? 'unknown';
      const { success } = await limiter.limit({ key });
      if (!success) return json({ status: 'busy', retryAfter: 60, reason: 'visitor' }, { status: 429, headers: { 'retry-after': '60' } });
    }
    let raw: string;
    try {
      raw = decodeURIComponent(product[1]);
    } catch {
      return error(400, 'bad-barcode');
    }
    const normalized = normalizeBarcode(raw);
    if (!normalized) return error(400, 'bad-barcode');
    const result = await lookup(deps, normalized.code, RULES);
    switch (result.status) {
      case 'found':
      case 'incomplete':
        return json(result);
      case 'not-found':
        return json(result, { status: 404 });
      case 'busy':
        return json(result, { status: 429, headers: { 'retry-after': String(result.retryAfter) } });
      case 'upstream-error':
        return json(result, { status: 502 });
    }
  }

  if (path === '/v1/reports') {
    if (request.method !== 'POST') return error(405, 'method-not-allowed');
    const limiter = deps.env.REPORT_LIMITER;
    if (limiter) {
      const key = request.headers.get('cf-connecting-ip') ?? 'unknown';
      const { success } = await limiter.limit({ key });
      if (!success) return error(429, 'busy', { retryAfter: 60 }, { 'retry-after': '60' });
    }
    let body: unknown;
    try {
      body = await request.json();
    } catch {
      return error(400, 'bad-report', { field: 'body' });
    }
    const parsed = parseReport(body);
    if (!parsed.ok) return error(400, 'bad-report', { field: parsed.error });
    await saveReport(deps.env.DB, parsed.report, deps.now());
    return json({ status: 'received' }, { status: 201 });
  }

  return error(404, 'no-such-route');
}

export function makeWorker(outbound: Fetch = (input, init) => fetch(input, init)): ExportedHandler<Env> {
  return {
    fetch: (request, env) => handle(request, { env, fetch: outbound, now: () => Date.now() }),
  };
}

export default makeWorker();
