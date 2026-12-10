/**
 * The optional account's working parts, outside React (Account.tsx shows them): who is signed in,
 * signing in and out, deleting the account, and when the backup routine (sync.ts) runs:
 * - a moment after the last of a burst of changes to the scan log, the avoid list or the answers;
 * - at launch, and when the app comes back to the front (at most once a minute), checking first
 *   whether another phone backed up meanwhile;
 * - right after signing in, which takes in any backup the account already has;
 * - a minute after a try that could not reach the API.
 * One routine runs at a time, in order.
 */
import type { BackupInfo, Provider } from '../../core/account';
import { BACKUP_FORMAT, mergeBackups, mergeSettings, NO_ANSWERS, normalize, type Backup, type BackupAnswers, type BackupLog } from '../../core/backup';
import type { AvoidList } from '../../core/clean';
import type { TelemetryEvent } from '../telemetry';
import type { AccountOutcome, BackupOutcome, DoneOutcome, PutOutcome, SignInOutcome } from './accountApi';
import type { SavedAccount } from './accountStore';
import type { CredentialOutcome } from './providers';
import { syncBackup, type SyncLocal, type SyncResult } from './sync';

export type AccountView =
  | { status: 'loading' }
  | { status: 'signed-out' }
  | { status: 'signed-in'; id: string; provider: Provider; backedUpAt: number | null };

/** Where a sign-in starts: Save your progress, Profile, or Welcome's "Already have an account?". */
export type SignInFrom = 'onboarding' | 'profile' | 'welcome';

export type SignInResult =
  | { kind: 'signed-in'; backup: BackupInfo | null }
  /** The person closed Apple's or Google's sheet: nothing to say. */
  | { kind: 'cancelled' }
  /** Welcome only: no account for this Apple ID or Google account. */
  | { kind: 'no-account' }
  | { kind: 'failed' };

export type Signed = { account: SavedAccount; session: string };

/** The settings a backup keeps, as the app holds them now. */
export type Settings = { avoid: AvoidList; answers: BackupAnswers };

/** The parts of the app the engine reads and writes. */
export type EngineDeps = {
  api: {
    signIn: (body: { provider: Provider; identityToken: string; nonce: string; authorizationCode?: string; create: boolean }) => Promise<SignInOutcome>;
    getAccount: (session: string) => Promise<AccountOutcome>;
    getBackup: (session: string) => Promise<BackupOutcome>;
    putBackup: (session: string, baseRevision: number, backup: Backup) => Promise<PutOutcome>;
    signOut: (session: string) => Promise<DoneOutcome>;
    deleteAccount: (session: string) => Promise<DoneOutcome>;
  };
  store: {
    load: () => Promise<Signed | null>;
    saveSession: (session: string, account: SavedAccount) => Promise<void>;
    saveAccount: (account: SavedAccount) => Promise<void>;
    forget: () => Promise<void>;
  };
  /** The scan log's rows, or null when this phone cannot open it. */
  log: () => Promise<{ exportLog: () => Promise<BackupLog>; mergeLog: (merge: (mine: BackupLog) => BackupLog) => Promise<BackupLog> } | null>;
  credential: (provider: Provider) => Promise<CredentialOutcome>;
  hash: (text: string) => Promise<string>;
  track: (event: TelemetryEvent) => void;
  now: () => number;
};

/** What the app does when a backup brings settings in, and when the account changes. */
export type EngineHost = {
  replaceAvoidList: (avoid: AvoidList) => void;
  restoreAnswers: (answers: BackupAnswers) => void;
  /** Ties the subscription to the account (RevenueCat), or unties it. */
  identify: (accountId: string | null) => Promise<void>;
};

/** A change is backed up this long after the last one in a burst. */
export const AFTER_CHANGE_MS = 2000;
/** A backup that could not reach the API tries again after this long. */
export const RETRY_MS = 60_000;
/** Coming back to the front checks the backup at most this often. */
export const FRONT_CHECK_MS = 60_000;
/** Sign-out waits at most this long for a waiting change to be backed up. */
export const SIGN_OUT_FLUSH_MS = 5000;

const NO_HOST: EngineHost = { replaceAvoidList: () => {}, restoreAnswers: () => {}, identify: async () => {} };

export class AccountEngine {
  private view: AccountView = { status: 'loading' };
  private readonly listeners = new Set<() => void>();
  private signed: Signed | null = null;
  private settings: Settings = { avoid: { picked: [], switchedOff: [] }, answers: NO_ANSWERS };
  private host: EngineHost = NO_HOST;
  private chain: Promise<unknown> = Promise.resolve();
  private latest: Promise<SyncResult> | null = null;
  private changeTimer: ReturnType<typeof setTimeout> | null = null;
  private retryTimer: ReturnType<typeof setTimeout> | null = null;
  private lastFrontCheck = 0;
  private started = false;

