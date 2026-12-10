/**
 * Public behavior: signing in from Save your progress, Profile or Welcome, signing out and deleting
 * the account (approved accounts boards 2 to 18). Oracle: Amendment 6 and the boards' notes:
 * Welcome finds an account but never makes one; signing in uploads what is on the phone and takes
 * in the account's backup; sign-out keeps the phone's copy and backs up a waiting change first;
 * delete removes the server copy and signs out; the subscription follows the account. Rejects: a
 * Welcome sign-in that makes an empty account, a lost change at sign-out, and a phone left signed
 * in after the account is gone.
 */
import type { Provider } from '../../core/account';
import { AFTER_CHANGE_MS, AccountEngine, FRONT_CHECK_MS, RETRY_MS, type EngineDeps, type Signed } from '../account/engine';
import type { SavedAccount } from '../account/accountStore';
import { backupOf, FakeServer, sha } from './support/accountFakes';
import { BACKUP_FORMAT, EMPTY_LOG, mergeBackups, NO_ANSWERS, type Backup, type BackupLog } from '../../core/backup';

class FakeLog {
  rows: BackupLog = EMPTY_LOG;
  exportLog = async () => this.rows;
  mergeLog = async (merge: (mine: BackupLog) => BackupLog) => {
    this.rows = merge(this.rows);
    return this.rows;
  };
}

function setup(opts: { saved?: Signed | null; credential?: 'credential' | 'cancelled' | 'failed'; who?: string } = {}) {
  const server = new FakeServer();
  const log = new FakeLog();
  const stored: { signed: Signed | null } = { signed: opts.saved ?? null };
  const identified: (string | null)[] = [];
  const events: unknown[] = [];
  const avoidSet: unknown[] = [];
  const answersSet: unknown[] = [];
  let clock = 1_000_000;
  const deps: EngineDeps = {
    api: server.engineApi(),
    store: {
      load: async () => stored.signed,
      saveSession: async (session, account) => {
        stored.signed = { session, account };
      },
      saveAccount: async (account: SavedAccount) => {
        if (stored.signed) stored.signed = { ...stored.signed, account };
      },
      forget: async () => {
        stored.signed = null;
      },
    },
    log: async () => log,
    credential: async (provider: Provider) => {
      const kind = opts.credential ?? 'credential';
      if (kind !== 'credential') return { kind };
      return { kind, credential: { provider, identityToken: opts.who ?? 'person-1', nonce: 'n'.repeat(32) } };
    },
    hash: sha,
    track: (e) => events.push(e),
    now: () => clock,
  };
  const engine = new AccountEngine(deps);
  engine.setHost({
    replaceAvoidList: (a) => avoidSet.push(a),
    restoreAnswers: (a) => answersSet.push(a),
    identify: async (id) => {
      identified.push(id);
    },
  });
  return { engine, server, log, stored, identified, events, avoidSet, answersSet, tick: (ms: number) => (clock += ms) };
}

const settled = () => new Promise((resolve) => setImmediate(resolve));

beforeEach(() => jest.useFakeTimers({ doNotFake: ['setImmediate', 'nextTick'] }));
afterEach(() => jest.useRealTimers());

describe('signing in', () => {
  it('from Save your progress: makes the account, uploads the phone, and ties the subscription to it', async () => {
    const { engine, server, log, identified, stored } = setup();
    log.rows = backupOf(['1']).log;
    await engine.start();
    expect(engine.getView()).toEqual({ status: 'signed-out' });
    expect(await engine.signIn('apple', 'onboarding')).toEqual({ kind: 'signed-in', backup: null });
    expect(engine.getView()).toMatchObject({ status: 'signed-in', id: 'acct', provider: 'apple', backedUpAt: null });
    expect(identified).toEqual(['acct']);
    const synced = await engine.whenSynced();
    expect(synced).toMatchObject({ kind: 'synced', point: { revision: 1 } });
    expect(server.backup?.log.scans.map((s) => s.code)).toEqual(['1']);
    expect(engine.getView()).toMatchObject({ backedUpAt: server.updatedAt });
    expect(stored.signed?.account).toMatchObject({ revision: 1, backedUpAt: server.updatedAt });
  });

  it("from Welcome: brings the account's backup and settings back, and makes no account when there is none", async () => {
    const { engine, server, log, avoidSet } = setup({ who: 'person-2' });
    await engine.start();
    expect(await engine.signIn('google', 'welcome')).toEqual({ kind: 'no-account' });
    expect(engine.getView()).toEqual({ status: 'signed-out' });
    expect(server.accounts.size).toBe(0);

    server.accounts.set('person-2', 'acct');
    server.save(backupOf(['1', '2'], ['seed-oils']));
    const result = await engine.signIn('google', 'welcome');
    expect(result).toMatchObject({ kind: 'signed-in', backup: { revision: 1 } });
    expect(await engine.whenSynced()).toMatchObject({ kind: 'synced', took: true });
    expect(log.rows.scans.map((s) => s.code)).toEqual(['1', '2']);
    expect(avoidSet).toEqual([{ picked: ['seed-oils'], switchedOff: [] }]);
    // Nothing new on this phone: nothing sent back.
    expect(server.puts).toEqual([]);
  });

  it('says nothing when the sheet is closed, and fails when the provider or the API cannot be reached', async () => {
    expect(await setup({ credential: 'cancelled' }).engine.signIn('apple', 'profile')).toEqual({ kind: 'cancelled' });
    expect(await setup({ credential: 'failed' }).engine.signIn('apple', 'profile')).toEqual({ kind: 'failed' });
    const { engine, server } = setup();
    server.failing = { kind: 'offline' };
    expect(await engine.signIn('apple', 'profile')).toEqual({ kind: 'failed' });
    expect(engine.getView()).toEqual({ status: 'loading' });
  });
});

