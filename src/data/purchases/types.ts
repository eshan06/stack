import type { Entitlement, PlanKey, Plans } from '../../core/plans';

export type PurchaseResult = 'purchased' | 'cancelled' | 'pending' | 'failed';

/**
 * Where the subscription is sold. The app never talks to a store directly; screens use the
 * Access state (src/data/Access.tsx), which uses one of these.
 */
export type SubscriptionStore = {
  name: 'revenuecat' | 'storekit' | 'none';
  /** Both plans as the store prices them for this person; null when the store has not got them. */
  plans(): Promise<Plans | null>;
  purchase(plan: PlanKey): Promise<PurchaseResult>;
  status(): Promise<Entitlement>;
  /** Asks the store for this Apple Account's purchases again. */
  restore(): Promise<Entitlement>;
  /** Opens the store's own screen to change plan or cancel. */
  manage(): Promise<void>;
  /** Called when a renewal, cancellation, refund or purchase elsewhere changes the status. */
  onChange(listener: () => void): () => void;
};
