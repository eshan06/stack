import { act } from 'react';
import { createRoot, type TestInstance } from 'test-renderer';

import { PLAN_IDS, type Entitlement, type StoreProduct } from '../../../core/plans';
import { resetTransitions } from '../../../core/transitions';
import Paywall from '../../../app/paywall';

// Public behavior: buying a plan that starts a trial opens the reminder ask, then the plan is
// committed so the gate opens. Oracle: react-native-screens keeps animating a screen's fade-out
// after the navigation that removes it, and a screen taken out of the app mid-fade leaves its
// transition progress with no listeners. The ask must therefore open over the paywall (a push)
// and never take the paywall out itself; the gate removes it underneath once the fade has ended.
// Rejects: replacing the paywall with the ask, which is what lost taps on the trial path.

const mockNav = { push: jest.fn(), replace: jest.fn(), back: jest.fn(), navigate: jest.fn(), dismiss: jest.fn(), dismissTo: jest.fn() };
// Read lazily: the paywall imports expo-router before this file's constants exist.
jest.mock('expo-router', () => ({
  get router() {
    return mockNav;
  },
}));
jest.mock('react-native-safe-area-context', () => ({ useSafeAreaInsets: () => ({ top: 20, bottom: 0, left: 0, right: 0 }) }));
jest.mock('expo-linear-gradient', () => ({ LinearGradient: 'LinearGradient' }));
jest.mock('../../../ui/Mascot', () => ({ Mascot: () => null }));
jest.mock('../../../ui/Toast', () => ({ Toast: () => null, useToast: () => [null, jest.fn()] }));
jest.mock('../../../data/telemetry', () => ({ track: jest.fn() }));
jest.mock('../useEstimate', () => ({ useEstimate: () => null }));
jest.mock('../PaywallPhone', () => ({ PaywallPhone: () => null }));
jest.mock('../useRestore', () => ({ useRestore: () => ({ restore: jest.fn(), restoring: false, toast: null }) }));

const yearly: StoreProduct = {
  id: PLAN_IDS.yearly,
  displayPrice: '$29.99',
  price: 29.99,
  currency: 'USD',
  period: { unit: 'year', value: 1 },
  trial: { unit: 'day', value: 3 },
};
const monthly: StoreProduct = { ...yearly, id: PLAN_IDS.monthly, displayPrice: '$9.99', price: 9.99, period: { unit: 'month', value: 1 }, trial: null };
const trial: Entitlement = { active: true, ever: true, productId: PLAN_IDS.yearly, expiresAt: Date.now() + 3 * 864e5, willRenew: true, trial: true };

const mockOrder: string[] = [];
const mockAccess = {
  plans: { state: 'ready', plans: { yearly, monthly } },
  ended: null as 'trial' | 'plan' | null,
  endedAt: null,
  reminder: null as boolean | null,
  purchase: jest.fn(async () => ({ result: 'purchased', entitlement: trial })),
  commit: jest.fn(() => mockOrder.push('commit')),
  reloadPlans: jest.fn(),
  closedBeta: false,
  skipPaywall: jest.fn(),
};
jest.mock('../../../data/Access', () => ({ useAccess: () => mockAccess }));
const mockAccount = { status: 'signed-out' as 'signed-out' | 'signed-in' };
jest.mock('../../../data/account/Account', () => ({ useAccount: () => mockAccount }));

const byId = (c: TestInstance, id: string) => c.queryAll((n: TestInstance) => n.props.testID === id && typeof n.type === 'string')[0];
const textOf = (n: TestInstance): string => n.children.map((k) => (typeof k === 'string' ? k : textOf(k))).join('');

async function open() {
  const root = createRoot();
  await act(async () => {
    root.render(<Paywall />);
  });
  return root.container;
}

async function tap(c: TestInstance, id: string) {
  await act(async () => {
    // What a tap delivers to the view.
    byId(c, id).props.onClick({ nativeEvent: {}, persist: () => {} });
  });
}

async function buy(before?: (c: TestInstance) => Promise<void>) {
  const c = await open();
  if (before) await before(c);
  await tap(c, 'subscribe');
  // Let the purchase and the queued navigation run.
  for (let i = 0; i < 5; i++) {
    await act(async () => {
      await new Promise((resolve) => setTimeout(resolve, 0));
    });
  }
}

beforeEach(() => {
  jest.clearAllMocks();
  mockOrder.length = 0;
  resetTransitions();
  mockAccess.reminder = null;
  mockAccess.closedBeta = false;
  mockAccess.ended = null;
  mockAccount.status = 'signed-out';
  mockNav.push.mockImplementation((to: unknown) => mockOrder.push(`push ${String(to)}`));
});