describe('bringing the stack back on a new phone', () => {
  it('reports restored and stays signed in when the backup comes down', async () => {
    const { engine, server, log } = setup({ who: 'person-2' });
    server.accounts.set('person-2', 'acct');
    server.save(backupOf(['1', '2']));
    await engine.signIn('google', 'welcome');
    expect(await engine.restore()).toEqual({ kind: 'restored' });
    expect(engine.getView()).toMatchObject({ status: 'signed-in' });
    expect(log.rows.scans.map((s) => s.code)).toEqual(['1', '2']);
  });

  it.each([
    ['too-large', false],
    ['busy', true],
    ['down', true],
    ['offline', true],
  ] as const)('keeps the person signed in when the backup came down and the upload was refused: %s', async (kind, retries) => {
    const { engine, server, log, stored } = setup({ who: 'person-2' });
    server.accounts.set('person-2', 'acct');
    server.save(backupOf(['1']));
    log.rows = backupOf(['2']).log;
    const real = server.api.bind(server);
    jest.spyOn(server, 'api').mockImplementation((session: string) => ({
      ...real(session),
      putBackup: async () => {
        if (kind === 'busy') return { kind: 'conflict' as const, revision: server.revision };
        return { kind };
      },
    }));
    await engine.signIn('google', 'welcome');
    expect(await engine.restore()).toEqual({ kind: 'restored' });
    expect(engine.getView()).toMatchObject({ status: 'signed-in' });
    expect(stored.signed).not.toBeNull();
    expect(log.rows.scans.map((s) => s.code).sort()).toEqual(['1', '2']);
    const before = server.puts.length;
    server.failing = null;
    jest.spyOn(server, 'api').mockImplementation(real);
    jest.advanceTimersByTime(RETRY_MS);
    await settled();
    await engine.whenSynced();
    if (retries) {
      expect(server.puts).toHaveLength(before + 1);
      expect(server.backup?.log.scans.map((s) => s.code).sort()).toEqual(['1', '2']);
    } else {
      expect(server.puts).toHaveLength(before);
      expect(server.backup?.log.scans.map((s) => s.code)).toEqual(['1']);
    }
  });

  it('signs out and says restore-failed when the backup cannot be downloaded', async () => {
    const { engine, server, stored } = setup({ who: 'person-2' });
    server.accounts.set('person-2', 'acct');
    server.save(backupOf(['1']));
    await engine.signIn('google', 'welcome');
    server.failing = { kind: 'down' };
    expect(await engine.restore()).toEqual({ kind: 'failed', notice: 'restore-failed' });
    expect(engine.getView()).toEqual({ status: 'signed-out' });
    expect(stored.signed).toBeNull();
  });

  it('signs out and says restore-newer when the backup is from a newer app', async () => {
    const { engine, server, stored } = setup({ who: 'person-2' });
    server.accounts.set('person-2', 'acct');
    server.save(backupOf(['1']));
    const real = server.api.bind(server);
    jest.spyOn(server, 'api').mockImplementation((session: string) => ({
      ...real(session),
      getBackup: async () => ({ kind: 'unreadable' as const }),
    }));
    await engine.signIn('google', 'welcome');
    expect(await engine.restore()).toEqual({ kind: 'failed', notice: 'restore-newer' });
    expect(engine.getView()).toEqual({ status: 'signed-out' });
    expect(stored.signed).toBeNull();
  });
});

