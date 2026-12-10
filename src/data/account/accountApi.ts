/**
 * The API's account routes (worker/src/accounts.ts): sign-in, the backup, sign-out and deletion.
 * Every call answers an outcome, never throws: `offline` when the phone has no connection,
 * `down` when the API did not answer or answered something unexpected.
 */
import NetInfo from '@react-native-community/netinfo';

import type { AccountInfo, BackupInfo, SignInAnswer, SignInBody } from '../../core/account';
import { parseBackup, type Backup } from '../../core/backup';
import { API_URL } from '../api';

export type Failure = { kind: 'offline' } | { kind: 'down' } | { kind: 'signed-out' } | { kind: 'busy' };

export type SignInOutcome =
  | { kind: 'signed-in'; answer: SignInAnswer }
  | { kind: 'no-account' }
  /** The API has not been set up for this provider (no Apple key or Google client yet). */
  | { kind: 'not-configured' }
  /** The provider's token was refused: never the person's fault, so it reads as a failure to sign in. */
  | { kind: 'refused'; status: string }
  | Failure;

export type BackupOutcome = { kind: 'backup'; backup: Backup; info: BackupInfo } | { kind: 'none' } | { kind: 'unreadable' } | Failure;
export type PutOutcome = { kind: 'saved'; info: BackupInfo } | { kind: 'conflict'; revision: number } | { kind: 'too-large' } | Failure;
export type AccountOutcome = { kind: 'account'; account: AccountInfo; backup: BackupInfo | null } | Failure;
export type DoneOutcome = { kind: 'done' } | Failure;

export type ApiOptions = { fetchImpl?: typeof fetch; isOnline?: () => Promise<boolean> };

const TIMEOUT_MS = 15_000;
/** A backup can be a few megabytes on a slow connection. */
const BACKUP_TIMEOUT_MS = 60_000;

async function phoneIsOnline(): Promise<boolean> {
  const state = await NetInfo.fetch();
  return state.isConnected !== false && state.isInternetReachable !== false;
}

async function failure(options: ApiOptions): Promise<Failure> {
  const online = await (options.isOnline ?? phoneIsOnline)().catch(() => true);
  return online ? { kind: 'down' } : { kind: 'offline' };
}

type Answer = { status: number; body: Record<string, unknown> | null };

async function call(
  path: string,
  init: { method: string; session?: string; body?: unknown },
  options: ApiOptions,
  timeoutMs = TIMEOUT_MS,
): Promise<Answer | Failure> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  const headers: Record<string, string> = { accept: 'application/json' };
  if (init.body !== undefined) headers['content-type'] = 'application/json';
  if (init.session) headers.authorization = `Bearer ${init.session}`;
  try {
    const res = await (options.fetchImpl ?? fetch)(`${API_URL}${path}`, {
      method: init.method,
      headers,
      body: init.body === undefined ? undefined : JSON.stringify(init.body),
      signal: controller.signal,
    });
    let body: Record<string, unknown> | null = null;
    try {
      const parsed: unknown = await res.json();
      body = parsed && typeof parsed === 'object' ? (parsed as Record<string, unknown>) : null;
    } catch {
      body = null;
    }
    if (res.status === 401 && body?.status === 'signed-out') return { kind: 'signed-out' };
    if (res.status === 429) return { kind: 'busy' };
    return { status: res.status, body };
  } catch {
    return failure(options);
  } finally {
    clearTimeout(timer);
  }
}

const isFailure = (a: Answer | Failure): a is Failure => 'kind' in a;

function backupInfo(v: unknown): BackupInfo | null {
  if (!v || typeof v !== 'object') return null;
  const b = v as Record<string, unknown>;
  return typeof b.revision === 'number' && typeof b.updatedAt === 'number' && typeof b.bytes === 'number'
    ? { revision: b.revision, updatedAt: b.updatedAt, bytes: b.bytes }
    : null;
}

function accountInfo(v: unknown): AccountInfo | null {
  if (!v || typeof v !== 'object') return null;
  const a = v as Record<string, unknown>;
  return typeof a.id === 'string' && (a.provider === 'apple' || a.provider === 'google') && typeof a.createdAt === 'number'
    ? { id: a.id, provider: a.provider, createdAt: a.createdAt }
    : null;
}

export async function signIn(body: SignInBody, options: ApiOptions = {}): Promise<SignInOutcome> {
  const a = await call('/v1/account/sign-in', { method: 'POST', body }, options);
  if (isFailure(a)) return a;
  if (a.status === 200 || a.status === 201) {
    const account = accountInfo(a.body?.account);
    const session = a.body?.session;
    if (!account || typeof session !== 'string') return { kind: 'down' };
    return { kind: 'signed-in', answer: { session, account, backup: backupInfo(a.body?.backup) } };
  }
  const status = String(a.body?.status ?? a.status);
  if (a.status === 404 && status === 'no-account') return { kind: 'no-account' };
  if (status === 'not-configured') return { kind: 'not-configured' };
  if (a.status === 400 || a.status === 401 || a.status === 409) return { kind: 'refused', status };
  return { kind: 'down' };
}

export async function getAccount(session: string, options: ApiOptions = {}): Promise<AccountOutcome> {
  const a = await call('/v1/account', { method: 'GET', session }, options);
  if (isFailure(a)) return a;
  const account = accountInfo(a.body?.account);
  if (a.status !== 200 || !account) return { kind: 'down' };
  return { kind: 'account', account, backup: backupInfo(a.body?.backup) };
}

export async function getBackup(session: string, options: ApiOptions = {}): Promise<BackupOutcome> {
  const a = await call('/v1/account/backup', { method: 'GET', session }, options, BACKUP_TIMEOUT_MS);
  if (isFailure(a)) return a;
  if (a.status === 404) return { kind: 'none' };
  const info = backupInfo(a.body);
  if (a.status !== 200 || !info) return { kind: 'down' };
  const backup = parseBackup(a.body?.backup);
  return backup ? { kind: 'backup', backup, info } : { kind: 'unreadable' };
}

export async function putBackup(session: string, baseRevision: number, backup: Backup, options: ApiOptions = {}): Promise<PutOutcome> {
  const a = await call('/v1/account/backup', { method: 'PUT', session, body: { baseRevision, backup } }, options, BACKUP_TIMEOUT_MS);
  if (isFailure(a)) return a;
  if (a.status === 409 && typeof a.body?.revision === 'number') return { kind: 'conflict', revision: a.body.revision };
  if (a.status === 413) return { kind: 'too-large' };
  const info = backupInfo(a.body);
  return a.status === 200 && info ? { kind: 'saved', info } : { kind: 'down' };
}

export async function signOut(session: string, options: ApiOptions = {}): Promise<DoneOutcome> {
  const a = await call('/v1/account/sign-out', { method: 'POST', session }, options);
  if (isFailure(a)) return a;
  return a.status === 200 ? { kind: 'done' } : { kind: 'down' };
}

export async function deleteAccount(session: string, options: ApiOptions = {}): Promise<DoneOutcome> {
  const a = await call('/v1/account', { method: 'DELETE', session }, options);
  if (isFailure(a)) return a;
  return a.status === 200 ? { kind: 'done' } : { kind: 'down' };
}
