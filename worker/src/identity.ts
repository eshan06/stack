/**
 * Checks an identity token from Sign in with Apple or Google: signed with a key the provider
 * publishes, issued by that provider, for this app, not expired, and carrying the nonce the app
 * made for this one sign-in. Only then is its subject, the provider's id for the person, trusted.
 */
import type { Provider } from '../../src/core/account';
import type { Env, Fetch } from './env';
import { parseJwt, verifyRs256, type PublicJwk } from './jwt';

export type IdentityConfig = {
  provider: Provider;
  jwksUrl: string;
  issuers: readonly string[];
  /** This app's ids with the provider: the bundle id for Apple, the iOS OAuth client for Google. */
  audiences: readonly string[];
};

export const APPLE_KEYS_URL = 'https://appleid.apple.com/auth/keys';
export const GOOGLE_KEYS_URL = 'https://www.googleapis.com/oauth2/v3/certs';
export const APPLE_ISSUER = 'https://appleid.apple.com';
export const GOOGLE_ISSUERS = ['https://accounts.google.com', 'accounts.google.com'] as const;

/** The audience the local test mode uses for Google while no Google client is configured. */
export const TEST_GOOGLE_AUDIENCE = 'stack-test-google-client';

function list(value: string | undefined): string[] {
  return (value ?? '')
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean);
}

/** How to check a provider's tokens, or null when this deployment has not been set up for it. */
export function identityConfig(env: Env, provider: Provider): IdentityConfig | null {
  if (provider === 'apple') {
    const audiences = list(env.APPLE_BUNDLE_ID);
    return audiences.length ? { provider, jwksUrl: APPLE_KEYS_URL, issuers: [APPLE_ISSUER], audiences } : null;
  }
  const audiences = list(env.GOOGLE_IOS_CLIENT_ID);
  if (!audiences.length && env.ACCOUNT_TEST_MODE === '1') audiences.push(TEST_GOOGLE_AUDIENCE);
  return audiences.length ? { provider, jwksUrl: GOOGLE_KEYS_URL, issuers: GOOGLE_ISSUERS, audiences } : null;
}

/** Finds the key a token names; throws when the provider's keys cannot be read. */
export type KeyFinder = (jwksUrl: string, kid: string) => Promise<PublicJwk | null>;

export type IdentityCheck =
  | { ok: true; subject: string; expiresAt: number }
  | { ok: false; reason: 'malformed' | 'signature' | 'issuer' | 'audience' | 'expired' | 'issued-later' | 'nonce' | 'subject' | 'keys-unavailable' };

/** Clocks differ a little between the provider, the phone and this server. */
const LEEWAY_MS = 60_000;

/**
 * Checks `token` against `config`. `nonceHash` is the SHA-256 (hex) of the nonce the app sent
 * with it, which the app gave the provider and the token must carry.
 */
export async function checkIdentityToken(
  token: string,
  nonceHash: string,
  config: IdentityConfig,
  findKey: KeyFinder,
  now: number,
): Promise<IdentityCheck> {
  const jwt = parseJwt(token);
  if (!jwt || jwt.header.alg !== 'RS256' || typeof jwt.header.kid !== 'string') return { ok: false, reason: 'malformed' };
  let key: PublicJwk | null;
  try {
    key = await findKey(config.jwksUrl, jwt.header.kid);
  } catch {
    return { ok: false, reason: 'keys-unavailable' };
  }
  if (!key || !(await verifyRs256(jwt, key))) return { ok: false, reason: 'signature' };
  const c = jwt.claims;
  if (typeof c.iss !== 'string' || !config.issuers.includes(c.iss)) return { ok: false, reason: 'issuer' };
  const audiences = Array.isArray(c.aud) ? c.aud : [c.aud];
  if (!audiences.some((a) => typeof a === 'string' && config.audiences.includes(a))) return { ok: false, reason: 'audience' };
  // Google names the client the token was issued to as well; it must be this app too.
  if (c.azp !== undefined && (typeof c.azp !== 'string' || !config.audiences.includes(c.azp))) return { ok: false, reason: 'audience' };
  if (typeof c.exp !== 'number' || c.exp * 1000 + LEEWAY_MS <= now) return { ok: false, reason: 'expired' };
  if (c.iat !== undefined && (typeof c.iat !== 'number' || c.iat * 1000 - LEEWAY_MS > now)) return { ok: false, reason: 'issued-later' };
  if (typeof c.nonce !== 'string' || c.nonce !== nonceHash) return { ok: false, reason: 'nonce' };
  if (typeof c.sub !== 'string' || c.sub.length === 0 || c.sub.length > 255) return { ok: false, reason: 'subject' };
  return { ok: true, subject: c.sub, expiresAt: c.exp * 1000 };
}

type CachedKeys = { keys: PublicJwk[]; fetchedAt: number; expiresAt: number };

/** The providers' key sets, kept for as long as they say (an hour at most, a minute at least). */
const cache = new Map<string, CachedKeys>();

/** Forgets every cached key set; for tests. */
export function forgetKeys(): void {
  cache.clear();
}

function maxAge(cacheControl: string | null): number {
  const m = /max-age=(\d+)/.exec(cacheControl ?? '');
  const seconds = m ? Number(m[1]) : 3600;
  return Math.min(Math.max(seconds, 60), 3600) * 1000;
}

async function fetchKeys(fetch: Fetch, url: string, now: number): Promise<CachedKeys> {
  const res = await fetch(url, { headers: { accept: 'application/json' }, signal: AbortSignal.timeout(8000) });
  if (!res.ok) throw new Error(`keys answered ${res.status}`);
  const body = (await res.json()) as { keys?: unknown };
  if (!Array.isArray(body.keys)) throw new Error('keys missing');
  const keys = body.keys.filter((k): k is PublicJwk => !!k && typeof k === 'object' && (k as PublicJwk).kty === 'RSA');
  return { keys, fetchedAt: now, expiresAt: now + maxAge(res.headers.get('cache-control')) };
}

/**
 * Reads keys from the provider's published set. A key id the cached set lacks fetches it again,
 * at most once a minute, since providers rotate keys without notice. When the provider does not
 * answer, the last set read stands, however old.
 */
export function publishedKeys(fetch: Fetch, now: () => number): KeyFinder {
  return async (url, kid) => {
    const t = now();
    let entry = cache.get(url);
    const find = (e: CachedKeys) => e.keys.find((k) => k.kid === kid) ?? null;
    if (!entry || entry.expiresAt <= t || (!find(entry) && t - entry.fetchedAt >= 60_000)) {
      try {
        entry = await fetchKeys(fetch, url, t);
        cache.set(url, entry);
      } catch (e) {
        if (!entry) throw e;
      }
    }
    return find(entry);
  };
}