  constructor(private readonly deps: EngineDeps) {}

  // For useSyncExternalStore: arrow functions, so they can be passed as they are.
  readonly subscribe = (listener: () => void): (() => void) => {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  };
  readonly getView = (): AccountView => this.view;

  /** The session token while signed in, for the few calls outside the account that need one (sharing a label). */
  readonly session = (): string | null => this.signed?.session ?? null;

  setHost(host: EngineHost): void {
    this.host = host;
  }

  /** The app's settings now; a change to them is backed up shortly after. */
  setSettings(settings: Settings): void {
    const changed = JSON.stringify(settings) !== JSON.stringify(this.settings);
    this.settings = settings;
    if (changed) this.changed();
  }

  /** At launch, once: the saved sign-in, then a check of the backup. */
  async start(): Promise<void> {
    if (this.started) return;
    this.started = true;
    const saved = await this.deps.store.load();
    // Signed in meanwhile (a fast tap): that sign-in stands.
    if (this.signed) return;
    this.signed = saved;
    this.show(saved ? this.signedInView(saved.account) : { status: 'signed-out' });
    if (saved) void this.runSync(true);
  }

  /** The scan log or a setting changed: back up once the burst is over. */
  changed(): void {
    if (!this.signed) return;
    this.clearChangeTimer();
    this.changeTimer = setTimeout(() => {
      this.changeTimer = null;
      void this.runSync(false);
    }, AFTER_CHANGE_MS);
  }

  /** The app came back to the front: another phone may have backed up meanwhile. */
  foreground(): void {
    if (!this.signed) return;
    const now = this.deps.now();
    if (now - this.lastFrontCheck < FRONT_CHECK_MS) return;
    this.lastFrontCheck = now;
    void this.runSync(true);
  }

  /** Opens the provider's sheet and signs in. Welcome finds an account but never makes one. */
  async signIn(provider: Provider, from: SignInFrom): Promise<SignInResult> {
    const got = await this.deps.credential(provider);
    if (got.kind !== 'credential') {
      if (got.kind === 'failed') this.deps.track({ name: 'account', props: { action: 'sign-in', provider, where: from, result: 'provider-failed' } });
      return { kind: got.kind === 'cancelled' ? 'cancelled' : 'failed' };
    }
    const c = got.credential;
    const out = await this.deps.api.signIn({
      provider,
      identityToken: c.identityToken,
      nonce: c.nonce,
      authorizationCode: c.authorizationCode,
      create: from !== 'welcome',
    });
    this.deps.track({ name: 'account', props: { action: 'sign-in', provider, where: from, result: out.kind } });
    if (out.kind === 'no-account') return { kind: 'no-account' };
    if (out.kind !== 'signed-in') return { kind: 'failed' };
    const { session, account, backup } = out.answer;
    const record: SavedAccount = { id: account.id, provider: account.provider, createdAt: account.createdAt, revision: 0, backedUpAt: null, hash: null };
    // Signed in as someone else before: that session ends here.
    const before = this.signed;
    if (before) void this.deps.api.signOut(before.session);
    this.clearTimers();
    await this.deps.store.saveSession(session, record);
    this.signed = { session, account: record };
    this.show({ status: 'signed-in', id: record.id, provider: record.provider, backedUpAt: backup?.updatedAt ?? null });
    void this.host.identify(record.id);
    // Takes in the account's backup, if it has one, and backs up what this phone holds.
    void this.runSync(true);
    return { kind: 'signed-in', backup };
  }

  /** The backup routine started last, or a new one: Bringing your stack back waits on it. */
  whenSynced(): Promise<SyncResult> {
    return this.latest ?? this.runSync(true);
  }

  /**
   * Waits for the sign-in's backup to come down. When nothing came down (offline, down, busy, from a newer
   * app), signs out again so trying again starts clean, and says which notice Welcome shows.
   */
  async restore(): Promise<{ kind: 'restored' } | { kind: 'failed'; notice: 'restore-failed' | 'restore-newer' }> {
    const result = await this.whenSynced();
    if (result.kind === 'synced' || result.kind === 'unchanged') return { kind: 'restored' };
    // The backup came down and only the upload after it was refused: the stack is back, and the
    // routine's own retry sends the rest.
    if (result.kind !== 'signed-out' && 'took' in result && result.took) return { kind: 'restored' };
    await this.signOut();
    return { kind: 'failed', notice: result.kind === 'unreadable' ? 'restore-newer' : 'restore-failed' };
  }

