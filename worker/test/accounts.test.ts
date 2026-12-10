import { env } from 'cloudflare:test';
import { beforeEach, describe, expect, it } from 'vitest';
import { MAX_BACKUP_BYTES } from '../../src/core/account';
import { PART_BYTES, SESSION_MS, tidyAccounts } from '../src/accounts';
import { APPLE_REVOKE_URL, APPLE_TOKEN_URL } from '../src/apple';
import type { Deps, Env, Fetch } from '../src/env';
import {
  APPLE_ISSUER,
  APPLE_KEYS_URL,
  checkIdentityToken,
  forgetKeys,
  GOOGLE_KEYS_URL,
  identityConfig,
  publishedKeys,
  TEST_GOOGLE_AUDIENCE,
  type IdentityConfig,
  type KeyFinder,
} from '../src/identity';
import { handle, makeWorker } from '../src/index';
import { base64url, sha256Hex, signRs256, type PublicJwk } from '../src/jwt';
import { open } from '../src/secretBox';

const NOW = Date.UTC(2026, 11, 9, 12, 0, 0);
const BUNDLE = 'app.stackscan.stack';
const GOOGLE_CLIENT = 'test-ios-client.apps.googleusercontent.com';
const SECRET = 'test-account-secret';

const db = () => (env as unknown as Env).DB;
const count = async (table: string) => (await db().prepare(`SELECT COUNT(*) AS n FROM ${table}`).first<{ n: number }>())!.n;

beforeEach(async () => {
  forgetKeys();
  const tables = ['backup_parts', 'backups', 'sessions', 'accounts', 'sign_in_nonces', 'apple_revocations'];
  await db().batch(tables.map((t) => db().prepare(`DELETE FROM ${t}`)));
});

// ---------------------------------------------------------------------------------------------
// Keys standing in for Apple's and Google's: one the provider "publishes" and one it does not.

async function rsaKey(kid: string) {
  const pair = (await crypto.subtle.generateKey(
    { name: 'RSASSA-PKCS1-v1_5', modulusLength: 2048, publicExponent: new Uint8Array([1, 0, 1]), hash: 'SHA-256' },
    true,
    ['sign', 'verify'],
  )) as CryptoKeyPair;
  const jwk = (await crypto.subtle.exportKey('jwk', pair.publicKey)) as PublicJwk;
  return { kid, privateKey: pair.privateKey, publicJwk: { ...jwk, kid, alg: 'RS256', use: 'sig' } };
}

const published = await rsaKey('provider-key-1');
const stranger = await rsaKey('provider-key-1');

/** The provider's published keys, as `publishedKeys` would find them. */
const providerKeys: KeyFinder = async (_url, kid) => (kid === published.kid ? published.publicJwk : null);

/** An Apple key (.p8): a PKCS #8 P-256 private key in PEM. */
async function appleKeyPem(): Promise<string> {
  const pair = (await crypto.subtle.generateKey({ name: 'ECDSA', namedCurve: 'P-256' }, true, ['sign', 'verify'])) as CryptoKeyPair;
  const der = new Uint8Array((await crypto.subtle.exportKey('pkcs8', pair.privateKey)) as ArrayBuffer);
  let s = '';
  for (const b of der) s += String.fromCharCode(b);
  return `-----BEGIN PRIVATE KEY-----\n${btoa(s)}\n-----END PRIVATE KEY-----`;
}
const APPLE_KEY = await appleKeyPem();

const CONFIGURED: Partial<Env> = {
  APPLE_BUNDLE_ID: BUNDLE,
  APPLE_TEAM_ID: 'TEAMID1234',
  APPLE_KEY_ID: 'KEYID12345',
  APPLE_SIGN_IN_KEY: APPLE_KEY,
  GOOGLE_IOS_CLIENT_ID: GOOGLE_CLIENT,
  ACCOUNT_SECRET: SECRET,
  ACCOUNT_TEST_MODE: undefined,
  // The configured limiters count across tests; the tests that need one pass their own.
  SIGN_IN_LIMITER: undefined,
  ACCOUNT_LIMITER: undefined,
};

type Claims = Record<string, unknown>;

function appleClaims(nonceHash: string, over: Claims = {}): Claims {
  const iat = Math.floor(NOW / 1000);
  return { iss: APPLE_ISSUER, aud: BUNDLE, sub: '001234.abcdef.1234', iat, exp: iat + 600, nonce: nonceHash, ...over };
}

function googleClaims(nonceHash: string, over: Claims = {}): Claims {
  const iat = Math.floor(NOW / 1000);
  return {
    iss: 'https://accounts.google.com',
    aud: GOOGLE_CLIENT,
    azp: GOOGLE_CLIENT,
    sub: '109876543210987654321',
    iat,
    exp: iat + 3600,
    nonce: nonceHash,
    ...over,
  };
}

const sign = (claims: Claims, key = published) => signRs256(claims, key.privateKey, key.kid);

