/**
 * The subscription through RevenueCat (D15), when the build has a RevenueCat public iOS key in
 * EXPO_PUBLIC_REVENUECAT_IOS_KEY. The key is public (it ships in the app) but is not committed.
 * RevenueCat's "current" offering must hold the two plans as its annual and monthly packages,
 * and both must unlock the entitlement "pro" (README, "Subscriptions").
 */
import Purchases, {
  INTRO_ELIGIBILITY_STATUS,
  PURCHASES_ERROR_CODE,
  type CustomerInfo,
  type PurchasesPackage,
  type PurchasesStoreProduct,
} from 'react-native-purchases';

import { ENTITLEMENT, PLAN_IDS, parsePeriod, type Entitlement, type PlanKey, type StoreProduct } from '../../core/plans';
import type { SubscriptionStore } from './types';

export function fromCustomerInfo(info: CustomerInfo): Entitlement {
  const active = info.entitlements.active[ENTITLEMENT];
  const ever = !!info.entitlements.all[ENTITLEMENT];
  if (!active) return { active: false, ever };
  const expires = active.expirationDate ? Date.parse(active.expirationDate) : NaN;
  return {
    active: true,
    ever: true,
    productId: active.productIdentifier,
    expiresAt: Number.isFinite(expires) ? expires : undefined,
    willRenew: active.willRenew,
    trial: active.periodType === 'TRIAL',
  };
}

export function fromRevenueCatProduct(p: PurchasesStoreProduct, trialEligible: boolean): StoreProduct | null {
  const recurring = parsePeriod(p.subscriptionPeriod);
  if (!recurring) return null;
  const intro = p.introPrice;
  // A free intro offer is the trial; "P1D" for 7 cycles is the same week as "P1W" for 1.
  const each = trialEligible && intro && intro.price === 0 ? parsePeriod(intro.period) : null;
  const trial = each && intro ? { unit: each.unit, value: each.value * Math.max(1, intro.cycles) } : null;
  return { id: p.identifier, displayPrice: p.priceString, price: p.price, currency: p.currencyCode, period: recurring, trial };
}

export function revenueCatStore(apiKey: string): SubscriptionStore {
  Purchases.configure({ apiKey });
  const packages: Partial<Record<PlanKey, PurchasesPackage>> = {};

  return {
    name: 'revenuecat',
    async plans() {
      const offerings = await Purchases.getOfferings();
      const current = offerings.current;
      const yearlyPkg = current?.annual ?? current?.availablePackages.find((p) => p.product.identifier === PLAN_IDS.yearly);
      const monthlyPkg = current?.monthly ?? current?.availablePackages.find((p) => p.product.identifier === PLAN_IDS.monthly);
      if (!yearlyPkg || !monthlyPkg) return null;
      packages.yearly = yearlyPkg;
      packages.monthly = monthlyPkg;
      const ids = [yearlyPkg.product.identifier, monthlyPkg.product.identifier];
      const eligibility = await Purchases.checkTrialOrIntroductoryPriceEligibility(ids).catch(() => ({}) as Record<string, never>);
      const eligible = (id: string) =>
        (eligibility as Record<string, { status: INTRO_ELIGIBILITY_STATUS } | undefined>)[id]?.status ===
        INTRO_ELIGIBILITY_STATUS.INTRO_ELIGIBILITY_STATUS_ELIGIBLE;
      const yearly = fromRevenueCatProduct(yearlyPkg.product, eligible(yearlyPkg.product.identifier));
      const monthly = fromRevenueCatProduct(monthlyPkg.product, eligible(monthlyPkg.product.identifier));
      return yearly && monthly ? { yearly, monthly } : null;
    },
    async purchase(plan) {
      const pkg = packages[plan];
      if (!pkg) return 'failed';
      try {
        const { customerInfo } = await Purchases.purchasePackage(pkg);
        return fromCustomerInfo(customerInfo).active ? 'purchased' : 'pending';
      } catch (e) {
        const code = (e as { code?: PURCHASES_ERROR_CODE }).code;
        if (code === PURCHASES_ERROR_CODE.PURCHASE_CANCELLED_ERROR) return 'cancelled';
        if (code === PURCHASES_ERROR_CODE.PAYMENT_PENDING_ERROR) return 'pending';
        return 'failed';
      }
    },
    async status() {
      return fromCustomerInfo(await Purchases.getCustomerInfo());
    },
    async restore() {
      return fromCustomerInfo(await Purchases.restorePurchases());
    },
    async manage() {
      await Purchases.showManageSubscriptions();
    },
    onChange(listener) {
      const wrapped = () => listener();
      Purchases.addCustomerInfoUpdateListener(wrapped);
      return () => {
        Purchases.removeCustomerInfoUpdateListener(wrapped);
      };
    },
    async identify(accountId) {
      if (accountId) {
        await Purchases.logIn(accountId);
      } else if (!(await Purchases.isAnonymous())) {
        // Logging out an anonymous user is an error in RevenueCat; there is no one to log out.
        await Purchases.logOut();
      }
    },
  };
}
