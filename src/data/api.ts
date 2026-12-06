/**
 * The app's only connection: the stack API (worker/). It looks products up in USDA
 * FoodData Central, NIH DSLD and Open Food Facts for the app, serves the scoring rules, and
 * takes "Report a problem". Its address comes from EXPO_PUBLIC_API_URL at build time.
 */
import NetInfo from '@react-native-community/netinfo';
import Constants from 'expo-constants';

import type { LookupResponse, ReportBody, SourceInfo } from '../core/api';
import type { Product } from '../core/product';
import { parseRules, type Rules } from '../core/rules';

/** Simulators reach `wrangler dev` on the Mac at localhost; a phone needs the Mac's address. */
export const API_URL = (process.env.EXPO_PUBLIC_API_URL ?? 'http://localhost:8787').replace(/\/+$/, '');
export const APP_VERSION = Constants.expoConfig?.version ?? '0.0.0';

const TIMEOUT_MS = 12_000;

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

async function request(path: string, init: RequestInit, { fetchImpl = fetch }: Options): Promise<Response> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), TIMEOUT_MS);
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
