/**
 * Accounts (Amendment 6): an optional Sign in with Apple or Google that backs up a person's stack,
 * scan history, avoid list and settings, and brings them back on a new phone.
 *
 *   POST   /v1/account/sign-in        an identity token from Apple or Google for a session
 *   GET    /v1/account                the signed-in account and its backup's revision
 *   GET    /v1/account/backup         the backup
 *   PUT    /v1/account/backup         replace the backup at the revision the phone last saw
 *   POST   /v1/account/sign-out       end this phone's session
 *   DELETE /v1/account                delete the account, its backup and its sessions, and revoke
 *                                     the Apple sign-in
 *   POST   /v1/account/test-identity  the local test mode's stand-in for Apple's and Google's
 *                                     sign-in sheets; only with ACCOUNT_TEST_MODE=1
 *
 * Every route but sign-in (and the test mode's) needs a session: `Authorization: Bearer <token>`.
 * No email, password or name is ever stored or sent; see migrations/0005_accounts.sql.
 */
import {
  isProvider,
  MAX_BACKUP_BYTES,
  type AccountInfo,
  type BackupInfo,
  type Provider,
  type SignInAnswer,
} from '../../src/core/account';
import { appleCredentials, exchangeCode, revokeToken } from './apple';
import type { Deps, Env } from './env';
import { error, json } from './http';
import { checkIdentityToken, identityConfig, publishedKeys, type KeyFinder } from './identity';
import { base64url, sha256Hex } from './jwt';
import { open, seal } from './secretBox';
import { TEST_SUBJECT, testIdentityToken, testKeys } from './testIdentity';

const DAY = 86_400_000;
/** A session lasts this long from its last use. */
export const SESSION_MS = 180 * DAY;
/** A nonce is kept this long past its token's expiry, the identity check's clock leeway and then some. */
const NONCE_KEEP_MS = 5 * 60_000;
/** Backups are stored gzipped, in parts of at most this many bytes (D1 allows 2 MB a row). */
export const PART_BYTES = 512 * 1024;
/** The request around a backup: `{"baseRevision":…,"backup":…}`. */
const BODY_OVERHEAD = 1024;

const BUSY = { retryAfter: 60 };
const BUSY_HEADERS = { 'retry-after': '60' };

/** True when ACCOUNT_TEST_MODE is on: never in production (see testIdentity.ts). */
export function testMode(env: Env): boolean {
  return env.ACCOUNT_TEST_MODE === '1';
}

type Session = { accountId: string; provider: Provider; createdAt: number; tokenHash: string };

async function limited(limiter: RateLimit | undefined, key: string): Promise<boolean> {
  if (!limiter) return false;
  const { success } = await limiter.limit({ key });
  return !success;
}

async function readJson(request: Request, maxBytes: number): Promise<{ ok: true; value: unknown } | { ok: false; tooLarge: boolean }> {
  const declared = Number(request.headers.get('content-length') ?? '0');
  if (declared > maxBytes) return { ok: false, tooLarge: true };
  let text: string;
  try {
    text = await request.text();
  } catch {
    return { ok: false, tooLarge: false };
  }
  if (new TextEncoder().encode(text).length > maxBytes) return { ok: false, tooLarge: true };
  try {
    return { ok: true, value: JSON.parse(text) };
  } catch {
    return { ok: false, tooLarge: false };
  }
}

function randomToken(): string {
  return base64url(crypto.getRandomValues(new Uint8Array(32)));
}

function accountInfo(row: { id: string; provider: string; created_at: number }): AccountInfo {
  return { id: row.id, provider: row.provider as Provider, createdAt: row.created_at };
}

function backupInfo(row: { revision: number; updated_at: number | null; bytes: number } | null): BackupInfo | null {
  if (!row || row.revision === 0 || row.updated_at === null) return null;
  return { revision: row.revision, updatedAt: row.updated_at, bytes: row.bytes };
}

async function readBackupInfo(db: D1Database, accountId: string): Promise<BackupInfo | null> {
  const row = await db
    .prepare('SELECT revision, updated_at, bytes FROM backups WHERE account_id = ?1')
    .bind(accountId)
    .first<{ revision: number; updated_at: number | null; bytes: number }>();
  return backupInfo(row);
}

