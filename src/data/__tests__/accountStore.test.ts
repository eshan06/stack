/**
 * Public behavior: a phone stays signed in across launches, and a reinstalled app starts signed
 * out, as on a new phone. Oracle: the iOS Keychain outlives deleting an app while AsyncStorage does
 * not (accountStore.ts). Rejects: a reinstall signed in to an account by a leftover Keychain
 * session, and a session stored where any backup or other phone could read it.
 */
import AsyncStorage from '@react-native-async-storage/async-storage';
import * as SecureStore from 'expo-secure-store';

import { forgetAccount, loadAccount, parseSavedAccount, saveAccount, saveSession, type SavedAccount } from '../account/accountStore';
import { KEYS } from '../storage';

const mockKeychain = new Map<string, string>();
jest.mock('expo-secure-store', () => ({
  WHEN_UNLOCKED_THIS_DEVICE_ONLY: 'when-unlocked-this-device-only',
  getItemAsync: jest.fn(async (key: string) => mockKeychain.get(key) ?? null),
  setItemAsync: jest.fn(async (key: string, value: string) => void mockKeychain.set(key, value)),
  deleteItemAsync: jest.fn(async (key: string) => void mockKeychain.delete(key)),
}));

const ACCOUNT: SavedAccount = { id: 'acct', provider: 'apple', createdAt: 1, revision: 0, backedUpAt: null, hash: null };

beforeEach(async () => {
  mockKeychain.clear();
  await AsyncStorage.clear();
  jest.clearAllMocks();
});

it('keeps the session in the Keychain, on this phone only, and the rest in AsyncStorage', async () => {
  await saveSession('secret-session', ACCOUNT);
  expect(SecureStore.setItemAsync).toHaveBeenCalledWith('stack.session.v1', 'secret-session', { keychainAccessible: SecureStore.WHEN_UNLOCKED_THIS_DEVICE_ONLY });
  expect(await AsyncStorage.getItem(KEYS.account)).not.toContain('secret-session');
  expect(await loadAccount()).toEqual({ account: ACCOUNT, session: 'secret-session' });
  await saveAccount({ ...ACCOUNT, revision: 2, backedUpAt: 5, hash: 'h' });
  expect(await loadAccount()).toEqual({ account: { ...ACCOUNT, revision: 2, backedUpAt: 5, hash: 'h' }, session: 'secret-session' });
});

it('starts a reinstalled app signed out, and forgets the leftover session', async () => {
  mockKeychain.set('stack.session.v1', 'left-over');
  expect(await loadAccount()).toBeNull();
  expect(mockKeychain.size).toBe(0);
});

it('forgets everything on sign-out', async () => {
  await saveSession('s', ACCOUNT);
  await forgetAccount();
  expect(await loadAccount()).toBeNull();
  expect(await AsyncStorage.getItem(KEYS.account)).toBeNull();
  expect(mockKeychain.size).toBe(0);
});

it('reads a saved record defensively', () => {
  expect(parseSavedAccount({ id: 'a', provider: 'google', createdAt: 1 })).toEqual({ id: 'a', provider: 'google', createdAt: 1, revision: 0, backedUpAt: null, hash: null });
  expect(parseSavedAccount({ id: 'a', provider: 'facebook', createdAt: 1 })).toBeNull();
  expect(parseSavedAccount(null)).toBeNull();
});
