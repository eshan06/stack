import type { Entitlement, PlanKey } from '../core/plans';
import type { PurchaseResult, SubscriptionStore } from './purchases/types';

/** Buys a plan and reads the status after it. A purchase whose status read fails still reports 'purchased', with no entitlement. */
export async function runPurchase(
  store: Pick<SubscriptionStore, 'purchase' | 'status'>,
  plan: PlanKey,
): Promise<{ result: PurchaseResult; entitlement: Entitlement | null }> {
  let result: PurchaseResult = 'failed';
  try {
    result = await store.purchase(plan);
    if (result !== 'purchased') return { result, entitlement: null };
    return { result, entitlement: await store.status() };
  } catch (err) {
    console.warn('purchase failed', err);
    return { result, entitlement: null };
  }
}