let nonceCounter = 0;
/** A fresh nonce the app would make, and its hash, which the provider puts in the token. */
async function nonce() {
  const value = `test-nonce-${++nonceCounter}-${'x'.repeat(20)}`;
  return { value, hash: await sha256Hex(value) };
}

// ---------------------------------------------------------------------------------------------
// Apple's token and revoke endpoints.

type AppleAnswer = { status: number; body?: unknown } | 'network-error';

function appleServer(answers: { token?: AppleAnswer; revoke?: AppleAnswer[] } = {}) {
  const calls: { url: string; form: URLSearchParams }[] = [];
  const revokes = [...(answers.revoke ?? [{ status: 200 }])];
  const fetch: Fetch = async (input, init) => {
    const form = new URLSearchParams(String(init?.body ?? ''));
    calls.push({ url: input, form });
    let answer: AppleAnswer;
    if (input === APPLE_TOKEN_URL) answer = answers.token ?? { status: 200, body: { refresh_token: 'apple-refresh-token-1', id_token: 'x' } };
    else if (input === APPLE_REVOKE_URL) answer = revokes.length > 1 ? revokes.shift()! : revokes[0];
    else throw new Error(`unexpected upstream call: ${input}`);
    if (answer === 'network-error') throw new TypeError('fetch failed');
    return new Response(answer.body === undefined ? '' : JSON.stringify(answer.body), { status: answer.status });
  };
  return { fetch, calls };
}

function deps(over: Partial<Env> = {}, opts: { fetch?: Fetch; now?: () => number; keys?: KeyFinder | null } = {}): Deps {
  const d: Deps = {
    env: { ...(env as unknown as Env), ...CONFIGURED, ...over },
    fetch: opts.fetch ?? appleServer().fetch,
    now: opts.now ?? (() => NOW),
  };
  if (opts.keys !== null) d.identityKeys = opts.keys ?? providerKeys;
  return d;
}

async function call(d: Deps, method: string, path: string, body?: unknown, session?: string) {
  const headers: Record<string, string> = {};
  if (body !== undefined) headers['content-type'] = 'application/json';
  if (session) headers.authorization = `Bearer ${session}`;
  const res = await handle(
    new Request(`https://api.test${path}`, { method, headers, body: body === undefined ? undefined : typeof body === 'string' ? body : JSON.stringify(body) }),
    d,
  );
  const text = await res.text();
  return { res, status: res.status, body: text ? (JSON.parse(text) as Record<string, any>) : null };
}

async function signInApple(d: Deps, over: { claims?: Claims; create?: boolean; code?: string | null } = {}) {
  const n = await nonce();
  const token = await sign(appleClaims(n.hash, over.claims));
  const body: Record<string, unknown> = { provider: 'apple', identityToken: token, nonce: n.value };
  if (over.code !== null) body.authorizationCode = over.code ?? 'apple-auth-code';
  if (over.create !== undefined) body.create = over.create;
  return call(d, 'POST', '/v1/account/sign-in', body);
}

async function signInGoogle(d: Deps, over: { claims?: Claims; create?: boolean } = {}) {
  const n = await nonce();
  const token = await sign(googleClaims(n.hash, over.claims));
  const body: Record<string, unknown> = { provider: 'google', identityToken: token, nonce: n.value };
  if (over.create !== undefined) body.create = over.create;
  return call(d, 'POST', '/v1/account/sign-in', body);
}

const BACKUP = {
  format: 1,
  stack: [{ code: '0850000000017', name: 'Northfield Whey', addedAt: NOW - 86_400_000 }],
  scans: [{ code: '0850000000017', at: NOW - 3_600_000 }],
  settings: { avoid: ['sucralose'] },
};

// ---------------------------------------------------------------------------------------------