describe('the paywall\'s plans', () => {
  it('starts on Yearly with its trial: nothing due now, the billed price boldest', async () => {
    const c = await open();
    expect(textOf(byId(c, 'paywall-assure'))).toBe('No payment due now');
    expect(textOf(byId(c, 'subscribe'))).toBe('Continue');
    expect(textOf(byId(c, 'paywall-price'))).toBe('Just $29.99 per year ($2.50/mo)');
    expect(textOf(byId(c, 'plan-monthly'))).toBe('Or $9.99 a month, no free trial');
    expect(textOf(byId(c, 'paywall-disclosure'))).toMatch(/^3 days free, then \$29\.99 a year from /);
  });

  it('swaps the lines in place for Monthly, and buys the plan shown', async () => {
    await buy(async (c) => {
      await tap(c, 'plan-monthly');
      expect(textOf(byId(c, 'paywall-assure'))).toBe('Billed today, no free trial');
      expect(textOf(byId(c, 'paywall-price'))).toBe('$9.99 per month, billed monthly');
      expect(textOf(byId(c, 'plan-yearly'))).toBe('Or $29.99 a year with 3 days free');
    });
    expect(mockAccess.purchase).toHaveBeenCalledWith('monthly');
  });
});

describe('buying a trial on the paywall', () => {
  it('opens the reminder ask over the paywall, then commits the plan', async () => {
    await buy();
    expect(mockOrder).toEqual(['push /reminder', 'commit']);
    expect(mockAccess.commit).toHaveBeenCalledWith(trial);
  });

  it('never takes the paywall out itself', async () => {
    await buy();
    for (const leave of [mockNav.replace, mockNav.back, mockNav.dismiss, mockNav.dismissTo, mockNav.navigate]) expect(leave).not.toHaveBeenCalled();
  });

  it('commits without the ask once the reminder has been answered', async () => {
    mockAccess.reminder = false;
    await buy();
    expect(mockOrder).toEqual(['commit']);
    expect(mockNav.push).not.toHaveBeenCalled();
  });
});

// Oracle: Apple's guideline 5.1.1(v): an app with accounts lets people delete theirs in the app,
// with or without a plan; approved App Store fixes board b04 puts the way in beside Terms and
// Privacy. Rejects: a paywall with no way to Delete my data, Sign out or Delete account.
describe("the paywall's footer", () => {
  it('opens Delete my data from "Your data" when signed out', async () => {
    const c = await open();
    expect(textOf(byId(c, 'paywall-your-data'))).toBe('Your data');
    expect(byId(c, 'paywall-account')).toBeUndefined();
    await tap(c, 'paywall-your-data');
    await act(async () => {
      await new Promise((resolve) => setTimeout(resolve, 0));
    });
    expect(mockNav.push).toHaveBeenCalledWith('/delete-data');
  });

  it('opens Account from "Account" when signed in', async () => {
    mockAccount.status = 'signed-in';
    const c = await open();
    expect(textOf(byId(c, 'paywall-account'))).toBe('Account');
    expect(byId(c, 'paywall-your-data')).toBeUndefined();
    await tap(c, 'paywall-account');
    await act(async () => {
      await new Promise((resolve) => setTimeout(resolve, 0));
    });
    expect(mockNav.push).toHaveBeenCalledWith('/account');
  });
});

describe("the closed beta's skip", () => {
  const { track } = jest.requireMock('../../../data/telemetry') as { track: jest.Mock };

  it('is not on the paywall outside the closed beta', async () => {
    const c = await open();
    expect(byId(c, 'skip-paywall-beta')).toBeUndefined();
  });

  it('opens the app without buying, and records the skip', async () => {
    mockAccess.closedBeta = true;
    const c = await open();
    expect(textOf(byId(c, 'skip-paywall-beta'))).toBe('Skip for now (beta)');
    await tap(c, 'skip-paywall-beta');
    expect(mockAccess.skipPaywall).toHaveBeenCalledTimes(1);
    expect(track).toHaveBeenCalledWith({ name: 'paywall_skipped_beta', props: { variant: 'first' } });
    expect(mockAccess.purchase).not.toHaveBeenCalled();
    expect(mockNav.push).not.toHaveBeenCalled();
  });

  it('is on the ended paywall too', async () => {
    mockAccess.closedBeta = true;
    mockAccess.ended = 'trial';
    const c = await open();
    await tap(c, 'skip-paywall-beta');
    expect(track).toHaveBeenCalledWith({ name: 'paywall_skipped_beta', props: { variant: 'ended' } });
  });
});
