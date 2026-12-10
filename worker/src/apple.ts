/**
 * Sign in with Apple's server side: a client secret signed with the app's Sign in with Apple key,
 * the one-time exchange of a sign-in's authorization code for a refresh token, and revoking that
 * token when the account is deleted, as Apple requires of apps that offer account deletion.
 * https://developer.apple.com/documentation/sign_in_with_apple/revoke_tokens
 */
import type { Env, Fetch } from './env';
import { signEs256 } from './jwt';

export const APPLE_TOKEN_URL = 'https://appleid.apple.com/auth/token';
export const APPLE_REVOKE_URL = 'https://appleid.apple.com/auth/revoke';

export type AppleCredentials = { teamId: string; keyId: string; privateKey: string; clientId: string };

/** The key and ids from the Apple developer account, or null until they are set as secrets. */
export function appleCredentials(env: Env): AppleCredentials | null {
  const clientId = env.APPLE_BUNDLE_ID?.split(',')[0]?.trim();
  if (!env.APPLE_TEAM_ID || !env.APPLE_KEY_ID || !env.APPLE_SIGN_IN_KEY || !clientId) return null;
  return { teamId: env.APPLE_TEAM_ID, keyId: env.APPLE_KEY_ID, privateKey: env.APPLE_SIGN_IN_KEY, clientId };
}

/** Apple's client secret: a short-lived ES256 token from the team, for this app. */
export function clientSecret(c: AppleCredentials, now: number): Promise<string> {
  const iat = Math.floor(now / 1000);
  return signEs256({ iss: c.teamId, iat, exp: iat + 300, aud: 'https://appleid.apple.com', sub: c.clientId }, c.privateKey, c.keyId);
}

async function post(fetch: Fetch, url: string, form: Record<string, string>): Promise<Response> {
  return fetch(url, {
    method: 'POST',
    headers: { 'content-type': 'application/x-www-form-urlencoded', accept: 'application/json' },
    body: new URLSearchParams(form).toString(),
    signal: AbortSignal.timeout(8000),
  });
}

/**
 * Exchanges a sign-in's authorization code (valid for five minutes, once) for a refresh token.
 * Null when Apple refuses the code or does not answer.
 */
export async function exchangeCode(fetch: Fetch, c: AppleCredentials, code: string, now: number): Promise<string | null> {
  try {
    const res = await post(fetch, APPLE_TOKEN_URL, {
      client_id: c.clientId,
      client_secret: await clientSecret(c, now),
      code,
      grant_type: 'authorization_code',
    });
    if (!res.ok) return null;
    const body = (await res.json()) as { refresh_token?: unknown };
    return typeof body.refresh_token === 'string' && body.refresh_token ? body.refresh_token : null;
  } catch {
    return null;
  }
}

/**
 * Revokes the sign-in. 'revoked' also covers a token Apple no longer knows (the person already
 * stopped using Apple ID with the app in Settings); 'retry' is Apple not answering, or refusing
 * this server's own credentials, which a later try can get past.
 */
export async function revokeToken(fetch: Fetch, c: AppleCredentials, refreshToken: string, now: number): Promise<'revoked' | 'retry'> {
  try {
    const res = await post(fetch, APPLE_REVOKE_URL, {
      client_id: c.clientId,
      client_secret: await clientSecret(c, now),
      token: refreshToken,
      token_type_hint: 'refresh_token',
    });
    if (res.ok) return 'revoked';
    if (res.status === 400) {
      const body = (await res.json().catch(() => ({}))) as { error?: unknown };
      if (body.error === 'invalid_grant') return 'revoked';
    }
    return 'retry';
  } catch {
    return 'retry';
  }
}