/** The session the request's bearer token names, kept alive for another 180 days; null when there is none. */
async function session(request: Request, deps: Deps): Promise<Session | null> {
  const m = /^Bearer ([A-Za-z0-9_-]{20,100})$/.exec(request.headers.get('authorization') ?? '');
  if (!m) return null;
  const tokenHash = await sha256Hex(m[1]);
  const now = deps.now();
  const row = await deps.env.DB.prepare(
    `SELECT s.account_id, s.expires_at, a.provider, a.created_at
       FROM sessions s JOIN accounts a ON a.id = s.account_id
      WHERE s.token_hash = ?1 AND s.expires_at > ?2`,
  )
    .bind(tokenHash, now)
    .first<{ account_id: string; expires_at: number; provider: string; created_at: number }>();
  if (!row) return null;
  // Slide the expiry at most once a day, so a backup does not also write the session.
  if (row.expires_at - now < SESSION_MS - DAY) {
    await deps.env.DB.prepare('UPDATE sessions SET expires_at = ?1 WHERE token_hash = ?2').bind(now + SESSION_MS, tokenHash).run();
  }
  return { accountId: row.account_id, provider: row.provider as Provider, createdAt: row.created_at, tokenHash };
}

type SignIn = { provider: Provider; identityToken: string; nonce: string; authorizationCode: string | null; create: boolean };

function parseSignIn(body: unknown): SignIn | null {
  if (!body || typeof body !== 'object') return null;
  const b = body as Record<string, unknown>;
  if (!isProvider(b.provider)) return null;
  if (typeof b.identityToken !== 'string' || b.identityToken.length === 0 || b.identityToken.length > 8192) return null;
  if (typeof b.nonce !== 'string' || !/^[A-Za-z0-9_-]{16,128}$/.test(b.nonce)) return null;
  if (b.authorizationCode !== undefined && (typeof b.authorizationCode !== 'string' || b.authorizationCode.length > 2048)) return null;
  if (b.create !== undefined && typeof b.create !== 'boolean') return null;
  return {
    provider: b.provider,
    identityToken: b.identityToken,
    nonce: b.nonce,
    authorizationCode: typeof b.authorizationCode === 'string' && b.authorizationCode ? b.authorizationCode : null,
    create: b.create !== false,
  };
}

/**
 * Sign-in. The identity token must pass every check in identity.ts, and its nonce is accepted
 * once. A person signing in for the first time gets an account, unless the app asked only to
 * find one (`create: false`). For Apple, the sign-in's one-time code is exchanged for the token
 * that revokes the sign-in before the account is made, so every Apple account can be revoked.
 */
async function signIn(request: Request, deps: Deps): Promise<Response> {
  const { env } = deps;
  if (await limited(env.SIGN_IN_LIMITER, request.headers.get('cf-connecting-ip') ?? 'unknown')) {
    return error(429, 'busy', BUSY, BUSY_HEADERS);
  }
  const read = await readJson(request, 16 * 1024);
  const body = read.ok ? parseSignIn(read.value) : null;
  if (!body) return error(400, 'bad-sign-in');

  const config = identityConfig(env, body.provider);
  const test = testMode(env);
  const apple = appleCredentials(env);
  // Outside the test mode an Apple account needs the key that exchanges and revokes its sign-in,
  // and the secret that seals the revoking token.
  const appleReady = test || (apple !== null && !!env.ACCOUNT_SECRET);
  if (!config || (body.provider === 'apple' && !appleReady)) return error(503, 'not-configured');

  const findKey: KeyFinder = deps.identityKeys ?? (test ? testKeys : publishedKeys(deps.fetch, deps.now));
  const now = deps.now();
  const check = await checkIdentityToken(body.identityToken, await sha256Hex(body.nonce), config, findKey, now);
  if (!check.ok) {
    if (check.reason === 'keys-unavailable') return error(503, 'provider-unavailable');
    return error(401, 'bad-token', { reason: check.reason });
  }

  const db = env.DB;
  const nonceHash = await sha256Hex(body.nonce);
  const used = await db
    .prepare('INSERT INTO sign_in_nonces (nonce_hash, expires_at) VALUES (?1, ?2) ON CONFLICT (nonce_hash) DO NOTHING')
    .bind(nonceHash, check.expiresAt + NONCE_KEEP_MS)
    .run();
  if (used.meta.changes === 0) return error(409, 'nonce-used');

  const find = () =>
    db
      .prepare('SELECT id, provider, created_at FROM accounts WHERE provider = ?1 AND subject = ?2')
      .bind(body.provider, check.subject)
      .first<{ id: string; provider: string; created_at: number }>();
  let account = await find();
  let created = false;
  if (!account) {
    if (!body.create) return error(404, 'no-account');
    let appleToken: string | null = null;
    if (body.provider === 'apple' && !test) {
      if (!body.authorizationCode) return error(400, 'bad-sign-in');
      const refresh = await exchangeCode(deps.fetch, apple!, body.authorizationCode, now);
      if (!refresh) return error(503, 'provider-unavailable');
      appleToken = await seal(env.ACCOUNT_SECRET!, refresh);
    }
    const id = crypto.randomUUID();
    // Two phones signing in to a new account at once both land on the one the first made.
    const [insert] = await db.batch([
      db
        .prepare(
          `INSERT INTO accounts (id, provider, subject, created_at, apple_token) VALUES (?1, ?2, ?3, ?4, ?5)
           ON CONFLICT (provider, subject) DO NOTHING`,
        )
        .bind(id, body.provider, check.subject, now, appleToken),
      db
        .prepare('INSERT INTO backups (account_id, revision, updated_at, bytes, parts) SELECT ?1, 0, NULL, 0, 0 WHERE EXISTS (SELECT 1 FROM accounts WHERE id = ?1)')
        .bind(id),
    ]);
    created = insert.meta.changes > 0;
    account = await find();
    if (!account) return error(503, 'provider-unavailable');
  }

  const token = randomToken();
  await db
    .prepare('INSERT INTO sessions (token_hash, account_id, created_at, expires_at) VALUES (?1, ?2, ?3, ?4)')
    .bind(await sha256Hex(token), account.id, now, now + SESSION_MS)
    .run();
  const answer: SignInAnswer = { session: token, account: accountInfo(account), backup: await readBackupInfo(db, account.id) };
  return json(answer, { status: created ? 201 : 200 });
}