describe('identity token checks', () => {
  const apple = identityConfig({ ...(env as unknown as Env), ...CONFIGURED }, 'apple')!;
  const google = identityConfig({ ...(env as unknown as Env), ...CONFIGURED }, 'google')!;
  const check = async (config: IdentityConfig, claims: Claims, nonceHash: string, key = published) =>
    checkIdentityToken(await sign(claims, key), nonceHash, config, providerKeys, NOW);

  it('accepts a valid Apple token and trusts its subject', async () => {
    const n = await nonce();
    expect(await check(apple, appleClaims(n.hash), n.hash)).toEqual({ ok: true, subject: '001234.abcdef.1234', expiresAt: (Math.floor(NOW / 1000) + 600) * 1000 });
  });

  it('accepts a valid Google token from either of its issuers', async () => {
    const n = await nonce();
    expect((await check(google, googleClaims(n.hash), n.hash)).ok).toBe(true);
    expect((await check(google, googleClaims(n.hash, { iss: 'accounts.google.com' }), n.hash)).ok).toBe(true);
  });

  it('refuses an expired token, allowing a minute of clock difference', async () => {
    const n = await nonce();
    const t = Math.floor(NOW / 1000);
    expect(await check(apple, appleClaims(n.hash, { iat: t - 1200, exp: t - 61 }), n.hash)).toEqual({ ok: false, reason: 'expired' });
    expect((await check(apple, appleClaims(n.hash, { iat: t - 1200, exp: t - 30 }), n.hash)).ok).toBe(true);
  });

  it('refuses a token issued for another app', async () => {
    const n = await nonce();
    expect(await check(apple, appleClaims(n.hash, { aud: 'com.example.other' }), n.hash)).toEqual({ ok: false, reason: 'audience' });
    expect(await check(google, googleClaims(n.hash, { aud: 'other.apps.googleusercontent.com', azp: 'other.apps.googleusercontent.com' }), n.hash)).toEqual({
      ok: false,
      reason: 'audience',
    });
    // Google's audience right but issued to another client.
    expect(await check(google, googleClaims(n.hash, { azp: 'other.apps.googleusercontent.com' }), n.hash)).toEqual({ ok: false, reason: 'audience' });
  });

  it('refuses a token from another issuer', async () => {
    const n = await nonce();
    expect(await check(apple, appleClaims(n.hash, { iss: 'https://accounts.google.com' }), n.hash)).toEqual({ ok: false, reason: 'issuer' });
    expect(await check(google, googleClaims(n.hash, { iss: 'https://evil.example' }), n.hash)).toEqual({ ok: false, reason: 'issuer' });
  });

  it('refuses a token made for another sign-in (nonce) or with none', async () => {
    const n = await nonce();
    const other = await nonce();
    expect(await check(apple, appleClaims(other.hash), n.hash)).toEqual({ ok: false, reason: 'nonce' });
    const { nonce: _dropped, ...noNonce } = appleClaims(n.hash);
    expect(await check(apple, noNonce, n.hash)).toEqual({ ok: false, reason: 'nonce' });
  });

  it('refuses a token signed by a key the provider does not publish, or naming an unknown key', async () => {
    const n = await nonce();
    expect(await check(apple, appleClaims(n.hash), n.hash, stranger)).toEqual({ ok: false, reason: 'signature' });
    const unknown = await signRs256(appleClaims(n.hash), published.privateKey, 'not-published');
    expect(await checkIdentityToken(unknown, n.hash, apple, providerKeys, NOW)).toEqual({ ok: false, reason: 'signature' });
  });

  it('refuses a token whose claims were changed after signing', async () => {
    const n = await nonce();
    const [head, , sig] = (await sign(appleClaims(n.hash))).split('.');
    const forged = base64url(new TextEncoder().encode(JSON.stringify(appleClaims(n.hash, { sub: 'someone-else' }))));
    expect(await checkIdentityToken(`${head}.${forged}.${sig}`, n.hash, apple, providerKeys, NOW)).toEqual({ ok: false, reason: 'signature' });
  });

  it('refuses a token issued in the future, an unsigned token and garbage', async () => {
    const n = await nonce();
    const t = Math.floor(NOW / 1000);
    expect(await check(apple, appleClaims(n.hash, { iat: t + 600, exp: t + 1200 }), n.hash)).toEqual({ ok: false, reason: 'issued-later' });
    const none = `${base64url(new TextEncoder().encode('{"alg":"none","kid":"provider-key-1"}'))}.${base64url(new TextEncoder().encode(JSON.stringify(appleClaims(n.hash))))}.`;
    expect(await checkIdentityToken(none, n.hash, apple, providerKeys, NOW)).toEqual({ ok: false, reason: 'malformed' });
    expect(await checkIdentityToken('not.a.token', n.hash, apple, providerKeys, NOW)).toEqual({ ok: false, reason: 'malformed' });
  });

  it("is not configured for a provider whose app ids are not set", () => {
    const bare = { ...(env as unknown as Env), APPLE_BUNDLE_ID: '', GOOGLE_IOS_CLIENT_ID: undefined, ACCOUNT_TEST_MODE: undefined };
    expect(identityConfig(bare, 'apple')).toBeNull();
    expect(identityConfig(bare, 'google')).toBeNull();
    // The test mode stands in for the Google client until there is one.
    expect(identityConfig({ ...bare, ACCOUNT_TEST_MODE: '1' }, 'google')?.audiences).toEqual([TEST_GOOGLE_AUDIENCE]);
  });
});