  /** Backs up anything waiting (a few seconds at most), then signs out; the phone keeps its copy. */
  async signOut(): Promise<void> {
    const now = this.signed;
    if (!now) return;
    if (this.changeTimer) {
      this.clearChangeTimer();
      let timer: ReturnType<typeof setTimeout> | undefined;
      const waited = new Promise<void>((resolve) => {
        timer = setTimeout(resolve, SIGN_OUT_FLUSH_MS);
      });
      await Promise.race([this.runSync(false), waited]);
      clearTimeout(timer);
    }
    await this.endLocally();
    void this.deps.api.signOut(now.session);
    void this.host.identify(null);
    this.deps.track({ name: 'account', props: { action: 'sign-out', provider: now.account.provider, result: 'done' } });
  }

  /** Deletes the account and its backup on the API, then signs out. */
  async deleteAccount(): Promise<DoneOutcome> {
    const now = this.signed;
    if (!now) return { kind: 'done' };
    const out = await this.deps.api.deleteAccount(now.session);
    this.deps.track({ name: 'account', props: { action: 'delete', provider: now.account.provider, result: out.kind } });
    // Already gone (deleted on another phone): the same as deleted here.
    if (out.kind !== 'done' && out.kind !== 'signed-out') return out;
    await this.endLocally();
    void this.host.identify(null);
    return { kind: 'done' };
  }

  /** Stops the timers: the provider is gone. */
  dispose(): void {
    this.clearTimers();
  }

  private readonly local: SyncLocal = {
    read: async () => {
      const log = await this.deps.log();
      if (!log) throw new Error('scan log unavailable');
      return normalize({ format: BACKUP_FORMAT, log: await log.exportLog(), settings: this.settings });
    },
    absorb: async (remote: Backup) => {
      const log = await this.deps.log();
      if (!log) throw new Error('scan log unavailable');
      const now = this.settings;
      const rows = await log.mergeLog((mine) => mergeBackups({ format: BACKUP_FORMAT, log: mine, settings: now }, remote).log);
      const settings = mergeSettings(this.settings, remote.settings);
      // Taken in here first, so the routine's next read already has them.
      const before = this.settings;
      this.settings = settings;
      if (JSON.stringify(settings.avoid) !== JSON.stringify(before.avoid)) this.host.replaceAvoidList(settings.avoid);
      if (JSON.stringify(settings.answers) !== JSON.stringify(before.answers)) this.host.restoreAnswers(settings.answers);
      return { format: BACKUP_FORMAT, log: rows, settings };
    },
  };

  private runSync(checkRemote: boolean): Promise<SyncResult> {
    const next = this.chain.then(() => this.syncOnce(checkRemote));
    this.chain = next.catch(() => {});
    this.latest = next;
    return next;
  }

  private async syncOnce(checkRemote: boolean): Promise<SyncResult> {
    const now = this.signed;
    if (!now) return { kind: 'unchanged' };
    const { session, account } = now;
    const { api } = this.deps;
    let result: SyncResult;
    try {
      result = await syncBackup(
        { revision: account.revision, hash: account.hash, backedUpAt: account.backedUpAt },
        {
          getAccount: () => api.getAccount(session),
          getBackup: () => api.getBackup(session),
          putBackup: (revision, backup) => api.putBackup(session, revision, backup),
        },
        this.local,
        this.deps.hash,
        checkRemote,
      );
    } catch (e) {
      console.warn('backup failed', e);
      result = { kind: 'down' };
    }
    // Signed out or in again meanwhile: this result is for a session that is gone.
    if (this.signed?.session !== session) return result;
    if (result.kind === 'synced') {
      const next = { ...this.signed.account, ...result.point };
      this.signed = { session, account: next };
      await this.deps.store.saveAccount(next);
      this.show(this.signedInView(next));
    } else if (result.kind === 'signed-out') {
      // The API no longer knows this session: the account was deleted on another phone, or the
      // session ran out. The phone keeps its copy.
      await this.endLocally();
      void this.host.identify(null);
    } else if (result.kind === 'offline' || result.kind === 'down' || result.kind === 'busy') {
      if (this.retryTimer) clearTimeout(this.retryTimer);
      this.retryTimer = setTimeout(() => {
        this.retryTimer = null;
        void this.runSync(true);
      }, RETRY_MS);
    }
    return result;
  }

  private async endLocally(): Promise<void> {
    this.signed = null;
    this.latest = null;
    this.clearTimers();
    this.show({ status: 'signed-out' });
    await this.deps.store.forget();
  }

  private signedInView(account: SavedAccount): AccountView {
    return { status: 'signed-in', id: account.id, provider: account.provider, backedUpAt: account.backedUpAt };
  }

  private show(view: AccountView): void {
    this.view = view;
    this.listeners.forEach((listener) => listener());
  }

  private clearChangeTimer(): void {
    if (this.changeTimer) clearTimeout(this.changeTimer);
    this.changeTimer = null;
  }

  private clearTimers(): void {
    this.clearChangeTimer();
    if (this.retryTimer) clearTimeout(this.retryTimer);
    this.retryTimer = null;
  }
}