async function gzip(text: string): Promise<Uint8Array> {
  const stream = new Blob([text]).stream().pipeThrough(new CompressionStream('gzip'));
  return new Uint8Array(await new Response(stream).arrayBuffer());
}

async function gunzip(bytes: Uint8Array<ArrayBuffer>): Promise<string> {
  const stream = new Blob([bytes]).stream().pipeThrough(new DecompressionStream('gzip'));
  return new Response(stream).text();
}

/** D1 hands a BLOB back as an ArrayBuffer or, on older runtimes, an array of byte values. */
function blobBytes(value: unknown): Uint8Array {
  if (value instanceof ArrayBuffer) return new Uint8Array(value);
  if (ArrayBuffer.isView(value)) return new Uint8Array(value.buffer, value.byteOffset, value.byteLength);
  return Uint8Array.from(value as number[]);
}

async function getBackup(s: Session, deps: Deps): Promise<Response> {
  const db = deps.env.DB;
  const [meta, parts] = await db.batch([
    db.prepare('SELECT revision, updated_at, bytes, parts FROM backups WHERE account_id = ?1').bind(s.accountId),
    db.prepare('SELECT part, data FROM backup_parts WHERE account_id = ?1 ORDER BY part').bind(s.accountId),
  ]);
  const row = (meta.results as { revision: number; updated_at: number | null; bytes: number; parts: number }[])[0];
  const info = backupInfo(row ?? null);
  if (!info) return error(404, 'no-backup');
  const chunks = (parts.results as { part: number; data: unknown }[]).map((p) => blobBytes(p.data));
  if (chunks.length !== row.parts) return error(503, 'busy', BUSY, BUSY_HEADERS);
  const joined = new Uint8Array(chunks.reduce((n, c) => n + c.length, 0));
  let at = 0;
  for (const c of chunks) {
    joined.set(c, at);
    at += c.length;
  }
  const text = await gunzip(joined);
  // The stored JSON goes out as it is, without parsing it again.
  return new Response(`{"revision":${info.revision},"updatedAt":${info.updatedAt},"bytes":${info.bytes},"backup":${text}}`, {
    headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' },
  });
}

/**
 * Replaces the backup, only if it is still at `baseRevision`: a phone that missed another
 * phone's upload is told the current revision (409) and merges before it tries again. The whole
 * write is one D1 batch, a transaction: every statement first checks the revision, and the last
 * one moves it on, so a stale upload changes nothing.
 */