describe("the providers' published keys", () => {
  function keyServer(sets: unknown[][], status = 200) {
    const calls: string[] = [];
    const fetch: Fetch = async (url) => {
      calls.push(url);
      if (status !== 200) return new Response('down', { status });
      const keys = sets.length > 1 ? sets.shift()! : sets[0];
      return new Response(JSON.stringify({ keys }), { headers: { 'cache-control': 'public, max-age=600' } });
    };
    return { fetch, calls };
  }

  it('reads a key set once and keeps it for as long as the provider says', async () => {
    const server = keyServer([[published.publicJwk]]);
    let t = NOW;
    const find = publishedKeys(server.fetch, () => t);
    expect((await find(GOOGLE_KEYS_URL, published.kid))?.n).toBe(published.publicJwk.n);
    t += 300_000;
    await find(GOOGLE_KEYS_URL, published.kid);
    expect(server.calls).toEqual([GOOGLE_KEYS_URL]);
    t += 400_000;
    await find(GOOGLE_KEYS_URL, published.kid);
    expect(server.calls).toHaveLength(2);
  });

  it('reads the set again for a key it lacks, at most once a minute', async () => {
    const rotated = await rsaKey('provider-key-2');
    const server = keyServer([[published.publicJwk], [published.publicJwk, rotated.publicJwk]]);
    let t = NOW;
    const find = publishedKeys(server.fetch, () => t);
    await find(APPLE_KEYS_URL, published.kid);
    expect(await find(APPLE_KEYS_URL, rotated.kid)).toBeNull();
    expect(server.calls).toHaveLength(1);
    t += 61_000;
    expect((await find(APPLE_KEYS_URL, rotated.kid))?.kid).toBe(rotated.kid);
    expect(server.calls).toHaveLength(2);
  });

  it('keeps using the last set when the provider does not answer, and fails without one', async () => {
    const good = keyServer([[published.publicJwk]]);
    let t = NOW;
    await publishedKeys(good.fetch, () => t)(APPLE_KEYS_URL, published.kid);
    t += 7_200_000;
    const down = keyServer([[]], 503);
    expect((await publishedKeys(down.fetch, () => t)(APPLE_KEYS_URL, published.kid))?.kid).toBe(published.kid);
    await expect(publishedKeys(down.fetch, () => t)(GOOGLE_KEYS_URL, published.kid)).rejects.toThrow();
  });

  it('answers sign-in with provider-unavailable when the keys cannot be read', async () => {
    const down: Fetch = async () => new Response('down', { status: 503 });
    const { status, body } = await signInGoogle(deps({}, { fetch: down, keys: null }));
    expect(status).toBe(503);
    expect(body).toEqual({ status: 'provider-unavailable' });
  });
});

