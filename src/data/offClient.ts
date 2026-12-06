/**
 * Looks a barcode up in Open Food Facts, straight from the phone.
 *
 * Open Food Facts asks apps to: send a custom User-Agent naming the app, make one call per
 * real scan, and stay under 15 product reads a minute. Nothing here stores product data:
 * each lookup is fetched, scored and handed to the next screen in memory only.
 */
import Constants from 'expo-constants';

import { computeGains, isUnscorable, type GainsResult } from '../core/gains';
import { offApiUrl, parseOffResponse, type OffResponse, type ScannedProduct } from '../core/openFoodFacts';
import { SlidingWindowLimiter } from './rateLimit';

const APP_VERSION = Constants.expoConfig?.version ?? '0.0.0';
export const USER_AGENT = `stack/${APP_VERSION} (https://github.com/eshan06/stack)`;

const TIMEOUT_MS = 10_000;

/** Open Food Facts allows 15 product reads per minute. */
export function offReadLimiter(): SlidingWindowLimiter {
  return new SlidingWindowLimiter(15, 60_000);
}

const appLimiter = offReadLimiter();

export type LookupOutcome =
  | { kind: 'scored'; product: ScannedProduct; gains: GainsResult }
  | { kind: 'not-found' }
  | { kind: 'incomplete'; name: string | null; brand: string | null }
  | { kind: 'unscorable'; product: ScannedProduct }
  | { kind: 'error'; reason: 'offline' | 'rate-limited' | 'server' };

export async function lookupBarcode(
  code: string,
  { fetchImpl = fetch, limiter = appLimiter }: { fetchImpl?: typeof fetch; limiter?: SlidingWindowLimiter } = {},
): Promise<LookupOutcome> {
  if (!limiter.tryTake()) return { kind: 'error', reason: 'rate-limited' };

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), TIMEOUT_MS);
  let response: Response;
  try {
    response = await fetchImpl(offApiUrl(code), {
      headers: { 'User-Agent': USER_AGENT, Accept: 'application/json' },
      signal: controller.signal,
    });
  } catch {
    return { kind: 'error', reason: 'offline' };
  } finally {
    clearTimeout(timer);
  }

  if (response.status === 429) return { kind: 'error', reason: 'rate-limited' };
  // Open Food Facts answers an unknown code with 404 and a JSON body saying so.
  if (!response.ok && response.status !== 404) return { kind: 'error', reason: 'server' };

  let body: OffResponse;
  try {
    body = (await response.json()) as OffResponse;
  } catch {
    return response.status === 404 ? { kind: 'not-found' } : { kind: 'error', reason: 'server' };
  }

  const parsed = parseOffResponse(code, body);
  if (parsed.kind !== 'product') return parsed;

  const gains = computeGains(parsed.product);
  if (isUnscorable(gains)) return { kind: 'unscorable', product: parsed.product };
  return { kind: 'scored', product: parsed.product, gains };
}
