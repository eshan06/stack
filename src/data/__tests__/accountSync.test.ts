import type { PutOutcome } from '../account/accountApi';
/**
 * Public behavior: signed in, the phone's data reaches the account's backup, and a backup another
 * phone saved comes back to this one, with nothing lost when both changed. Oracle: the API's rule
 * that a save names the revision it builds on (worker/src/accounts.ts), kept by FakeServer.
 * Rejects: an upload over another phone's newer backup, an empty phone making a backup, an upload
 * when nothing changed, and an endless retry.
 */
import { syncBackup, type SyncPoint } from '../account/sync';
import { backupOf, FakePhone, FakeServer, sha } from './support/accountFakes';

const START: SyncPoint = { revision: 0, hash: null, backedUpAt: null };

function signedIn() {
  const server = new FakeServer();
  server.sessions.add('s');
  return { server, api: server.api('s') };
}

describe('the first backup', () => {
  it("uploads what a phone already holds when it signs in to a new account", async () => {
    const { server, api } = signedIn();
    const phone = new FakePhone(backupOf(['1', '2']));
    const result = await syncBackup(START, api, phone, sha, true);
    expect(result).toMatchObject({ kind: 'synced', took: false, point: { revision: 1 } });
    expect(server.backup).toEqual(phone.data);
  });

  it('never makes a backup from a phone with nothing on it', async () => {
    const { server, api } = signedIn();
    expect(await syncBackup(START, api, new FakePhone(), sha, true)).toEqual({ kind: 'unchanged' });
    expect(server.puts).toEqual([]);
  });
});

describe('a new phone', () => {
  it("takes the account's backup in, and sends nothing back when it adds nothing", async () => {
    const { server, api } = signedIn();
    server.save(backupOf(['1', '2'], ['seed-oils']));
    const phone = new FakePhone();
    const result = await syncBackup(START, api, phone, sha, true);
    expect(result).toMatchObject({ kind: 'synced', took: true, point: { revision: 1, backedUpAt: server.updatedAt } });
    expect(phone.data).toEqual(server.backup);
    expect(server.puts).toEqual([]);
  });

  it('merges a phone that has its own data with the backup, and saves both', async () => {
    const { server, api } = signedIn();
    server.save(backupOf(['1']));
    const phone = new FakePhone(backupOf(['2']));
    const result = await syncBackup(START, api, phone, sha, true);
    expect(result).toMatchObject({ kind: 'synced', took: true, point: { revision: 2 } });
    expect(server.backup?.log.scans.map((s) => s.code)).toEqual(['1', '2']);
    expect(server.puts.map((p) => p.baseRevision)).toEqual([1]);
  });

  it("leaves a backup from a newer app alone", async () => {
    const { server, api } = signedIn();
    server.save(backupOf(['1']));
    const result = await syncBackup(START, { ...api, getBackup: async () => ({ kind: 'unreadable' }) }, new FakePhone(backupOf(['2'])), sha, true);
    expect(result).toEqual({ kind: 'unreadable' });
    expect(server.puts).toEqual([]);
  });
});

describe('after a change', () => {
  it('uploads once, then nothing until the data changes again', async () => {
    const { server, api } = signedIn();
    const phone = new FakePhone(backupOf(['1']));
    const first = await syncBackup(START, api, phone, sha, false);
    if (first.kind !== 'synced') throw new Error(first.kind);
    expect(await syncBackup(first.point, api, phone, sha, false)).toEqual({ kind: 'unchanged' });
    expect(await syncBackup(first.point, api, phone, sha, true)).toEqual({ kind: 'unchanged' });
    phone.data = backupOf(['1', '3']);
    expect(await syncBackup(first.point, api, phone, sha, false)).toMatchObject({ kind: 'synced', point: { revision: 2 } });
    expect(server.puts).toHaveLength(2);
  });

  it("merges another phone's newer backup in when its save is refused, then saves both", async () => {
    const { server, api } = signedIn();
    const phone = new FakePhone(backupOf(['1']));
    const first = await syncBackup(START, api, phone, sha, false);
    if (first.kind !== 'synced') throw new Error(first.kind);
    phone.data = backupOf(['1', '2']);
    // The other phone saves first.
    server.beforePut = () => server.save(backupOf(['1', '9']));
    const result = await syncBackup(first.point, api, phone, sha, false);
    expect(result).toMatchObject({ kind: 'synced', took: true, point: { revision: 3 } });
    expect(server.backup?.log.scans.map((s) => s.code)).toEqual(['1', '2', '9']);
    expect(phone.data).toEqual(server.backup);
  });

  it('gives up after three refusals in a row, as busy, to try again later', async () => {
    const { server, api } = signedIn();
    const phone = new FakePhone(backupOf(['1']));
    const racing = { ...api, putBackup: async () => ({ kind: 'conflict' as const, revision: server.revision }) };
    expect(await syncBackup(START, racing, phone, sha, false)).toEqual({ kind: 'busy' });
  });

  it('passes a failure on: offline, the API down, or signed out', async () => {
    const { server, api } = signedIn();
    const phone = new FakePhone(backupOf(['1']));
    server.failing = { kind: 'offline' };
    expect(await syncBackup(START, api, phone, sha, true)).toEqual({ kind: 'offline' });
    expect(await syncBackup(START, api, phone, sha, false)).toEqual({ kind: 'offline' });
    server.failing = null;
    server.sessions.clear();
    expect(await syncBackup(START, api, phone, sha, false)).toEqual({ kind: 'signed-out' });
    expect(await syncBackup(START, { ...api, putBackup: async () => ({ kind: 'too-large' }) }, phone, sha, false)).toEqual({ kind: 'too-large' });
  });

  it('says the backup came down when the upload after it is refused, and not when nothing came down', async () => {
    const { server, api } = signedIn();
    server.save(backupOf(['1']));
    const phone = new FakePhone(backupOf(['2']));
    const refused = { ...api, putBackup: async (): Promise<PutOutcome> => ({ kind: 'too-large' }) };
    expect(await syncBackup(START, refused, phone, sha, true)).toEqual({ kind: 'too-large', took: true });
    const down = { ...api, putBackup: async (): Promise<PutOutcome> => ({ kind: 'down' }) };
    expect(await syncBackup(START, down, new FakePhone(backupOf(['2'])), sha, true)).toEqual({ kind: 'down', took: true });
    const racing = { ...api, putBackup: async (): Promise<PutOutcome> => ({ kind: 'conflict', revision: server.revision }) };
    expect(await syncBackup(START, racing, new FakePhone(backupOf(['2'])), sha, true)).toEqual({ kind: 'busy', took: true });
    server.failing = { kind: 'down' };
    expect(await syncBackup(START, api, new FakePhone(backupOf(['2'])), sha, true)).toEqual({ kind: 'down' });
  });
});
