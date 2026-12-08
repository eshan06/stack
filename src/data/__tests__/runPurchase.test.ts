import type { Entitlement } from '../../core/plans';
import { runPurchase } from '../runPurchase';

const NONE = { active: false } as unknown as Entitlement;

describe('runPurchase', () => {
  beforeEach(() => jest.spyOn(console, 'warn').mockImplementation(() => undefined));
  afterEach(() => jest.restoreAllMocks());

  it('a charged purchase whose status read fails reports purchased with no entitlement', async () => {
    const store = { purchase: async () => 'purchased' as const, status: async () => Promise.reject(new Error('offline')) };
    await expect(runPurchase(store, 'yearly')).resolves.toEqual({ result: 'purchased', entitlement: null });
  });

  it('returns the status after a purchase', async () => {
    const store = { purchase: async () => 'purchased' as const, status: async () => NONE };
    await expect(runPurchase(store, 'yearly')).resolves.toEqual({ result: 'purchased', entitlement: NONE });
  });

  it('does not read the status when nothing was bought', async () => {
    const status = jest.fn();
    await expect(runPurchase({ purchase: async () => 'cancelled', status }, 'monthly')).resolves.toEqual({ result: 'cancelled', entitlement: null });
    expect(status).not.toHaveBeenCalled();
  });

  it('a thrown purchase is a failed one', async () => {
    const store = { purchase: async () => Promise.reject(new Error('x')), status: async () => NONE };
    await expect(runPurchase(store, 'yearly')).resolves.toEqual({ result: 'failed', entitlement: null });
  });
});
