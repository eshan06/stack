/**
 * An in-memory account API and phone for the backup tests, keeping the API's own rules
 * (worker/src/accounts.ts): a backup is saved only on top of the revision it names, each save
 * moves the revision on by one, and a session the API does not know is signed out.
 */
import { BACKUP_FORMAT, EMPTY_LOG, mergeBackups, NO_ANSWERS, normalize, type Backup, type BackupScan } from '../../../core/backup';
import type { AccountOutcome, BackupOutcome, DoneOutcome, Failure, PutOutcome, SignInOutcome } from '../../account/accountApi';
import type { SyncLocal } from '../../account/sync';

export const scanAt = (code: string, at: number): BackupScan => ({
  code,
  mode: 'food',
  at,
  offset: 0,
  source: 'usda',
  clean: 80,
  gains: 60,
  safetyPassed: null,
  safetyTotal: null,
  rulesVersion: '1.2.0',
});

export const backupOf = (codes: string[], avoid: string[] = []): Backup =>
  normalize({
    format: BACKUP_FORMAT,
    log: { ...EMPTY_LOG, scans: codes.map((c, i) => scanAt(c, 1000 + i)) },
    settings: { avoid: { picked: avoid, switchedOff: [] }, answers: NO_ANSWERS },
  });

export class FakeServer {
  revision = 0;
  updatedAt = 0;
  backup: Backup | null = null;
  sessions = new Set<string>();
  accounts = new Map<string, string>();
  puts: { baseRevision: number; backup: Backup }[] = [];
  /** The next calls' failure, if any. */
  failing: Failure | null = null;
  clock = 10_000;
  /** Runs just before a save is applied: another phone saving first. */
  beforePut: (() => void) | null = null;

  info() {
    return { revision: this.revision, updatedAt: this.updatedAt, bytes: this.backup ? JSON.stringify(this.backup).length : 0 };
  }

  save(backup: Backup) {
    this.revision += 1;
    this.updatedAt = ++this.clock;
    this.backup = backup;
  }

  api(session: string) {
    return {
      getAccount: async (): Promise<AccountOutcome> => {
        if (this.failing) return this.failing;
        if (!this.sessions.has(session)) return { kind: 'signed-out' };
        return { kind: 'account', account: { id: 'acct', provider: 'apple', createdAt: 1 }, backup: this.revision ? this.info() : null };
      },
      getBackup: async (): Promise<BackupOutcome> => {
        if (this.failing) return this.failing;
        if (!this.sessions.has(session)) return { kind: 'signed-out' };
        if (!this.backup) return { kind: 'none' };
        return { kind: 'backup', backup: JSON.parse(JSON.stringify(this.backup)) as Backup, info: this.info() };
      },
      putBackup: async (baseRevision: number, backup: Backup): Promise<PutOutcome> => {
        if (this.failing) return this.failing;
        if (!this.sessions.has(session)) return { kind: 'signed-out' };
        this.beforePut?.();
        this.beforePut = null;
        this.puts.push({ baseRevision, backup });
        if (baseRevision !== this.revision) return { kind: 'conflict', revision: this.revision };
        this.save(JSON.parse(JSON.stringify(backup)) as Backup);
        return { kind: 'saved', info: this.info() };
      },
    };
  }

  /** The engine's whole API. */
  engineApi() {
    return {
      signIn: async (body: { provider: 'apple' | 'google'; create: boolean; identityToken: string }): Promise<SignInOutcome> => {
        if (this.failing) return this.failing;
        const known = this.accounts.get(body.identityToken);
        if (!known && !body.create) return { kind: 'no-account' };
        this.accounts.set(body.identityToken, 'acct');
        const session = `session-${this.sessions.size + 1}`;
        this.sessions.add(session);
        return {
          kind: 'signed-in',
          answer: { session, account: { id: 'acct', provider: body.provider, createdAt: 1 }, backup: this.revision ? this.info() : null },
        };
      },
      getAccount: (s: string) => this.api(s).getAccount(),
      getBackup: (s: string) => this.api(s).getBackup(),
      putBackup: (s: string, r: number, b: Backup) => this.api(s).putBackup(r, b),
      signOut: async (s: string): Promise<DoneOutcome> => {
        this.sessions.delete(s);
        return { kind: 'done' };
      },
      deleteAccount: async (s: string): Promise<DoneOutcome> => {
        if (this.failing) return this.failing;
        if (!this.sessions.has(s)) return { kind: 'signed-out' };
        this.sessions.clear();
        this.accounts.clear();
        this.backup = null;
        this.revision = 0;
        return { kind: 'done' };
      },
    };
  }
}

/** A phone's data, as the backup routine reads and merges it. */
export class FakePhone implements SyncLocal {
  constructor(public data: Backup = backupOf([])) {}
  read = async () => this.data;
  absorb = async (remote: Backup) => {
    this.data = mergeBackups(this.data, remote);
    return this.data;
  };
}

export const sha = async (text: string) => `h${text.length}:${[...text].reduce((h, c) => (h * 31 + c.charCodeAt(0)) >>> 0, 7)}`;
