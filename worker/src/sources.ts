/**
 * The three product sources, each with its own D1 cache.
 *
 * - USDA FoodData Central and NIH DSLD are public domain: a record is read into the app's
 *   product shape once and stored that way. USDA's bulk download is loaded into D1 as well
 *   (usda_branded), so most barcodes need no USDA API call at all.
 * - When USDA or DSLD does not answer (a rate limit, a server error, a timeout), its last answer
 *   stands, however old: the cached record, or the barcode it said it did not have. With no last
 *   answer the result is an error, never a miss, so a lower source never stands in for one that
 *   might have the product.
 * - Open Food Facts is under the Open Database License: its records are stored exactly as
 *   fetched, in their own table, and read again on every lookup. Nothing read from them is
 *   stored, and they never touch the other tables.
 */
import {
  dsldLabelUrl,
  dsldSearchUrl,
  pickDsldLabel,
  type DsldLabel,
  type DsldParseOutcome,
  type DsldSearchResponse,
} from '../../src/core/dsld';
import { offApiUrl, parseOffResponse, type OffResponse, type ParseOutcome } from '../../src/core/openFoodFacts';
import { fdcQueriesFor, fdcSearchUrl, parseFdcFood, pickFdcFood, type FdcFood, type FdcParseOutcome, type FdcSearchResponse } from '../../src/core/usda';
import { takeRead } from './budget';
import type { Deps } from './env';

const DAY_MS = 24 * 60 * 60 * 1000;
export const TTL = {
  /** FoodData Central's API updates monthly. */
  usda: 30 * DAY_MS,
  dsld: 30 * DAY_MS,
  /** Open Food Facts changes daily; a found record is read again after a week. */
  offFound: 7 * DAY_MS,
  offMissing: 1 * DAY_MS,
  /** A source that did not have a barcode is asked again after a week. */
  miss: 7 * DAY_MS,
};

/** How long to wait for an upstream before treating it as down. */
const TIMEOUT_MS = 8000;

export type SourceResult<T> =
  | { kind: 'hit'; outcome: T; id: number | null; fetchedAt: number }
  | { kind: 'miss' }
  | { kind: 'error' }
  | { kind: 'busy'; retryAfterSeconds: number };

export async function getJson<T>(deps: Deps, url: string, init: RequestInit = {}): Promise<{ status: number; body: T | null; text: string } | null> {
  try {
    const res = await deps.fetch(url, { ...init, signal: AbortSignal.timeout(TIMEOUT_MS) });
    const text = await res.text();
    let body: T | null = null;
    try {
      body = JSON.parse(text) as T;
    } catch {
      body = null;
    }
    return { status: res.status, body, text };
  } catch {
    return null;
  }
}

/** When this source last said it did not have the barcode, or null if it never has. */
export async function lastMiss(deps: Deps, source: string, gtin: string): Promise<number | null> {
  const row = await deps.env.DB.prepare('SELECT checked_at FROM source_misses WHERE source = ?1 AND gtin = ?2')
    .bind(source, gtin)
    .first<{ checked_at: number }>();
  return row?.checked_at ?? null;
}

/** True when that miss is recent enough to answer from, without asking the source again. */
export function isRecentMiss(deps: Deps, missedAt: number | null): boolean {
  return missedAt !== null && deps.now() - missedAt < TTL.miss;
}

/**
 * A source did not answer. Its last answer stands: the stored copy, or the miss, whichever is
 * newer; with neither, the lookup cannot be answered.
 */
export function lastAnswer<T>(cached: (T & { fetchedAt: number }) | null, missedAt: number | null): T | { kind: 'miss' } | { kind: 'error' } {
  if (cached && (missedAt === null || cached.fetchedAt >= missedAt)) return cached;
  if (missedAt !== null) return { kind: 'miss' };
  return { kind: 'error' };
}

/** Logs a source that did not answer, by status only: a request URL can carry a key. */
export function logUpstreamError(source: string, status: number | undefined): void {
  console.warn(`${source} did not answer: ${status === undefined ? 'no response' : `HTTP ${status}`}`);
}

/**
 * A product stored before rules 1.3 has no per-100 g values, which everyday foods are scored on.
 * It is read from its source again, as a copy past its time would be; if the source does not
 * answer, the old copy still stands.
 */