describe('POST /v1/account/sign-in', () => {
  it('makes an account on first Google sign-in and finds it again after', async () => {
    const d = deps();
    const first = await signInGoogle(d);
    expect(first.status).toBe(201);
    expect(first.body).toMatchObject({ account: { provider: 'google', createdAt: NOW }, backup: null });
    expect(first.body!.session).toMatch(/^[A-Za-z0-9_-]{43}$/);
    // The account's own id, never the provider's.
    expect(first.body!.account.id).toMatch(/^[0-9a-f-]{36}$/);
    const again = await signInGoogle(d);
    expect(again.status).toBe(200);
    expect(again.body!.account.id).toBe(first.body!.account.id);
    expect(again.body!.session).not.toBe(first.body!.session);
    expect(await count('accounts')).toBe(1);
    expect(await count('sessions')).toBe(2);
  });

  it('stores no session token, only its hash', async () => {
    const { body } = await signInGoogle(deps());
    const row = await db().prepare('SELECT token_hash FROM sessions').first<{ token_hash: string }>();
    expect(row!.token_hash).toBe(await sha256Hex(body!.session));
  });

  it('with create: false, finds an existing account but never makes one', async () => {
    const d = deps();
    const missing = await signInGoogle(d, { create: false });
    expect(missing.status).toBe(404);
    expect(missing.body).toEqual({ status: 'no-account' });
    expect(await count('accounts')).toBe(0);
    await signInGoogle(d);
    expect((await signInGoogle(d, { create: false })).status).toBe(200);
  });

  it('accepts each nonce once', async () => {
    const d = deps();
    const n = await nonce();
    const token = await sign(googleClaims(n.hash));
    const body = { provider: 'google', identityToken: token, nonce: n.value };
    expect((await call(d, 'POST', '/v1/account/sign-in', body)).status).toBe(201);
    const replay = await call(d, 'POST', '/v1/account/sign-in', body);
    expect(replay.status).toBe(409);
    expect(replay.body).toEqual({ status: 'nonce-used' });
  });

  it('refuses expired, wrong-audience, wrong-issuer and wrongly signed tokens', async () => {
    const d = deps();
    const t = Math.floor(NOW / 1000);
    const cases: [Claims, string][] = [
      [{ exp: t - 120, iat: t - 900 }, 'expired'],
      [{ aud: 'com.example.other' }, 'audience'],
      [{ iss: 'https://example.com' }, 'issuer'],
    ];
    for (const [claims, reason] of cases) {
      const { status, body } = await signInApple(d, { claims });
      expect(status).toBe(401);
      expect(body).toEqual({ status: 'bad-token', reason });
    }
    const n = await nonce();
    const forged = await sign(appleClaims(n.hash), stranger);
    const { body } = await call(d, 'POST', '/v1/account/sign-in', { provider: 'apple', identityToken: forged, nonce: n.value, authorizationCode: 'c' });
    expect(body).toEqual({ status: 'bad-token', reason: 'signature' });
    // A token sent with a nonce other than the one it carries.
    const other = await nonce();
    const mismatched = await call(d, 'POST', '/v1/account/sign-in', { provider: 'apple', identityToken: await sign(appleClaims(n.hash)), nonce: other.value, authorizationCode: 'c' });
    expect(mismatched.body).toEqual({ status: 'bad-token', reason: 'nonce' });
    expect(await count('accounts')).toBe(0);
  });

  it('refuses a malformed request', async () => {
    const d = deps();
    for (const body of ['not json', {}, { provider: 'facebook', identityToken: 'x', nonce: 'y'.repeat(20) }, { provider: 'apple', identityToken: 'x', nonce: 'short' }]) {
      const res = await call(d, 'POST', '/v1/account/sign-in', body);
      expect(res.status).toBe(400);
      expect(res.body).toEqual({ status: 'bad-sign-in' });
    }
    expect((await call(d, 'GET', '/v1/account/sign-in')).status).toBe(405);
  });

  it('exchanges an Apple sign-in code before making the account and keeps the refresh token sealed', async () => {
    const apple = appleServer();
    const { status } = await signInApple(deps({}, { fetch: apple.fetch }));
    expect(status).toBe(201);
    expect(apple.calls).toHaveLength(1);
    const [exchange] = apple.calls;
    expect(exchange.url).toBe(APPLE_TOKEN_URL);
    expect(exchange.form.get('client_id')).toBe(BUNDLE);
    expect(exchange.form.get('code')).toBe('apple-auth-code');
    expect(exchange.form.get('grant_type')).toBe('authorization_code');
    // Apple's client secret: an ES256 token from the team for this app.
    const [head, claims] = exchange.form.get('client_secret')!.split('.').slice(0, 2).map((p) => JSON.parse(atob(p.replace(/-/g, '+').replace(/_/g, '/'))));
    expect(head).toEqual({ alg: 'ES256', kid: 'KEYID12345' });
    expect(claims).toMatchObject({ iss: 'TEAMID1234', sub: BUNDLE, aud: 'https://appleid.apple.com' });
    const row = await db().prepare('SELECT apple_token FROM accounts').first<{ apple_token: string }>();
    expect(row!.apple_token).not.toContain('apple-refresh-token-1');
    expect(await open(SECRET, row!.apple_token)).toBe('apple-refresh-token-1');
  });

  it('makes no Apple account when Apple refuses the code or there is none', async () => {
    const refused = await signInApple(deps({}, { fetch: appleServer({ token: { status: 400, body: { error: 'invalid_grant' } } }).fetch }));
    expect(refused.status).toBe(503);
    expect(refused.body).toEqual({ status: 'provider-unavailable' });
    const missing = await signInApple(deps(), { code: null });
    expect(missing.status).toBe(400);
    expect(await count('accounts')).toBe(0);
  });

  it('signs in to an existing Apple account without another code exchange', async () => {
    const apple = appleServer();
    const d = deps({}, { fetch: apple.fetch });
    await signInApple(d);
    expect((await signInApple(d, { code: null })).status).toBe(200);
    expect(apple.calls).toHaveLength(1);
  });

  it('answers not-configured until the Apple key and the account secret are set', async () => {
    for (const missing of ['APPLE_SIGN_IN_KEY', 'APPLE_TEAM_ID', 'ACCOUNT_SECRET'] as const) {
      const { status, body } = await signInApple(deps({ [missing]: undefined }));
      expect(status).toBe(503);
      expect(body).toEqual({ status: 'not-configured' });
    }
    expect((await signInGoogle(deps({ GOOGLE_IOS_CLIENT_ID: undefined }))).body).toEqual({ status: 'not-configured' });
  });

  it('is rate-limited per connection', async () => {
    const limiter = { limit: async ({ key }: { key: string }) => ({ success: key !== '203.0.113.9' }) } as unknown as RateLimit;
    const d = deps({ SIGN_IN_LIMITER: limiter });
    const res = await handle(
      new Request('https://api.test/v1/account/sign-in', { method: 'POST', headers: { 'cf-connecting-ip': '203.0.113.9' }, body: '{}' }),
      d,
    );
    expect(res.status).toBe(429);
    expect(res.headers.get('retry-after')).toBe('60');
  });
});

