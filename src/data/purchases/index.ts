/**
 * Picks where the subscription is sold, once, from the build's configuration:
 * RevenueCat when EXPO_PUBLIC_REVENUECAT_IOS_KEY is set; otherwise StoreKit 2 directly, which is
 * what local StoreKit testing uses; otherwise (Jest, or a build without either) no store, so the
 * paywall says it cannot reach the App Store.
 */
import { Platform } from 'react-native';

import { NO_ENTITLEMENT } from '../../core/plans';
import { revenueCatStore } from './revenueCat';
import { storeKitStore } from './storeKit';
import type { SubscriptionStore } from './types';

export type { PurchaseResult, SubscriptionStore } from './types';

const NONE: SubscriptionStore = {
  name: 'none',
  plans: async () => null,
  purchase: async () => 'failed',
  status: async () => NO_ENTITLEMENT,
  restore: async () => NO_ENTITLEMENT,
  manage: async () => {},
  onChange: () => () => {},
  identify: async () => {},
};

let chosen: SubscriptionStore | null = null;

export function subscriptionStore(): SubscriptionStore {
  if (chosen) return chosen;
  const key = Platform.OS === 'ios' ? process.env.EXPO_PUBLIC_REVENUECAT_IOS_KEY : undefined;
  chosen = key ? revenueCatStore(key) : (storeKitStore() ?? NONE);
  return chosen;
}
