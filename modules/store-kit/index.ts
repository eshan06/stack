/**
 * StoreKit 2 on iOS (ios/StoreKitModule.swift), for builds without a RevenueCat key. Null where
 * the native module is not in the build (Jest, or a build without it).
 */
import { requireOptionalNativeModule, type EventSubscription } from 'expo';

export type NativePeriod = { unit: 'day' | 'week' | 'month' | 'year'; value: number };

export type NativeProduct = {
  id: string;
  displayName: string;
  displayPrice: string;
  price: number;
  currency: string;
  period?: NativePeriod;
  introEligible?: boolean;
  intro?: { mode: string; period: NativePeriod; periodCount: number; displayPrice: string };
};

export type NativeStatus = {
  active: boolean;
  ever: boolean;
  productId?: string;
  expiresAt?: number;
  willRenew?: boolean;
  trial?: boolean;
  sandbox?: boolean;
};

type StoreKitNative = {
  products(ids: string[]): Promise<NativeProduct[]>;
  purchase(id: string): Promise<'purchased' | 'cancelled' | 'pending' | 'unverified' | 'unavailable'>;
  status(ids: string[]): Promise<NativeStatus>;
  restore(ids: string[]): Promise<NativeStatus>;
  manage(): Promise<boolean>;
  /** Debug simulator builds only: forget every local test purchase, cancel renewal, or end the subscription now. */
  localTesting(action: 'reset' | 'cancel' | 'expire', ids: string[]): Promise<boolean>;
  addListener(event: 'onChange', listener: () => void): EventSubscription;
};

export const storeKit = requireOptionalNativeModule<StoreKitNative>('StackStoreKit');
