import { PLAN_IDS, type StoreProduct } from '../../../core/plans';
import { reminderPlan } from '../../../data/trialReminder';
import { ctaLabel, finePrint, monthlyNote, profileLines, statusFor } from '../planCopy';

const yearly: StoreProduct = {
  id: PLAN_IDS.yearly,
  displayPrice: '$29.99',
  price: 29.99,
  currency: 'USD',
  period: { unit: 'year', value: 1 },
  trial: { unit: 'day', value: 3 },
};
const monthly: StoreProduct = { ...yearly, id: PLAN_IDS.monthly, displayPrice: '$9.99', price: 9.99, period: { unit: 'month', value: 1 }, trial: null };
const DAY = 24 * 60 * 60 * 1000;
const NOW = new Date(2026, 11, 14, 9).getTime();
const END = new Date(2026, 11, 17, 9).getTime();
const trial = { active: true, ever: true, productId: PLAN_IDS.yearly, expiresAt: END, willRenew: true, trial: true };

describe('the paywall words', () => {
  it('names the trial on the button when there is one, else the price', () => {
    expect(ctaLabel(yearly, yearly.trial)).toBe('Start 3-day free trial');
    expect(ctaLabel(monthly, null)).toBe('Subscribe for $9.99 a month');
  });

  it('puts the billed price and when it is charged above the button', () => {
    expect(finePrint(yearly, yearly.trial, NOW)).toBe(
      'No payment now. Then $29.99 a year from Dec 17. Cancel in Settings a day before it renews.',
    );
    expect(finePrint(monthly, null, NOW)).toBe('Billed $9.99 today, then every month until you cancel. Cancel in Settings at least a day before it renews.');
  });

  it('says beside Monthly that the trial comes with Yearly only', () => {
    expect(monthlyNote({ unit: 'day', value: 3 })).toBe('The 3 free days come with Yearly only.');
    expect(monthlyNote({ unit: 'week', value: 1 })).toBe('The free week comes with Yearly only.');
    expect(monthlyNote({ unit: 'month', value: 1 })).toBe('The free 1 month comes with Yearly only.');
  });
});

describe('Subscription and Profile', () => {
  it('describes a running trial', () => {
    expect(statusFor(trial, yearly, NOW)).toMatchObject({ badge: 'FREE TRIAL', head: 'Free until Dec 17.', line: "Then $29.99 a year. You haven't been charged." });
    expect(profileLines(trial, yearly, NOW)).toEqual({ title: 'Free trial, until Dec 17', detail: 'Then $29.99 a year. No account, no sign-up.' });
  });

  it('describes a cancelled trial', () => {
    const off = { ...trial, willRenew: false };
    expect(statusFor(off, yearly, NOW)).toMatchObject({ badge: 'TRIAL, CANCELLED', line: "Then it ends. You won't be charged." });
    expect(profileLines(off, yearly, NOW).detail).toBe('Cancelled, so no charge. No account, no sign-up.');
  });

  it('describes a paid plan, renewing or not', () => {
    const paid = { active: true, ever: true, productId: PLAN_IDS.monthly, expiresAt: new Date(2027, 0, 14).getTime(), willRenew: true, trial: false };
    expect(statusFor(paid, monthly, NOW)).toMatchObject({ badge: 'ACTIVE', head: 'Monthly plan.', line: 'Renews Jan 14, 2027 at $9.99.' });
    expect(statusFor({ ...paid, willRenew: false }, monthly, NOW)).toMatchObject({ badge: 'CANCELLED', head: 'Yours until Jan 14, 2027.' });
  });
});

describe('the trial reminder', () => {
  it('goes out the day before the first charge', () => {
    expect(reminderPlan(trial, yearly, NOW)).toEqual({
      at: END - DAY,
      title: 'Your trial ends tomorrow',
      body: 'Free until Dec 17, then $29.99 a year. Tap to keep it or cancel.',
    });
  });

  it('is not sent once cancelled, after the trial, or too late', () => {
    expect(reminderPlan({ ...trial, willRenew: false }, yearly, NOW)).toBeNull();
    expect(reminderPlan({ ...trial, trial: false }, yearly, NOW)).toBeNull();
    expect(reminderPlan(trial, null, NOW)).toBeNull();
    expect(reminderPlan(trial, yearly, END - DAY)).toBeNull();
  });
});