describe('sessions', () => {
  it('every account route needs a session', async () => {
    const d = deps();
    for (const [method, path] of [
      ['GET', '/v1/account'],
      ['DELETE', '/v1/account'],
      ['GET', '/v1/account/backup'],
      ['PUT', '/v1/account/backup'],
      ['POST', '/v1/account/sign-out'],
    ]) {
      const none = await call(d, method, path);
      expect(none.status, `${method} ${path}`).toBe(401);
      expect(none.body).toEqual({ status: 'signed-out' });
      expect((await call(d, method, path, undefined, 'A'.repeat(43))).status).toBe(401);
    }
  });

  it('GET /v1/account describes the account', async () => {
    const d = deps();
    const { body } = await signInGoogle(d);
    const me = await call(d, 'GET', '/v1/account', undefined, body!.session);
    expect(me.status).toBe(200);
    expect(me.body).toEqual({ account: body!.account, backup: null });
  });

  it('lasts 180 days from its last use', async () => {
    let t = NOW;
    const d = deps({}, { now: () => t });
    const { body } = await signInGoogle(d);
    t += SESSION_MS - 1000;
    expect((await call(d, 'GET', '/v1/account', undefined, body!.session)).status).toBe(200);
    t += SESSION_MS - 1000;
    expect((await call(d, 'GET', '/v1/account', undefined, body!.session)).status).toBe(200);
    t += SESSION_MS + 1;
    expect((await call(d, 'GET', '/v1/account', undefined, body!.session)).status).toBe(401);
  });

  it('sign-out ends only this phone’s session', async () => {
    const d = deps();
    const a = (await signInGoogle(d)).body!.session;
    const b = (await signInGoogle(d)).body!.session;
    expect((await call(d, 'POST', '/v1/account/sign-out', undefined, a)).body).toEqual({ status: 'signed-out' });
    expect((await call(d, 'GET', '/v1/account', undefined, a)).status).toBe(401);
    expect((await call(d, 'GET', '/v1/account', undefined, b)).status).toBe(200);
  });

  it('is rate-limited per account', async () => {
    const d = deps();
    const { body } = await signInGoogle(d);
    const limiter = { limit: async ({ key }: { key: string }) => ({ success: key !== body!.account.id }) } as unknown as RateLimit;
    expect((await call(deps({ ACCOUNT_LIMITER: limiter }), 'GET', '/v1/account', undefined, body!.session)).status).toBe(429);
  });
});

describe('backups', () => {
  async function signedIn(d = deps()) {
    const { body } = await signInGoogle(d);
    return { d, session: body!.session as string, id: body!.account.id as string };
  }

  it('round-trips a backup and moves the revision on', async () => {
    const { d, session } = await signedIn();
    expect((await call(d, 'GET', '/v1/account/backup', undefined, session)).status).toBe(404);
    const put = await call(d, 'PUT', '/v1/account/backup', { baseRevision: 0, backup: BACKUP }, session);
    expect(put.status).toBe(200);
    expect(put.body).toEqual({ revision: 1, updatedAt: NOW, bytes: JSON.stringify(BACKUP).length });
    const got = await call(d, 'GET', '/v1/account/backup', undefined, session);
    expect(got.status).toBe(200);
    expect(got.body).toEqual({ revision: 1, updatedAt: NOW, bytes: JSON.stringify(BACKUP).length, backup: BACKUP });
    expect(got.res.headers.get('cache-control')).toBe('no-store');
    // Sign-in on another phone reports it.
    expect((await signInGoogle(d)).body!.backup).toEqual({ revision: 1, updatedAt: NOW, bytes: JSON.stringify(BACKUP).length });
  });

  it('stores the backup gzipped, in parts', async () => {
    const { d, session } = await signedIn();
    // Random text barely compresses, so this takes three parts.
    const noise = base64url(crypto.getRandomValues(new Uint8Array(65_536)));
    const big = { format: 1, blobs: Array.from({ length: 18 }, () => base64url(crypto.getRandomValues(new Uint8Array(60_000)))), noise };
    const put = await call(d, 'PUT', '/v1/account/backup', { baseRevision: 0, backup: big }, session);
    expect(put.status).toBe(200);
    const parts = await count('backup_parts');
    expect(parts).toBeGreaterThan(1);
    expect(parts).toBe(Math.ceil((await db().prepare('SELECT SUM(LENGTH(data)) AS n FROM backup_parts').first<{ n: number }>())!.n / PART_BYTES));
    expect((await call(d, 'GET', '/v1/account/backup', undefined, session)).body!.backup).toEqual(big);
    // A smaller backup leaves no part of the last one behind.
    await call(d, 'PUT', '/v1/account/backup', { baseRevision: 1, backup: BACKUP }, session);
    expect(await count('backup_parts')).toBe(1);
    expect((await call(d, 'GET', '/v1/account/backup', undefined, session)).body!.backup).toEqual(BACKUP);
  });

  it('refuses an upload based on a revision another phone has replaced, changing nothing', async () => {
    const { d, session } = await signedIn();
    await call(d, 'PUT', '/v1/account/backup', { baseRevision: 0, backup: BACKUP }, session);
    const stale = await call(d, 'PUT', '/v1/account/backup', { baseRevision: 0, backup: { format: 1, stack: [] } }, session);
    expect(stale.status).toBe(409);
    expect(stale.body).toEqual({ status: 'conflict', revision: 1 });
    expect((await call(d, 'GET', '/v1/account/backup', undefined, session)).body!.backup).toEqual(BACKUP);
    expect((await call(d, 'PUT', '/v1/account/backup', { baseRevision: 1, backup: { format: 1, stack: [] } }, session)).body!.revision).toBe(2);
  });

  it('refuses a backup over 10 MB', async () => {
    const { d, session } = await signedIn();
    const huge = { format: 1, filler: 'x'.repeat(MAX_BACKUP_BYTES) };
    const res = await call(d, 'PUT', '/v1/account/backup', { baseRevision: 0, backup: huge }, session);
    expect(res.status).toBe(413);
    expect(res.body).toEqual({ status: 'backup-too-large', maxBytes: MAX_BACKUP_BYTES });
    expect(await count('backup_parts')).toBe(0);
  });

  it('refuses something that is not a backup', async () => {
    const { d, session } = await signedIn();
    for (const body of ['nope', { backup: BACKUP }, { baseRevision: -1, backup: BACKUP }, { baseRevision: 0, backup: [1] }, { baseRevision: 0, backup: { stack: [] } }]) {
      const res = await call(d, 'PUT', '/v1/account/backup', body, session);
      expect(res.status).toBe(400);
      expect(res.body).toEqual({ status: 'bad-backup' });
    }
  });

  it("one account never sees another's backup", async () => {
    const d = deps();
    const a = (await signInGoogle(d)).body!.session;
    const b = (await signInGoogle(d, { claims: { sub: 'someone-else' } })).body!.session;
    await call(d, 'PUT', '/v1/account/backup', { baseRevision: 0, backup: BACKUP }, a);
    expect((await call(d, 'GET', '/v1/account/backup', undefined, b)).status).toBe(404);
  });
});