describe('backing up', () => {
  it('a moment after the last of a burst of changes, once', async () => {
    const { engine, server, log } = setup();
    await engine.signIn('apple', 'profile');
    await engine.whenSynced();
    log.rows = backupOf(['1']).log;
    engine.changed();
    jest.advanceTimersByTime(AFTER_CHANGE_MS - 1);
    log.rows = backupOf(['1', '2']).log;
    engine.changed();
    jest.advanceTimersByTime(AFTER_CHANGE_MS);
    await engine.whenSynced();
    expect(server.puts).toHaveLength(1);
    expect(server.backup?.log.scans).toHaveLength(2);
  });

  it('settings changes count as changes', async () => {
    const { engine, server } = setup();
    await engine.signIn('apple', 'profile');
    await engine.whenSynced();
    engine.setSettings({ avoid: { picked: ['caffeine'], switchedOff: [] }, answers: NO_ANSWERS });
    jest.advanceTimersByTime(AFTER_CHANGE_MS);
    await engine.whenSynced();
    expect(server.backup?.settings.avoid.picked).toEqual(['caffeine']);
  });

  it('tries again a minute after the API could not be reached', async () => {
    const { engine, server, log } = setup();
    log.rows = backupOf(['1']).log;
    server.failing = null;
    await engine.signIn('apple', 'profile');
    server.failing = { kind: 'down' };
    // The sign-in's own backup fails.
    expect(await engine.whenSynced()).toEqual({ kind: 'down' });
    server.failing = null;
    jest.advanceTimersByTime(RETRY_MS);
    await settled();
    expect(await engine.whenSynced()).toMatchObject({ kind: 'synced' });
    expect(server.revision).toBe(1);
  });

  it('checks for another phone’s backup on coming to the front, at most once a minute', async () => {
    const { engine, server, log, tick } = setup();
    await engine.signIn('apple', 'profile');
    await engine.whenSynced();
    tick(FRONT_CHECK_MS);
    server.save(backupOf(['7']));
    engine.foreground();
    await engine.whenSynced();
    expect(log.rows.scans.map((s) => s.code)).toEqual(['7']);
    server.save(backupOf(['7', '8']));
    engine.foreground();
    await engine.whenSynced();
    expect(log.rows.scans.map((s) => s.code)).toEqual(['7']);
  });

  it('signs out by itself when the account was deleted on another phone, keeping the data', async () => {
    const { engine, server, log, identified, stored } = setup();
    log.rows = backupOf(['1']).log;
    await engine.signIn('apple', 'profile');
    await engine.whenSynced();
    server.sessions.clear();
    log.rows = backupOf(['1', '2']).log;
    engine.changed();
    jest.advanceTimersByTime(AFTER_CHANGE_MS);
    expect(await engine.whenSynced()).toEqual({ kind: 'signed-out' });
    expect(engine.getView()).toEqual({ status: 'signed-out' });
    expect(stored.signed).toBeNull();
    expect(identified).toEqual(['acct', null]);
    expect(log.rows.scans).toHaveLength(2);
  });
});

describe('at launch', () => {
  it('stays signed in and checks the backup', async () => {
    const saved: Signed = { session: 'session-1', account: { id: 'acct', provider: 'google', createdAt: 1, revision: 0, backedUpAt: null, hash: null } };
    const { engine, server } = setup({ saved });
    server.sessions.add('session-1');
    server.save(backupOf(['5']));
    await engine.start();
    expect(engine.getView()).toMatchObject({ status: 'signed-in', provider: 'google' });
    expect(await engine.whenSynced()).toMatchObject({ kind: 'synced', took: true });
  });
});

describe('signing out', () => {
  it('backs up a waiting change first, then keeps everything on the phone', async () => {
    const { engine, server, log, identified, stored } = setup();
    await engine.signIn('apple', 'profile');
    await engine.whenSynced();
    log.rows = backupOf(['1']).log;
    engine.changed();
    await engine.signOut();
    expect(server.backup?.log.scans.map((s) => s.code)).toEqual(['1']);
    expect(engine.getView()).toEqual({ status: 'signed-out' });
    expect(stored.signed).toBeNull();
    expect(identified).toEqual(['acct', null]);
    expect(log.rows.scans).toHaveLength(1);
    // Signed out, changes are not backed up.
    log.rows = backupOf(['1', '2']).log;
    engine.changed();
    jest.advanceTimersByTime(AFTER_CHANGE_MS);
    await settled();
    expect(server.backup?.log.scans).toHaveLength(1);
  });
});

describe('deleting the account', () => {
  it('deletes the server copy and signs out, keeping the phone’s', async () => {
    const { engine, server, log, identified } = setup();
    log.rows = backupOf(['1']).log;
    await engine.signIn('apple', 'profile');
    await engine.whenSynced();
    expect(await engine.deleteAccount()).toEqual({ kind: 'done' });
    expect(server.backup).toBeNull();
    expect(engine.getView()).toEqual({ status: 'signed-out' });
    expect(identified).toEqual(['acct', null]);
    expect(log.rows.scans).toHaveLength(1);
  });

  it('changes nothing when the API cannot be reached', async () => {
    const { engine, server } = setup();
    await engine.signIn('apple', 'profile');
    server.failing = { kind: 'offline' };
    expect(await engine.deleteAccount()).toEqual({ kind: 'offline' });
    expect(engine.getView()).toMatchObject({ status: 'signed-in' });
  });
});

describe('the merge into the phone', () => {
  it("keeps this phone's own settings over the backup's", async () => {
    const { engine, server, avoidSet } = setup();
    engine.setSettings({ avoid: { picked: ['caffeine'], switchedOff: [] }, answers: NO_ANSWERS });
    const theirs: Backup = { format: BACKUP_FORMAT, log: EMPTY_LOG, settings: { avoid: { picked: ['seed-oils'], switchedOff: [] }, answers: NO_ANSWERS } };
    server.save(mergeBackups(theirs, backupOf(['1'])));
    await engine.signIn('apple', 'onboarding');
    await engine.whenSynced();
    expect(avoidSet).toEqual([]);
    expect(server.backup?.settings.avoid.picked).toEqual(['caffeine']);
  });
});