async function putBackup(request: Request, s: Session, deps: Deps): Promise<Response> {
  const read = await readJson(request, MAX_BACKUP_BYTES + BODY_OVERHEAD);
  if (!read.ok) return read.tooLarge ? error(413, 'backup-too-large', { maxBytes: MAX_BACKUP_BYTES }) : error(400, 'bad-backup');
  const body = read.value as { baseRevision?: unknown; backup?: unknown } | null;
  const base = body?.baseRevision;
  const backup = body?.backup;
  if (typeof base !== 'number' || !Number.isInteger(base) || base < 0) return error(400, 'bad-backup');
  if (!backup || typeof backup !== 'object' || Array.isArray(backup) || typeof (backup as { format?: unknown }).format !== 'number') {
    return error(400, 'bad-backup');
  }
  const text = JSON.stringify(backup);
  const bytes = new TextEncoder().encode(text).length;
  if (bytes > MAX_BACKUP_BYTES) return error(413, 'backup-too-large', { maxBytes: MAX_BACKUP_BYTES });

  const packed = await gzip(text);
  const parts: Uint8Array[] = [];
  for (let at = 0; at < packed.length; at += PART_BYTES) parts.push(packed.slice(at, at + PART_BYTES));

  const db = deps.env.DB;
  const now = deps.now();
  const still = 'EXISTS (SELECT 1 FROM backups WHERE account_id = ?1 AND revision = ?2)';
  const results = await db.batch([
    db.prepare(`DELETE FROM backup_parts WHERE account_id = ?1 AND ${still}`).bind(s.accountId, base),
    ...parts.map((data, i) =>
      db.prepare(`INSERT INTO backup_parts (account_id, part, data) SELECT ?1, ?3, ?4 WHERE ${still}`).bind(s.accountId, base, i, data),
    ),
    db
      .prepare('UPDATE backups SET revision = ?2 + 1, updated_at = ?3, bytes = ?4, parts = ?5 WHERE account_id = ?1 AND revision = ?2')
      .bind(s.accountId, base, now, bytes, parts.length),
  ]);
  if (results[results.length - 1].meta.changes === 0) {
    const current = await readBackupInfo(db, s.accountId);
    return error(409, 'conflict', { revision: current?.revision ?? 0 });
  }
  const info: BackupInfo = { revision: base + 1, updatedAt: now, bytes };
  return json(info);
}

async function signOut(s: Session, deps: Deps): Promise<Response> {
  await deps.env.DB.prepare('DELETE FROM sessions WHERE token_hash = ?1').bind(s.tokenHash).run();
  return json({ status: 'signed-out' });
}

/** Waits before the next try to revoke: a minute, doubling, at most a day. */
function retryDelay(attempts: number): number {
  return Math.min(60_000 * 2 ** Math.max(attempts - 1, 0), DAY);
}

/**
 * Tries to revoke one queued Apple sign-in. Revoked (or a token that can no longer be read) clears
 * the row; otherwise it waits for the scheduled job's next try.
 */
async function revokeQueued(env: Env, deps: Pick<Deps, 'fetch'>, row: { id: number; apple_token: string; attempts: number }, now: number): Promise<'revoked' | 'retry' | 'dropped'> {
  const db = env.DB;
  const apple = appleCredentials(env);
  const refresh = env.ACCOUNT_SECRET ? await open(env.ACCOUNT_SECRET, row.apple_token) : null;
  if (env.ACCOUNT_SECRET && refresh === null) {
    // Sealed with a secret this server no longer has: no try can ever send it.
    console.error('apple revocation dropped: the token cannot be opened with ACCOUNT_SECRET', { id: row.id });
    await db.prepare('DELETE FROM apple_revocations WHERE id = ?1').bind(row.id).run();
    return 'dropped';
  }
  const result = apple && refresh ? await revokeToken(deps.fetch, apple, refresh, now) : 'retry';
  if (result === 'revoked') {
    await db.prepare('DELETE FROM apple_revocations WHERE id = ?1').bind(row.id).run();
    return 'revoked';
  }
  const attempts = row.attempts + 1;
  await db
    .prepare('UPDATE apple_revocations SET attempts = ?2, next_at = ?3 WHERE id = ?1')
    .bind(row.id, attempts, now + retryDelay(attempts))
    .run();
  return 'retry';
}

/**
 * Deletes the account, its backup and every session in one transaction, queueing its Apple
 * sign-in to be revoked in that same transaction, then revokes it at once. When Apple does not
 * answer, the scheduled job tries again; the account is gone either way.
 */