describe('DELETE /v1/account', () => {
  it('deletes the account, its backup and every session, and revokes the Apple sign-in', async () => {
    const apple = appleServer();
    const d = deps({}, { fetch: apple.fetch });
    const { body } = await signInApple(d);
    const other = (await signInApple(d, { code: null })).body!.session;
    await call(d, 'PUT', '/v1/account/backup', { baseRevision: 0, backup: BACKUP }, body!.session);
    const res = await call(d, 'DELETE', '/v1/account', undefined, body!.session);
    expect(res.status).toBe(200);
    expect(res.body).toEqual({ status: 'deleted' });
    for (const table of ['accounts', 'backups', 'backup_parts', 'sessions', 'apple_revocations']) expect(await count(table), table).toBe(0);
    expect((await call(d, 'GET', '/v1/account', undefined, other)).status).toBe(401);
    const revoke = apple.calls.find((c) => c.url === APPLE_REVOKE_URL)!;
    expect(revoke.form.get('token')).toBe('apple-refresh-token-1');
    expect(revoke.form.get('token_type_hint')).toBe('refresh_token');
    expect(revoke.form.get('client_id')).toBe(BUNDLE);
    // Signing in again starts a new, empty account.
    const again = await signInApple(d);
    expect(again.status).toBe(201);
    expect(again.body!.account.id).not.toBe(body!.account.id);
  });

  it('deletes a Google account with nothing to revoke', async () => {
    const apple = appleServer();
    const d = deps({}, { fetch: apple.fetch });
    const { body } = await signInGoogle(d);
    expect((await call(d, 'DELETE', '/v1/account', undefined, body!.session)).status).toBe(200);
    expect(await count('accounts')).toBe(0);
    expect(apple.calls).toHaveLength(0);
  });

  it('when Apple does not answer, deletes anyway and the scheduled job revokes later', async () => {
    const apple = appleServer({ revoke: ['network-error', { status: 503 }, { status: 200 }] });
    let t = NOW;
    const d = deps({}, { fetch: apple.fetch, now: () => t });
    const { body } = await signInApple(d);
    expect((await call(d, 'DELETE', '/v1/account', undefined, body!.session)).status).toBe(200);
    expect(await count('accounts')).toBe(0);
    const queued = await db().prepare('SELECT apple_token, attempts, next_at FROM apple_revocations').first<{ apple_token: string; attempts: number; next_at: number }>();
    expect(queued).toMatchObject({ attempts: 1, next_at: NOW + 60_000 });
    // Still sealed while it waits.
    expect(queued!.apple_token.startsWith('v1.')).toBe(true);

    const e = d.env;
    expect(await tidyAccounts(e, d, NOW + 30_000)).toEqual({ revoked: 0, waiting: 0 });
    expect(await tidyAccounts(e, d, NOW + 60_000)).toEqual({ revoked: 0, waiting: 1 });
    expect((await db().prepare('SELECT attempts, next_at FROM apple_revocations').first())).toEqual({ attempts: 2, next_at: NOW + 60_000 + 120_000 });
    expect(await tidyAccounts(e, d, NOW + 180_000)).toEqual({ revoked: 1, waiting: 0 });
    expect(await count('apple_revocations')).toBe(0);
    expect(apple.calls.filter((c) => c.url === APPLE_REVOKE_URL)).toHaveLength(3);
  });

  it('counts a token Apple no longer knows as revoked', async () => {
    const apple = appleServer({ revoke: [{ status: 400, body: { error: 'invalid_grant' } }] });
    const d = deps({}, { fetch: apple.fetch });
    const { body } = await signInApple(d);
    await call(d, 'DELETE', '/v1/account', undefined, body!.session);
    expect(await count('apple_revocations')).toBe(0);
  });
});

