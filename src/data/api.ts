/**
 * The app's only connection: the stack API (worker/). It looks products up in USDA
 * FoodData Central, NIH DSLD and Open Food Facts for the app, serves the scoring rules, the
 * swap catalog and the no-price swap candidates, and takes "Report a problem". Its address comes from EXPO_PUBLIC_API_URL at build time.
 */
import NetInfo from '@react-native-community/netinfo';
import Constants from 'expo-constants';

import type { ContributeBody, LabelTextBody, LabelTextResponse, LookupResponse, ReportBody, SourceInfo, SupplementLookupResponse } from '../core/api';
import type { LabelDraft } from '../core/labelDraft';
import type { SupplementLabel } from '../core/supplement';
import type { Product } from '../core/product';
import { parseCandidatesResponse, type CandidatesResponse } from '../core/candidates';
import { parseCatalog, type Catalog } from '../core/catalog';
import { parseRules, type Rules } from '../core/rules';

/** Simulators reach `wrangler dev` on the Mac at localhost; a phone needs the Mac's address. */
export const API_URL = (process.env.EXPO_PUBLIC_API_URL ?? 'http://localhost:8787').replace(/\/+$/, '');
export const APP_VERSION = Constants.expoConfig?.version ?? '0.0.0';

const TIMEOUT_MS = 12_000;
/** Reading a label waits for a language model: the API gives it 30 seconds, so the app waits 35. */
export const LABEL_READ_TIMEOUT_MS = 35_000;

export type ErrorReason = 'offline' | 'down' | 'busy';

export type LookupOutcome =
  | { kind: 'found'; product: Product; source: SourceInfo }
  | { kind: 'incomplete'; code: string; name: string | null; brand: string | null; source: SourceInfo }
  | { kind: 'not-found'; code: string }
  | { kind: 'error'; reason: ErrorReason; retryAfter?: number; visitor?: true };

export type Options = { fetchImpl?: typeof fetch; isOnline?: () => Promise<boolean> };

/** False only when the phone itself has no connection; an unreachable API counts as down. */
async function phoneIsOnline(): Promise<boolean> {
  const state = await NetInfo.fetch();
  return state.isConnected !== false && state.isInternetReachable !== false;
}

async function request(path: string, init: RequestInit, { fetchImpl = fetch }: Options, timeoutMs = TIMEOUT_MS): Promise<Response> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    return await fetchImpl(`${API_URL}${path}`, { ...init, signal: controller.signal });
  } finally {
    clearTimeout(timer);
  }
}

async function failure(options: Options): Promise<{ kind: 'error'; reason: ErrorReason }> {
  const online = await (options.isOnline ?? phoneIsOnline)().catch(() => true);
  return { kind: 'error', reason: online ? 'down' : 'offline' };
}

export async function lookupProduct(code: string, options: Options = {}): Promise<LookupOutcome> {
  let response: Response;
  try {
    response = await request(
      `/v1/products/${encodeURIComponent(code)}`,
      { headers: { accept: 'application/json' } },
      options,
    );
  } catch {
    return failure(options);
  }
  let body: LookupResponse;
  try {
    body = (await response.json()) as LookupResponse;
  } catch {
    return { kind: 'error', reason: 'down' };
  }
  switch (body.status) {
    case 'found':
      return { kind: 'found', product: body.product, source: body.source };
    case 'incomplete':
      return { kind: 'incomplete', code: body.code, name: body.name, brand: body.brand, source: body.source };
    case 'not-found':
      return { kind: 'not-found', code: body.code };
    case 'busy':
      {
      const retryAfter = Math.max(1, Math.round(body.retryAfter));
      return body.reason === 'visitor'
        ? { kind: 'error', reason: 'busy', retryAfter, visitor: true }
        : { kind: 'error', reason: 'busy', retryAfter };
    }
    default:
      return { kind: 'error', reason: 'down' };
  }
}

export type RulesFetch = { kind: 'new'; rules: Rules; etag: string | null } | { kind: 'same' } | { kind: 'failed' };

/** The current rules, unless `etag` says the app already has them. A copy that fails its checks is refused. */
export async function fetchRules(etag: string | null, options: Options = {}): Promise<RulesFetch> {
  try {
    const response = await request('/v1/rules', { headers: etag ? { 'if-none-match': etag } : {} }, options);
    if (response.status === 304) return { kind: 'same' };
    if (!response.ok) return { kind: 'failed' };
    const parsed = parseRules(await response.json());
    return parsed.ok ? { kind: 'new', rules: parsed.rules, etag: response.headers.get('etag') } : { kind: 'failed' };
  } catch {
    return { kind: 'failed' };
  }
}

export type CatalogFetch = { kind: 'new'; catalog: Catalog; etag: string | null } | { kind: 'same' } | { kind: 'failed' };

