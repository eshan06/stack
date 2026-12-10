/**
 * The signed-in account, as this phone keeps it. The session token, which signs the phone in, is
 * in the iOS Keychain (expo-secure-store), readable only while the phone is unlocked and never
 * copied to another phone or a backup. Everything else, nothing secret, is in AsyncStorage.
 *
 * The Keychain outlives deleting the app, but AsyncStorage does not: a session found without its
 * account record is a previous install's, and is forgotten, so a reinstalled app starts signed
 * out, on Welcome, as on a new phone.
 */
import * as SecureStore from 'expo-secure-store';

import { isProvider, type Provider } from '../../core/account';
import { KEYS, readJson, remove, writeJson } from '../storage';

const SESSION_KEY = 'stack.session.v1';
const SECURE: SecureStore.SecureStoreOptions = { keychainAccessible: SecureStore.WHEN_UNLOCKED_THIS_DEVICE_ONLY };

export type SavedAccount = {
  id: string;
  provider: Provider;
  createdAt: number;
  /** The backup revision this phone last matched; 0 before the first. */
  revision: number;
  /** When the backup this phone last matched was saved, by the API's clock. */
  backedUpAt: number | null;
  /** SHA-256 of that backup's JSON: when this phone's data still hashes the same, there is nothing to upload. */
  hash: string | null;
};

export function parseSavedAccount(v: unknown): SavedAccount | null {
  if (!v || typeof v !== 'object') return null;
  const a = v as Record<string, unknown>;
  if (typeof a.id !== 'string' || !isProvider(a.provider) || typeof a.createdAt !== 'number') return null;
  return {
    id: a.id,
    provider: a.provider,
    createdAt: a.createdAt,
    revision: typeof a.revision === 'number' ? a.revision : 0,
    backedUpAt: typeof a.backedUpAt === 'number' ? a.backedUpAt : null,
    hash: typeof a.hash === 'string' ? a.hash : null,
  };
}

/** The account and its session, or null when signed out. */
export async function loadAccount(): Promise<{ account: SavedAccount; session: string } | null> {
  const account = parseSavedAccount(await readJson(KEYS.account));
  let session: string | null = null;
  try {
    session = await SecureStore.getItemAsync(SESSION_KEY, SECURE);
  } catch {
    session = null;
  }
  if (account && session) return { account, session };
  // Half of a sign-in (a previous install's session, or a record whose session is gone) is none.
  await forgetAccount();
  return null;
}

export async function saveSession(session: string, account: SavedAccount): Promise<void> {
  await SecureStore.setItemAsync(SESSION_KEY, session, SECURE);
  await writeJson(KEYS.account, account);
}

export async function saveAccount(account: SavedAccount): Promise<void> {
  await writeJson(KEYS.account, account);
}

export async function forgetAccount(): Promise<void> {
  await remove(KEYS.account);
  try {
    await SecureStore.deleteItemAsync(SESSION_KEY, SECURE);
  } catch {
    // Nothing stored.
  }
}