describe('the scheduled job', () => {
  it('forgets expired sessions and nonces', async () => {
    let t = NOW;
    const d = deps({}, { now: () => t });
    await signInGoogle(d);
    expect(await count('sessions')).toBe(1);
    expect(await count('sign_in_nonces')).toBe(1);
    await tidyAccounts(d.env, d, NOW + 3_600_000 + 10 * 60_000);
    expect(await count('sign_in_nonces')).toBe(0);
    expect(await count('sessions')).toBe(1);
    await tidyAccounts(d.env, d, NOW + SESSION_MS + 1);
    expect(await count('sessions')).toBe(0);
  });

  it('still tidies when re-scoring fails, and still reports the failure', async () => {
    const broken = {
      ...env,
      DB: new Proxy(db(), {
        get(target, key) {
          const value = Reflect.get(target, key, target);
          if (key !== 'prepare') return typeof value === 'function' ? value.bind(target) : value;
          return (sql: string) => {
            if (sql.includes('candidate_state')) throw new Error('rescore down');
            return target.prepare(sql);
          };
        },
      }),
    } as unknown as Env;
    await db().prepare('INSERT INTO sign_in_nonces (nonce_hash, expires_at) VALUES (?1, 1)').bind('old-nonce').run();
    expect(await count('sign_in_nonces')).toBe(1);
    const run = makeWorker().scheduled!({} as ScheduledController, broken, {} as ExecutionContext);
    await expect(run).rejects.toThrow('rescore down');
    expect(await count('sign_in_nonces')).toBe(0);
  });
});

describe('the local test mode', () => {
  const TEST: Partial<Env> = { ACCOUNT_TEST_MODE: '1', GOOGLE_IOS_CLIENT_ID: undefined, APPLE_SIGN_IN_KEY: undefined, ACCOUNT_SECRET: undefined };

  async function testSignIn(d: Deps, provider: 'apple' | 'google', subject: string, create?: boolean) {
    const n = await nonce();
    const made = await call(d, 'POST', '/v1/account/test-identity', { provider, subject, nonceHash: n.hash });
    expect(made.status).toBe(200);
    return call(d, 'POST', '/v1/account/sign-in', { provider, identityToken: made.body!.identityToken, nonce: n.value, authorizationCode: made.body!.authorizationCode, create });
  }

  it('does not exist unless ACCOUNT_TEST_MODE is 1', async () => {
    const n = await nonce();
    const res = await call(deps(), 'POST', '/v1/account/test-identity', { provider: 'apple', subject: 'maestro', nonceHash: n.hash });
    expect(res.status).toBe(404);
    expect(res.body).toEqual({ status: 'no-such-route' });
  });

  it('signs in with stand-in tokens, without the Apple key or a Google client', async () => {
    const d = deps(TEST, { keys: null });
    const apple = await testSignIn(d, 'apple', 'maestro');
    expect(apple.status).toBe(201);
    expect((await testSignIn(d, 'google', 'maestro')).status).toBe(201);
    expect((await testSignIn(d, 'apple', 'maestro')).body!.account.id).toBe(apple.body!.account.id);
    expect((await testSignIn(d, 'apple', 'nobody', false)).status).toBe(404);
  });

  it("still checks every token: a real provider's token, or one for another nonce, is refused", async () => {
    const d = deps(TEST, { keys: null });
    const real = await signInGoogle(deps(TEST, { keys: null }), { claims: { aud: TEST_GOOGLE_AUDIENCE, azp: TEST_GOOGLE_AUDIENCE } });
    expect(real.body).toEqual({ status: 'bad-token', reason: 'signature' });
    const n = await nonce();
    const made = await call(d, 'POST', '/v1/account/test-identity', { provider: 'google', subject: 'maestro', nonceHash: n.hash });
    const other = await nonce();
    const res = await call(d, 'POST', '/v1/account/sign-in', { provider: 'google', identityToken: made.body!.identityToken, nonce: other.value });
    expect(res.body).toEqual({ status: 'bad-token', reason: 'nonce' });
  });

  it('refuses test names that are not simple', async () => {
    const n = await nonce();
    const res = await call(deps(TEST, { keys: null }), 'POST', '/v1/account/test-identity', { provider: 'apple', subject: 'Bad Name!', nonceHash: n.hash });
    expect(res.status).toBe(400);
  });
});
