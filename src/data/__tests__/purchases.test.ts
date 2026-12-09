import type { CustomerInfo, PurchasesStoreProduct } from 'react-native-purchases';


import { PLAN_IDS } from '../../core/plans';
import { fromCustomerInfo, fromRevenueCatProduct } from '../purchases/revenueCat';
import { fromNativeProduct, fromNativeStatus } from '../purchases/storeKit';

// The SDK's native side does not load under Jest; only its plain data is under test here.
jest.mock('react-native-purchases', () => ({ __esModule: true, default: {}, INTRO_ELIGIBILITY_STATUS: {}, PURCHASES_ERROR_CODE: {} }));

describe('StoreKit 2 answers', () => {
  const yearly = {
    id: PLAN_IDS.yearly,
    displayName: 'Yearly',
    displayPrice: '$39.99',
    price: 39.99,
    currency: 'USD',
    period: { unit: 'year' as const, value: 1 },
    introEligible: true,
    intro: { mode: 'free', period: { unit: 'week' as const, value: 1 }, periodCount: 1, displayPrice: '$0.00' },
  };

  it('offers the free week only to an Apple Account that has not used it', () => {
    expect(fromNativeProduct(yearly)).toEqual({
      id: PLAN_IDS.yearly,
      displayPrice: '$39.99',
      price: 39.99,
      currency: 'USD',
      period: { unit: 'year', value: 1 },
      trial: { unit: 'week', value: 1 },
    });
    expect(fromNativeProduct({ ...yearly, introEligible: false })?.trial).toBeNull();
    expect(fromNativeProduct({ ...yearly, intro: { ...yearly.intro, mode: 'payUpFront' } })?.trial).toBeNull();
  });

  it('skips a product that is not a subscription', () => {
    expect(fromNativeProduct({ ...yearly, period: undefined })).toBeNull();
  });

  it('reads a status', () => {
    expect(fromNativeStatus({ active: false, ever: true })).toEqual({ active: false, ever: true });
    expect(
      fromNativeStatus({ active: true, ever: true, productId: PLAN_IDS.yearly, expiresAt: 5, willRenew: false, trial: true, sandbox: true }),
    ).toEqual({ active: true, ever: true, productId: PLAN_IDS.yearly, expiresAt: 5, willRenew: false, trial: true });
  });
});

describe('RevenueCat answers', () => {
  const info = (active: object | undefined, all: object = {}) =>
    ({ entitlements: { active: active ? { pro: active } : {}, all: { ...all, ...(active ? { pro: active } : {}) } } }) as unknown as CustomerInfo;

  it('reads the "pro" entitlement', () => {
    expect(
      fromCustomerInfo(
        info({ productIdentifier: PLAN_IDS.yearly, expirationDate: '2026-12-14T12:00:00Z', willRenew: true, periodType: 'TRIAL' }),
      ),
    ).toEqual({ active: true, ever: true, productId: PLAN_IDS.yearly, expiresAt: Date.parse('2026-12-14T12:00:00Z'), willRenew: true, trial: true });
  });

  it('remembers a lapsed entitlement as ever had', () => {
    expect(fromCustomerInfo(info(undefined, { pro: {} }))).toEqual({ active: false, ever: true });
    expect(fromCustomerInfo(info(undefined))).toEqual({ active: false, ever: false });
  });

  const product = (introPrice: object | null) =>
    ({ identifier: PLAN_IDS.yearly, priceString: '$39.99', price: 39.99, currencyCode: 'USD', subscriptionPeriod: 'P1Y', introPrice }) as unknown as PurchasesStoreProduct;

  it('turns a free intro offer into the trial, however its cycles are counted', () => {
    expect(fromRevenueCatProduct(product({ price: 0, period: 'P1W', cycles: 1 }), true)?.trial).toEqual({ unit: 'week', value: 1 });
    expect(fromRevenueCatProduct(product({ price: 0, period: 'P1D', cycles: 7 }), true)?.trial).toEqual({ unit: 'day', value: 7 });
    expect(fromRevenueCatProduct(product({ price: 0, period: 'P1W', cycles: 1 }), false)?.trial).toBeNull();
    expect(fromRevenueCatProduct(product({ price: 1.99, period: 'P1M', cycles: 1 }), true)?.trial).toBeNull();
    expect(fromRevenueCatProduct(product(null), true)?.trial).toBeNull();
  });
});