async function deleteAccount(s: Session, deps: Deps): Promise<Response> {
  const db = deps.env.DB;
  const now = deps.now();
  const [queued] = await db.batch([
    db
      .prepare(
        `INSERT INTO apple_revocations (apple_token, attempts, next_at)
         SELECT apple_token, 0, ?2 FROM accounts WHERE id = ?1 AND apple_token IS NOT NULL RETURNING id, apple_token, attempts`,
      )
      .bind(s.accountId, now),
    db.prepare('DELETE FROM backup_parts WHERE account_id = ?1').bind(s.accountId),
    db.prepare('DELETE FROM backups WHERE account_id = ?1').bind(s.accountId),
    db.prepare('DELETE FROM sessions WHERE account_id = ?1').bind(s.accountId),
    db.prepare('DELETE FROM accounts WHERE id = ?1').bind(s.accountId),
  ]);
  const row = (queued.results as { id: number; apple_token: string; attempts: number }[])[0];
  if (row) await revokeQueued(deps.env, deps, row, now);
  return json({ status: 'deleted' });
}

/** The test mode's stand-in for a provider's sign-in sheet: an identity token for a named test person. */
async function testIdentity(request: Request, deps: Deps): Promise<Response> {
  const read = await readJson(request, 4096);
  const b = (read.ok ? read.value : null) as { provider?: unknown; subject?: unknown; nonceHash?: unknown } | null;
  if (!b || !isProvider(b.provider) || typeof b.subject !== 'string' || !TEST_SUBJECT.test(b.subject)) return error(400, 'bad-sign-in');
  if (typeof b.nonceHash !== 'string' || !/^[0-9a-f]{64}$/.test(b.nonceHash)) return error(400, 'bad-sign-in');
  const config = identityConfig(deps.env, b.provider);
  if (!config) return error(503, 'not-configured');
  const identityToken = await testIdentityToken(config, b.provider, b.subject, b.nonceHash, deps.now());
  return json({ identityToken, authorizationCode: b.provider === 'apple' ? 'test-code' : undefined });
}

/** True when this module answers `path`. */
export function isAccountPath(path: string): boolean {
  return path === '/v1/account' || path.startsWith('/v1/account/');
}

export async function handleAccount(request: Request, path: string, deps: Deps): Promise<Response> {
  const method = request.method;
  if (path === '/v1/account/sign-in') {
    if (method !== 'POST') return error(405, 'method-not-allowed');
    return signIn(request, deps);
  }
  if (path === '/v1/account/test-identity') {
    if (!testMode(deps.env)) return error(404, 'no-such-route');
    if (method !== 'POST') return error(405, 'method-not-allowed');
    return testIdentity(request, deps);
  }

  const routes: Record<string, string[]> = {
    '/v1/account': ['GET', 'DELETE'],
    '/v1/account/backup': ['GET', 'PUT'],
    '/v1/account/sign-out': ['POST'],
  };
  const methods = routes[path];
  if (!methods) return error(404, 'no-such-route');
  if (!methods.includes(method)) return error(405, 'method-not-allowed');

  const s = await session(request, deps);
  if (!s) return error(401, 'signed-out');
  if (await limited(deps.env.ACCOUNT_LIMITER, s.accountId)) return error(429, 'busy', BUSY, BUSY_HEADERS);

  if (path === '/v1/account') {
    if (method === 'DELETE') return deleteAccount(s, deps);
    const account: AccountInfo = { id: s.accountId, provider: s.provider, createdAt: s.createdAt };
    return json({ account, backup: await readBackupInfo(deps.env.DB, s.accountId) });
  }
  if (path === '/v1/account/backup') return method === 'PUT' ? putBackup(request, s, deps) : getBackup(s, deps);
  return signOut(s, deps);
}

/** How many queued Apple revocations one run of the scheduled job tries. */
const REVOKE_BATCH = 10;

/**
 * The scheduled job's part: forget expired sessions and nonces, and try again to revoke the Apple
 * sign-ins of deleted accounts that Apple did not confirm at the time.
 */
export async function tidyAccounts(env: Env, deps: Pick<Deps, 'fetch'>, now: number): Promise<{ revoked: number; waiting: number }> {
  const db = env.DB;
  await db.batch([
    db.prepare('DELETE FROM sessions WHERE expires_at <= ?1').bind(now),
    db.prepare('DELETE FROM sign_in_nonces WHERE expires_at <= ?1').bind(now),
  ]);
  const { results } = await db
    .prepare('SELECT id, apple_token, attempts FROM apple_revocations WHERE next_at <= ?1 ORDER BY next_at LIMIT ?2')
    .bind(now, REVOKE_BATCH)
    .all<{ id: number; apple_token: string; attempts: number }>();
  let revoked = 0;
  let waiting = 0;
  for (const row of results) {
    const result = await revokeQueued(env, deps, row, now);
    if (result === 'revoked') revoked++;
    if (result === 'retry') waiting++;
  }
  return { revoked, waiting };
}