/** The current swap catalog, unless `etag` says the app already has it. A copy that fails its checks is refused. */
export async function fetchCatalog(etag: string | null, options: Options = {}): Promise<CatalogFetch> {
  try {
    const response = await request('/v1/catalog', { headers: etag ? { 'if-none-match': etag } : {} }, options);
    if (response.status === 304) return { kind: 'same' };
    if (!response.ok) return { kind: 'failed' };
    const parsed = parseCatalog(await response.json());
    return parsed.ok ? { kind: 'new', catalog: parsed.catalog, etag: response.headers.get('etag') } : { kind: 'failed' };
  } catch {
    return { kind: 'failed' };
  }
}

export type CandidatesFetch = { kind: 'ok'; response: CandidatesResponse } | { kind: 'failed' };

/** No-price swap candidates for one kind of product (path from candidatesPath). */
export async function fetchCandidates(path: string, options: Options = {}): Promise<CandidatesFetch> {
  try {
    const response = await request(path, { headers: { accept: 'application/json' } }, options);
    if (!response.ok) return { kind: 'failed' };
    const parsed = parseCandidatesResponse(await response.json());
    return parsed ? { kind: 'ok', response: parsed } : { kind: 'failed' };
  } catch {
    return { kind: 'failed' };
  }
}

export type ReportOutcome = 'sent' | 'busy' | 'refused' | ErrorReason;

export async function sendReport(report: ReportBody, options: Options = {}): Promise<ReportOutcome> {
  let response: Response;
  try {
    response = await request(
      '/v1/reports',
      { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(report) },
      options,
    );
  } catch {
    return (await failure(options)).reason;
  }
  if (response.status === 201) return 'sent';
  if (response.status === 429) return 'busy';
  return response.status === 400 ? 'refused' : 'down';
}

export type SupplementSource = Extract<SupplementLookupResponse, { status: 'found' }>['source'];

export type SupplementOutcome =
  | { kind: 'found'; label: SupplementLabel; source: SupplementSource }
  | { kind: 'not-found'; code: string }
  | { kind: 'error'; reason: ErrorReason; retryAfter?: number; visitor?: true };

function busyError(body: { retryAfter: number; reason?: 'visitor' }): { kind: 'error'; reason: 'busy'; retryAfter: number; visitor?: true } {
  const retryAfter = Math.max(1, Math.round(body.retryAfter));
  return body.reason === 'visitor' ? { kind: 'error', reason: 'busy', retryAfter, visitor: true } : { kind: 'error', reason: 'busy', retryAfter };
}

/** Supplement mode: the label from NIH DSLD, or one someone photographed and checked. */
export async function lookupSupplement(code: string, options: Options = {}): Promise<SupplementOutcome> {
  let response: Response;
  try {
    response = await request(`/v1/supplements/${encodeURIComponent(code)}`, { headers: { accept: 'application/json' } }, options);
  } catch {
    return failure(options);
  }
  let body: SupplementLookupResponse;
  try {
    body = (await response.json()) as SupplementLookupResponse;
  } catch {
    return { kind: 'error', reason: 'down' };
  }
  switch (body.status) {
    case 'found':
      return { kind: 'found', label: body.label, source: body.source };
    case 'not-found':
      return { kind: 'not-found', code: body.code };
    case 'busy':
      return busyError(body);
    default:
      return { kind: 'error', reason: 'down' };
  }
}

export type LabelTextOutcome =
  | { kind: 'read'; draft: LabelDraft }
  | { kind: 'unreadable' }
  | { kind: 'error'; reason: ErrorReason; retryAfter?: number; visitor?: true };

/** Sends the text read from two label photos, never the photos, and gets it back sorted into fields. */
export async function readLabelText(text: LabelTextBody, options: Options = {}): Promise<LabelTextOutcome> {
  let response: Response;
  try {
    response = await request(
      '/v1/label-text',
      { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(text) },
      options,
      LABEL_READ_TIMEOUT_MS,
    );
  } catch {
    return failure(options);
  }
  let body: LabelTextResponse;
  try {
    body = (await response.json()) as LabelTextResponse;
  } catch {
    return { kind: 'error', reason: 'down' };
  }
  switch (body.status) {
    case 'read':
      return { kind: 'read', draft: body.draft };
    case 'unreadable':
      return { kind: 'unreadable' };
    case 'busy':
      return busyError(body);
    default:
      return { kind: 'error', reason: 'down' };
  }
}

export type ContributeOutcome = 'saved' | 'refused' | 'busy' | 'signed-out' | ErrorReason;

/**
 * Sends a checked label as the signed-in account whose `session` this is; others see it once a
 * second account's photo of it matches. Only a signed-in person shares a label.
 */
export async function contributeLabel(body: ContributeBody, session: string, options: Options = {}): Promise<ContributeOutcome> {
  let response: Response;
  try {
    response = await request(
      '/v1/labels',
      { method: 'POST', headers: { 'content-type': 'application/json', authorization: `Bearer ${session}` }, body: JSON.stringify(body) },
      options,
    );
  } catch {
    return (await failure(options)).reason;
  }
  if (response.status === 201) return 'saved';
  if (response.status === 401) return 'signed-out';
  if (response.status === 429) return 'busy';
  return response.status === 400 ? 'refused' : 'down';
}