export function parsedBeforePer100g(outcome: FdcParseOutcome | DsldParseOutcome): boolean {
  return outcome.kind === 'product' && outcome.product.per100g === undefined;
}

export async function recordMiss(deps: Deps, source: string, gtin: string): Promise<void> {
  await deps.env.DB.prepare(
    'INSERT INTO source_misses (source, gtin, checked_at) VALUES (?1, ?2, ?3) ON CONFLICT (source, gtin) DO UPDATE SET checked_at = ?3',
  )
    .bind(source, gtin, deps.now())
    .run();
}

// ------------------------------------------------------------------ USDA

type Hit<T> = { kind: 'hit'; outcome: T; id: number | null; fetchedAt: number };

export async function fromUsda(deps: Deps, gtin: string): Promise<SourceResult<FdcParseOutcome>> {
  const db = deps.env.DB;
  // The bulk download first: read again on every lookup, never fetched.
  const bulk = await db
    .prepare('SELECT fdc_id, food_json, release FROM usda_branded WHERE gtin = ?1')
    .bind(gtin)
    .first<{ fdc_id: number; food_json: string; release: string }>();
  if (bulk) {
    return { kind: 'hit', outcome: parseFdcFood(gtin, JSON.parse(bulk.food_json) as FdcFood), id: bulk.fdc_id, fetchedAt: Date.parse(bulk.release) };
  }

  const row = await db
    .prepare('SELECT fdc_id, outcome_json, fetched_at FROM usda_products WHERE gtin = ?1')
    .bind(gtin)
    .first<{ fdc_id: number; outcome_json: string; fetched_at: number }>();
  const cached: Hit<FdcParseOutcome> | null = row
    ? { kind: 'hit', outcome: JSON.parse(row.outcome_json) as FdcParseOutcome, id: row.fdc_id, fetchedAt: row.fetched_at }
    : null;
  if (cached && deps.now() - cached.fetchedAt < TTL.usda && !parsedBeforePer100g(cached.outcome)) return cached;
  const missedAt = await lastMiss(deps, 'usda', gtin);
  if (isRecentMiss(deps, missedAt)) return { kind: 'miss' };

  // The 12-digit form first, then the 13-digit one only on a miss (fdcQueriesFor).
  let food: FdcFood | null = null;
  for (const query of fdcQueriesFor(gtin)) {
    const res = await getJson<FdcSearchResponse>(deps, fdcSearchUrl(query, deps.env.USDA_API_KEY));
    if (!res || res.status !== 200 || !res.body) {
      logUpstreamError('usda', res?.status);
      return lastAnswer(cached, missedAt);
    }
    food = pickFdcFood(gtin, res.body);
    if (food) break;
  }
  if (!food) {
    await recordMiss(deps, 'usda', gtin);
    return { kind: 'miss' };
  }
  const outcome = parseFdcFood(gtin, food);
  const now = deps.now();
  await db
    .prepare(
      'INSERT INTO usda_products (gtin, fdc_id, outcome_json, fetched_at) VALUES (?1, ?2, ?3, ?4) ON CONFLICT (gtin) DO UPDATE SET fdc_id = ?2, outcome_json = ?3, fetched_at = ?4',
    )
    .bind(gtin, food.fdcId, JSON.stringify(outcome), now)
    .run();
  return { kind: 'hit', outcome, id: food.fdcId, fetchedAt: now };
}

// ------------------------------------------------------------------ DSLD

/** Labels to read per search: one product often has several label versions. */
const DSLD_LABELS_PER_SEARCH = 3;

/** DSLD's labels for a barcode search, or null when DSLD did not answer. */
export async function searchDsld(deps: Deps, gtin: string): Promise<DsldLabel[] | null> {
  const search = await getJson<DsldSearchResponse>(deps, dsldSearchUrl(gtin));
  if (!search || search.status !== 200 || !search.body) {
    logUpstreamError('dsld', search?.status);
    return null;
  }
  const ids = (search.body.hits ?? []).slice(0, DSLD_LABELS_PER_SEARCH).map((h) => h._id);
  const labels = await Promise.all(ids.map((id) => getJson<DsldLabel>(deps, dsldLabelUrl(id))));
  const failed = labels.find((l) => !l || l.status !== 200 || !l.body);
  if (failed !== undefined) {
    logUpstreamError('dsld', failed?.status);
    return null;
  }
  return labels.map((l) => l!.body!);
}

