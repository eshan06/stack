/**
 * The stack API.
 *
 *   GET  /v1/products/:barcode   one product from USDA, DSLD or Open Food Facts
 *   GET  /v1/rules               the scoring rules, as data
 *   GET  /v1/catalog             the swap catalog: products, labels and dated store prices, as data
 *   GET  /v1/candidates/...      no-price swap candidates of one kind, from USDA and DSLD labels
 *   POST /v1/reports             "Report a problem"
 *   GET  /v1/supplements/:barcode  a Supplement Facts label from NIH DSLD or a checked label photo
 *   POST /v1/label-text          sort the text read from two label photos into fields
 *   POST /v1/labels              save a checked label for the next person
 *   GET  /privacy, /terms, /methodology  the public pages the App Store listing links to
 *   /v1/account/...              the optional account: sign-in, backup, sign-out, deletion (accounts.ts)
 *   GET  /                       a browser (Accept: text/html) gets the home page; others the name
 *                                and rules version
 */
import { normalizeBarcode } from '../../src/core/barcode';
import { handleAccount, isAccountPath, tidyAccounts } from './accounts';
import type { Deps, Env, Fetch } from './env';
import { error, json } from './http';
import { parseContribution, parseLabelText, readLabel, saveContribution } from './labels';
import { lookup } from './lookup';
import { isPagePath, renderHome, renderPage } from './pages';
import { parseReport, saveReport } from './reports';
import { parseCandidateQuery, rescoreCandidates, serveCandidates } from './candidates';
import { CATALOG_BODY, CATALOG_ETAG } from './catalog';
import { RULES, RULES_BODY, RULES_ETAG } from './rules';
import { lookupSupplement } from './supplements';

/** A browser asks for HTML; the app and other API clients do not. */
function wantsHtml(request: Request): boolean {
  return (request.headers.get('accept') ?? '').toLowerCase().includes('text/html');
}

async function limited(limiter: RateLimit | undefined, request: Request): Promise<boolean> {
  if (!limiter) return false;
  const { success } = await limiter.limit({ key: request.headers.get('cf-connecting-ip') ?? 'unknown' });
  return !success;
}

const VISITOR_BUSY = { status: 'busy', retryAfter: 60, reason: 'visitor' } as const;

