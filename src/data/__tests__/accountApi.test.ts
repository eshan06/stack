/**
 * Public behavior: the app reads the API's account answers (worker/src/accounts.ts) the way they
 * are sent. Oracle: the routes' statuses and bodies, as worker/test/accounts.test.ts pins them.
 * Rejects: a signed-out answer read as the API being down, a 409 conflict read as a failure, and
 * a session token sent anywhere but the Authorization header.
 */
import { backupOf } from './support/accountFakes';
import { deleteAccount, getAccount, getBackup, putBackup, signIn, signOut } from '../account/accountApi';
import { API_URL } from '../api';

function response(status: number, body: unknown): Response {
  return { status, ok: status >= 200 && status < 300, json: async () => body } as Response;
}

const online = async () => true;
const offline = async () => false;
const account = { id: 'acct_1', provider: 'apple', createdAt: 1 };
const info = { revision: 3, updatedAt: 99, bytes: 120 };
const SIGN_IN = { provider: 'apple' as const, identityToken: 'token', nonce: 'n'.repeat(32), create: true };

describe('signing in', () => {
  it('posts the token and reads the session', async () => {
    const fetchImpl = jest.fn().mockResolvedValue(response(201, { session: 's'.repeat(43), account, backup: null }));
    expect(await signIn(SIGN_IN, { fetchImpl, isOnline: online })).toEqual({
      kind: 'signed-in',
      answer: { session: 's'.repeat(43), account, backup: null },
    });
    const [url, init] = fetchImpl.mock.calls[0];
    expect(url).toBe(`${API_URL}/v1/account/sign-in`);
    expect(init.method).toBe('POST');
    expect(JSON.parse(init.body)).toEqual(SIGN_IN);
    expect(init.headers.authorization).toBeUndefined();
  });

  it.each([
    [404, { status: 'no-account' }, { kind: 'no-account' }],
    [503, { status: 'not-configured' }, { kind: 'not-configured' }],
    [401, { status: 'bad-token', reason: 'expired' }, { kind: 'refused', status: 'bad-token' }],
    [409, { status: 'nonce-used' }, { kind: 'refused', status: 'nonce-used' }],
    [429, { status: 'busy' }, { kind: 'busy' }],
    [503, { status: 'provider-unavailable' }, { kind: 'down' }],
    [200, { session: 7 }, { kind: 'down' }],
  ])('reads %i %j', async (status, body, expected) => {
    expect(await signIn(SIGN_IN, { fetchImpl: jest.fn().mockResolvedValue(response(status, body)), isOnline: online })).toEqual(expected);
  });

  it('tells offline from the API being down', async () => {
    const fetchImpl = jest.fn().mockRejectedValue(new TypeError('Network request failed'));
    expect(await signIn(SIGN_IN, { fetchImpl, isOnline: offline })).toEqual({ kind: 'offline' });
    expect(await signIn(SIGN_IN, { fetchImpl, isOnline: online })).toEqual({ kind: 'down' });
  });
});

describe('the signed-in routes', () => {
  it('send the session only as a bearer token', async () => {
    const fetchImpl = jest.fn().mockResolvedValue(response(200, { account, backup: info }));
    expect(await getAccount('session-token', { fetchImpl, isOnline: online })).toEqual({ kind: 'account', account, backup: info });
    const [url, init] = fetchImpl.mock.calls[0];
    expect(url).toBe(`${API_URL}/v1/account`);
    expect(url).not.toContain('session-token');
    expect(init.headers.authorization).toBe('Bearer session-token');
  });

  it('read a session the API no longer knows as signed out', async () => {
    const fetchImpl = jest.fn().mockResolvedValue(response(401, { status: 'signed-out' }));
    expect(await getAccount('s', { fetchImpl, isOnline: online })).toEqual({ kind: 'signed-out' });
    expect(await getBackup('s', { fetchImpl, isOnline: online })).toEqual({ kind: 'signed-out' });
    expect(await deleteAccount('s', { fetchImpl, isOnline: online })).toEqual({ kind: 'signed-out' });
  });

  it('read the backup, none, and one from a newer app', async () => {
    const b = backupOf(['1']);
    const got = jest.fn().mockResolvedValue(response(200, { ...info, backup: JSON.parse(JSON.stringify(b)) }));
    expect(await getBackup('s', { fetchImpl: got, isOnline: online })).toEqual({ kind: 'backup', backup: b, info });
    const none = jest.fn().mockResolvedValue(response(404, { status: 'no-backup' }));
    expect(await getBackup('s', { fetchImpl: none, isOnline: online })).toEqual({ kind: 'none' });
    const newer = jest.fn().mockResolvedValue(response(200, { ...info, backup: { format: 2 } }));
    expect(await getBackup('s', { fetchImpl: newer, isOnline: online })).toEqual({ kind: 'unreadable' });
  });

  it('save a backup on top of a revision, and read a conflict and a backup too large', async () => {
    const b = backupOf(['1']);
    const saved = jest.fn().mockResolvedValue(response(200, info));
    expect(await putBackup('s', 2, b, { fetchImpl: saved, isOnline: online })).toEqual({ kind: 'saved', info });
    const [, init] = saved.mock.calls[0];
    expect(init.method).toBe('PUT');
    expect(JSON.parse(init.body)).toEqual({ baseRevision: 2, backup: b });
    const conflict = jest.fn().mockResolvedValue(response(409, { status: 'conflict', revision: 4 }));
    expect(await putBackup('s', 2, b, { fetchImpl: conflict, isOnline: online })).toEqual({ kind: 'conflict', revision: 4 });
    const big = jest.fn().mockResolvedValue(response(413, { status: 'backup-too-large', maxBytes: 10 }));
    expect(await putBackup('s', 2, b, { fetchImpl: big, isOnline: online })).toEqual({ kind: 'too-large' });
  });

  it('sign out and delete', async () => {
    const ok = jest.fn().mockResolvedValue(response(200, { status: 'signed-out' }));
    expect(await signOut('s', { fetchImpl: ok, isOnline: online })).toEqual({ kind: 'done' });
    expect(ok.mock.calls[0][0]).toBe(`${API_URL}/v1/account/sign-out`);
    const deleted = jest.fn().mockResolvedValue(response(200, { status: 'deleted' }));
    expect(await deleteAccount('s', { fetchImpl: deleted, isOnline: online })).toEqual({ kind: 'done' });
    expect(deleted.mock.calls[0][1].method).toBe('DELETE');
  });
});
