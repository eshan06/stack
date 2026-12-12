/**
 * What the app keeps on this phone, in AsyncStorage, under these keys (the scan log is in SQLite,
 * src/data/scanLogStore.ts). Someone who signs in also keeps a backup with the API
 * (src/data/account/); the session that signs the phone in is in the Keychain, not here.
 */
import AsyncStorage from '@react-native-async-storage/async-storage';

export const KEYS = {
  /** The last good rules from the API, with their ETag. Not personal. */
  rules: 'stack.rules.v1',
  /** The last good swap catalog from the API, with its ETag. Not personal. */
  catalog: 'stack.catalog.v1',
  /** The avoid list. */
  avoidList: 'stack.avoid-list.v1',
  /** Recent lookups, newest first. */
  recent: 'stack.recent.v1',
  /** Onboarding done, its answers, the last subscription status the store gave, the reminder answer. */
  access: 'stack.access.v1',
  /** Development builds only: a stand-in subscription status for tests (src/data/devPass.ts). */
  devPass: 'stack.dev-pass.v1',
  /** Development builds only: true while the store seed's made-up catalog is in use (src/data/storeWorld.ts). */
  devStoreWorld: 'stack.dev-store-world.v1',
  /** Privacy, Share usage and crash reports: absent means on, the default (src/data/telemetry.ts). */
  telemetry: 'stack.telemetry.v1',
  /** The signed-in account and its backup's revision; absent when signed out (src/data/account/accountStore.ts). */
  account: 'stack.account.v1',
  /** A swap pick whose store opened, until "Did you buy it?" is asked (src/features/swaps/buyCheck.ts). */
  buy: 'stack.buy.v1',
} as const;

export async function readJson<T>(key: string): Promise<T | null> {
  try {
    const raw = await AsyncStorage.getItem(key);
    return raw === null ? null : (JSON.parse(raw) as T);
  } catch {
    return null;
  }
}

export async function writeJson(key: string, value: unknown): Promise<void> {
  await AsyncStorage.setItem(key, JSON.stringify(value));
}

export async function remove(...keys: string[]): Promise<void> {
  await AsyncStorage.multiRemove(keys);
}