export async function handle(request: Request, deps: Deps): Promise<Response> {
  const url = new URL(request.url);
  const path = url.pathname.replace(/\/+$/, '') || '/';

  if (path === '/' && request.method === 'GET') {
    // One address, two answers, so a cache must keep them apart by Accept.
    if (wantsHtml(request)) {
      return new Response(renderHome(), {
        headers: { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'public, max-age=3600', vary: 'Accept' },
      });
    }
    return json({ name: 'stack-api', rulesVersion: RULES.version }, { headers: { vary: 'Accept' } });
  }

  if (isPagePath(path)) {
    if (request.method !== 'GET' && request.method !== 'HEAD') return error(405, 'method-not-allowed');
    // The words change only with a deploy, so a copy may be kept for an hour.
    return new Response(request.method === 'HEAD' ? null : renderPage(path, RULES), {
      headers: { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'public, max-age=3600' },
    });
  }

  if (path === '/v1/rules') {
    if (request.method !== 'GET') return error(405, 'method-not-allowed');
    // no-cache: a phone or proxy may keep a copy but must ask every time, so a rules change
    // reaches the next app launch. The ETag makes an unchanged answer an empty 304.
    const headers = { etag: RULES_ETAG, 'cache-control': 'no-cache' };
    if (request.headers.get('if-none-match') === RULES_ETAG) return new Response(null, { status: 304, headers });
    return new Response(RULES_BODY, { headers: { ...headers, 'content-type': 'application/json; charset=utf-8' } });
  }

  if (path === '/v1/catalog') {
    if (request.method !== 'GET') return error(405, 'method-not-allowed');
    // As for the rules: every launch asks, and an unchanged catalog is an empty 304.
    const headers = { etag: CATALOG_ETAG, 'cache-control': 'no-cache' };
    if (request.headers.get('if-none-match') === CATALOG_ETAG) return new Response(null, { status: 304, headers });
    return new Response(CATALOG_BODY, { headers: { ...headers, 'content-type': 'application/json; charset=utf-8' } });
  }

  if (path.startsWith('/v1/candidates/')) {
    if (request.method !== 'GET') return error(405, 'method-not-allowed');
    if (await limited(deps.env.LOOKUP_LIMITER, request)) return json(VISITOR_BUSY, { status: 429, headers: { 'retry-after': '60' } });
    const query = parseCandidateQuery(path, url.searchParams);
    if (!query) return error(400, 'bad-candidate-query');
    // The table changes only with a build or a rules change, so a copy may be kept for an hour.
    return json(await serveCandidates(deps.env.DB, query, RULES), { headers: { 'cache-control': 'public, max-age=3600' } });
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

  const supplement = /^\/v1\/supplements\/([^/]+)$/.exec(path);
  if (supplement) {
    if (request.method !== 'GET') return error(405, 'method-not-allowed');
    if (await limited(deps.env.LOOKUP_LIMITER, request)) return json(VISITOR_BUSY, { status: 429, headers: { 'retry-after': '60' } });
    let raw: string;
    try {
      raw = decodeURIComponent(supplement[1]);
    } catch {
      return error(400, 'bad-barcode');
    }
    const normalized = normalizeBarcode(raw);
    if (!normalized) return error(400, 'bad-barcode');
    const result = await lookupSupplement(deps, normalized.code);
    const status = { found: 200, 'not-found': 404, busy: 429, 'upstream-error': 502 }[result.status];
    return json(result, { status });
  }

  if (path === '/v1/label-text') {
    if (request.method !== 'POST') return error(405, 'method-not-allowed');
    if (await limited(deps.env.LABEL_LIMITER, request)) return json(VISITOR_BUSY, { status: 429, headers: { 'retry-after': '60' } });
    let body: unknown;
    try {
      body = await request.json();
    } catch {
      return error(400, 'bad-label-text');
    }
    const text = parseLabelText(body);
    if (!text) return error(400, 'bad-label-text');
    const result = await readLabel(deps, text);
    return json(result.body, { status: result.status });
  }

  if (path === '/v1/labels') {
    if (request.method !== 'POST') return error(405, 'method-not-allowed');
    if (await limited(deps.env.REPORT_LIMITER, request)) return error(429, 'busy', { retryAfter: 60 }, { 'retry-after': '60' });
    let body: unknown;
    try {
      body = await request.json();
    } catch {
      return error(400, 'bad-label', { field: 'body' });
    }
    const parsed = parseContribution(body);
    if (!parsed.ok) return error(400, 'bad-label', { field: parsed.error });
    const ip = request.headers.get('cf-connecting-ip') ?? 'unknown';
    const saved = await saveContribution(deps, parsed.gtin, parsed.draft, parsed.appVersion, ip);
    return saved ? json({ status: 'saved' }, { status: 201 }) : error(503, 'labels-unavailable');
  }

  if (isAccountPath(path)) return handleAccount(request, path, deps);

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
    // Every minute: score stored candidates again after a rules change (one row read when none need
    // it), forget expired sessions and sign-in nonces, and retry revoking deleted Apple sign-ins.
    scheduled: async (_controller, env) => {
      const jobs = await Promise.allSettled([
        rescoreCandidates(env.DB, RULES),
        tidyAccounts(env, { fetch: outbound }, Date.now()),
      ]);
      const failures = jobs.flatMap((j) => (j.status === 'rejected' ? [j.reason] : []));
      if (failures.length === 1) throw failures[0];
      if (failures.length > 1) throw new AggregateError(failures, 'both scheduled jobs failed');
    },
  };
}

export default makeWorker();
