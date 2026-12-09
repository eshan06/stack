/** The subscription through StoreKit 2 directly: local StoreKit testing, or a build without RevenueCat. */
import { storeKit, type NativePeriod, type NativeProduct, type NativeStatus } from '../../../modules/store-kit';
import { ALL_PLAN_IDS, PLAN_IDS, type Entitlement, type Period, type StoreProduct } from '../../core/plans';
import type { SubscriptionStore } from './types';

function period(p: NativePeriod | undefined): Period | null {
  return p ? { unit: p.unit, value: p.value } : null;
}

export function fromNativeProduct(p: NativeProduct): StoreProduct | null {
  const recurring = period(p.period);
  if (!recurring) return null;
  const trial = p.introEligible && p.intro?.mode === 'free' ? period(p.intro.period) : null;
  return { id: p.id, displayPrice: p.displayPrice, price: p.price, currency: p.currency, period: recurring, trial };
}

export function fromNativeStatus(s: NativeStatus): Entitlement {
  if (!s.active) return { active: false, ever: s.ever };
  return { active: true, ever: true, productId: s.productId, expiresAt: s.expiresAt, willRenew: s.willRenew, trial: s.trial };
}

export function storeKitStore(): SubscriptionStore | null {
  const native = storeKit;
  if (!native) return null;
  return {
    name: 'storekit',
    async plans() {
      const products = await native.products(ALL_PLAN_IDS);
      const find = (id: string) => {
        const p = products.find((x) => x.id === id);
        return p ? fromNativeProduct(p) : null;
      };
      const yearly = find(PLAN_IDS.yearly);
      const monthly = find(PLAN_IDS.monthly);
      return yearly && monthly ? { yearly, monthly } : null;
    },
    async purchase(plan) {
      const result = await native.purchase(PLAN_IDS[plan]);
      if (result === 'purchased' || result === 'cancelled' || result === 'pending') return result;
      return 'failed';
    },
    async status() {
      return fromNativeStatus(await native.status(ALL_PLAN_IDS));
    },
    async restore() {
      return fromNativeStatus(await native.restore(ALL_PLAN_IDS));
    },
    async manage() {
      await native.manage();
    },
    onChange(listener) {
      const sub = native.addListener('onChange', listener);
      return () => sub.remove();
    },
    // StoreKit ties purchases to the Apple Account, not to ours.
    async identify() {},
  };
}