export async function fromDsld(deps: Deps, gtin: string): Promise<SourceResult<DsldParseOutcome>> {
  const db = deps.env.DB;
  const row = await db
    .prepare('SELECT dsld_id, outcome_json, fetched_at FROM dsld_labels WHERE gtin = ?1')
    .bind(gtin)
    .first<{ dsld_id: number; outcome_json: string; fetched_at: number }>();
  const cached: Hit<DsldParseOutcome> | null = row
    ? { kind: 'hit', outcome: JSON.parse(row.outcome_json) as DsldParseOutcome, id: row.dsld_id, fetchedAt: row.fetched_at }
    : null;
  if (cached && deps.now() - cached.fetchedAt < TTL.dsld && !parsedBeforePer100g(cached.outcome)) return cached;
  const missedAt = await lastMiss(deps, 'dsld', gtin);
  if (isRecentMiss(deps, missedAt)) return { kind: 'miss' };

  const labels = await searchDsld(deps, gtin);
  if (!labels) return lastAnswer(cached, missedAt);
  const best = pickDsldLabel(gtin, labels);
  if (!best) {
    await recordMiss(deps, 'dsld', gtin);
    return { kind: 'miss' };
  }
  const now = deps.now();
  await db
    .prepare(
      'INSERT INTO dsld_labels (gtin, dsld_id, outcome_json, fetched_at) VALUES (?1, ?2, ?3, ?4) ON CONFLICT (gtin) DO UPDATE SET dsld_id = ?2, outcome_json = ?3, fetched_at = ?4',
    )
    .bind(gtin, best.label.id, JSON.stringify(best.outcome), now)
    .run();
  return { kind: 'hit', outcome: best.outcome, id: best.label.id, fetchedAt: now };
}

// ------------------------------------------------------------------ Open Food Facts

export async function fromOff(deps: Deps, code: string): Promise<SourceResult<ParseOutcome>> {
  const db = deps.env.DB;
  const cached = await db
    .prepare('SELECT http_status, body, fetched_at FROM off_products WHERE code = ?1')
    .bind(code)
    .first<{ http_status: number; body: string; fetched_at: number }>();
  const read = (body: string, fetchedAt: number): SourceResult<ParseOutcome> => {
    const outcome = parseOffResponse(code, JSON.parse(body) as OffResponse);
    return outcome.kind === 'not-found' ? { kind: 'miss' } : { kind: 'hit', outcome, id: null, fetchedAt };
  };
  if (cached) {
    const age = deps.now() - cached.fetched_at;
    const found = cached.http_status === 200;
    if (age < (found ? TTL.offFound : TTL.offMissing)) return read(cached.body, cached.fetched_at);
  }

  const limit = readsPerMinute(deps.env.OFF_READS_PER_MINUTE);
  const budget = await takeRead(db, 'off', limit, deps.now());
  if (!budget.ok) return { kind: 'busy', retryAfterSeconds: budget.retryAfterSeconds };

  const res = await getJson<OffResponse>(deps, offApiUrl(code), { headers: { 'user-agent': deps.env.OFF_USER_AGENT } });
  // Open Food Facts answers a missing product with 404 and a JSON body saying so.
  if (!res || (res.status !== 200 && res.status !== 404) || !res.body) return { kind: 'error' };
  const now = deps.now();
  await db
    .prepare(
      'INSERT INTO off_products (code, http_status, body, fetched_at) VALUES (?1, ?2, ?3, ?4) ON CONFLICT (code) DO UPDATE SET http_status = ?2, body = ?3, fetched_at = ?4',
    )
    .bind(code, res.status, res.text, now)
    .run();
  return read(res.text, now);
}

/**
 * The OFF_READS_PER_MINUTE setting: a whole number of reads, where 0 turns Open Food Facts
 * off; anything else that is not a whole number falls back to Open Food Facts' own 15.
 */
export function readsPerMinute(value: string | undefined): number {
  const n = Number(value);
  return value !== undefined && value.trim() !== '' && Number.isInteger(n) && n >= 0 ? n : 15;
}
