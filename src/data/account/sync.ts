/**
 * Keeping the backup and this phone in step. One routine does it all, whether just signed in,
 * after a change, at launch or on a new phone:
 *
 * 1. If the backup may have moved on since this phone last matched it (another phone saved, or
 *    this phone has just signed in), read it and take it in: rows merge, nothing is lost
 *    (core/backup.ts).
 * 2. Upload what this phone now holds, naming the revision it is based on. If another phone saved
 *    in between, the API refuses (409), and the routine goes back to step 1.
 *
 * When this phone's data hashes the same as the backup it last matched, nothing is sent. The hash is
 * of canonical JSON (core/backup.ts), so rows built in a different order of keys hash the same.
 */
import type { BackupInfo } from '../../core/account';
import { canonicalJson, isEmptyBackup, type Backup } from '../../core/backup';
import type { AccountOutcome, BackupOutcome, Failure, PutOutcome } from './accountApi';

/** What the routine needs from the API, signed in. */
export type SyncApi = {
  getAccount: () => Promise<AccountOutcome>;
  getBackup: () => Promise<BackupOutcome>;
  putBackup: (baseRevision: number, backup: Backup) => Promise<PutOutcome>;
};

/** What the routine needs from this phone. */
export type SyncLocal = {
  /** Everything this phone would back up, as it is now. */
  read: () => Promise<Backup>;
  /** Takes the backup in, merged with what this phone holds, and answers what the phone now holds. */
  absorb: (backup: Backup) => Promise<Backup>;
};

/** Where this phone stands with the backup: the revision it last matched and that backup's hash. */
export type SyncPoint = { revision: number; hash: string | null; backedUpAt: number | null };

export type SyncResult =
  | { kind: 'synced'; point: SyncPoint; info: BackupInfo | null; took: boolean }
  | { kind: 'unchanged' }
  /** The backup is from a newer app: this phone leaves it alone. */
  | { kind: 'unreadable' }
  | { kind: 'too-large'; took?: true }
  | (Failure & { took?: true });

/** How many times a refused upload (another phone saved first) is merged and tried again. */
const TRIES = 3;

export async function syncBackup(
  point: SyncPoint,
  api: SyncApi,
  local: SyncLocal,
  hash: (text: string) => Promise<string>,
  /** Ask the API whether the backup moved on first: at launch, on coming back to the front, after signing in. */
  checkRemote: boolean,
): Promise<SyncResult> {
  let revision = point.revision;
  let stale = false;
  let took = false;
  if (checkRemote) {
    const account = await api.getAccount();
    if (account.kind !== 'account') return account;
    stale = (account.backup?.revision ?? 0) !== revision;
  }
  for (let attempt = 0; attempt < TRIES; attempt++) {
    let mine: Backup;
    if (stale) {
      const remote = await api.getBackup();
      if (remote.kind === 'backup') {
        mine = await local.absorb(remote.backup);
        took = true;
        revision = remote.info.revision;
        const text = canonicalJson(mine);
        // Nothing here the backup lacks: this phone now matches it.
        if (text === canonicalJson(remote.backup)) {
          return { kind: 'synced', point: { revision, hash: await hash(text), backedUpAt: remote.info.updatedAt }, info: remote.info, took };
        }
      } else if (remote.kind === 'none') {
        mine = await local.read();
        revision = 0;
      } else {
        return remote;
      }
    } else {
      mine = await local.read();
    }
    // A phone with nothing on it never makes an account's first backup: no empty backup to restore.
    if (revision === 0 && isEmptyBackup(mine)) return { kind: 'unchanged' };
    const digest = await hash(canonicalJson(mine));
    if (!stale && digest === point.hash && revision === point.revision) return { kind: 'unchanged' };
    const put = await api.putBackup(revision, mine);
    if (put.kind === 'saved') {
      return { kind: 'synced', point: { revision: put.info.revision, hash: digest, backedUpAt: put.info.updatedAt }, info: put.info, took };
    }
    if (put.kind !== 'conflict') return took ? { ...put, took } : put;
    stale = true;
  }
  return took ? { kind: 'busy', took } : { kind: 'busy' };
}
