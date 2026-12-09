import { PLAN_IDS, type StoreProduct } from '../../../core/plans';
import { reminderPlan } from '../../../data/trialReminder';
import { assureLine, disclosure, priceLine, profileLines, statusFor, switchLabel } from '../planCopy';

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
  it('says over Continue whether anything is due now', () => {
    expect(assureLine(yearly.trial, false)).toEqual({ text: 'No payment due now', icon: 'check' });
    expect(assureLine(null, false)).toEqual({ text: 'Billed today, no free trial', icon: 'card' });
    expect(assureLine(null, true)).toEqual({ text: 'Your stack and scans are still here', icon: 'check' });
    // A store that still offers this Apple Account a trial after a lapse: the trial line wins.
    expect(assureLine(yearly.trial, true).text).toBe('No payment due now');
  });

  it('makes the billed amount the bold price, its monthly share second', () => {
    expect(priceLine(yearly, 'yearly')).toEqual({ before: 'Just ', bold: '$29.99 per year', after: ' ($2.50/mo)' });
    expect(priceLine(monthly, 'monthly')).toEqual({ before: '', bold: '$9.99 per month', after: ', billed monthly' });
    const quarterly: StoreProduct = { ...monthly, period: { unit: 'month', value: 3 } };
    expect(priceLine(quarterly, 'monthly')).toEqual({ before: '', bold: '$9.99 every 3 months', after: ', billed every 3 months' });
  });

  it('offers the other plan as one small link, saying what changes with it', () => {
    expect(switchLabel(monthly, 'monthly', yearly)).toBe('Or $9.99 a month, no free trial');
    expect(switchLabel(yearly, 'yearly', monthly)).toBe('Or $29.99 a year with 3 days free');
    // After a lapse there is usually no trial on either: just the price.
    const lapsedYearly = { ...yearly, trial: null };
    expect(switchLabel(monthly, 'monthly', lapsedYearly)).toBe('Or $9.99 a month');
    expect(switchLabel(lapsedYearly, 'yearly', monthly)).toBe('Or $29.99 a year');
  });

  it('puts the trial, the first charge, renewal and how to cancel in the small print', () => {
    expect(disclosure(yearly, NOW)).toBe(
      '3 days free, then $29.99 a year from Dec 17. Renews automatically until you cancel. Cancel any time in Settings, at least a day before it renews.',
    );
    expect(disclosure(monthly, NOW)).toBe(
      'Billed $9.99 today, then every month until you cancel. Renews automatically. Cancel any time in Settings, at least a day before it renews.',
    );
    expect(disclosure({ ...yearly, trial: null }, NOW)).toBe(
      'Billed $29.99 today, then every year until you cancel. Renews automatically. Cancel any time in Settings, at least a day before it renews.',
    );
  });
});

describe('Subscription and Profile', () => {
  it('describes a running trial', () => {
    expect(statusFor(trial, yearly, NOW)).toMatchObject({ badge: 'FREE TRIAL', head: 'Free until Dec 17.', line: "Then $29.99 a year. You haven't been charged." });
    expect(profileLines(trial, yearly, NOW)).toEqual({ title: 'Free trial, until Dec 17', detail: 'Then $29.99 a year.' });
  });

  it('describes a cancelled trial', () => {
    const off = { ...trial, willRenew: false };
    expect(statusFor(off, yearly, NOW)).toMatchObject({ badge: 'TRIAL, CANCELLED', line: "Then it ends. You won't be charged." });
    expect(profileLines(off, yearly, NOW).detail).toBe('Cancelled, so no charge.');
  });

  it('describes a paid plan, renewing or not', () => {
    const paid = { active: true, ever: true, productId: PLAN_IDS.monthly, expiresAt: new Date(2027, 0, 14).getTime(), willRenew: true, trial: false };
    expect(statusFor(paid, monthly, NOW)).toMatchObject({ badge: 'ACTIVE', head: 'Monthly plan.', line: 'Renews Jan 14, 2027 at $9.99.' });
    expect(statusFor({ ...paid, willRenew: false }, monthly, NOW)).toMatchObject({ badge: 'CANCELLED', head: 'Yours until Jan 14, 2027.' });
    expect(profileLines(paid, monthly, NOW)).toEqual({ title: 'Monthly plan', detail: 'Renews Jan 14, 2027.' });
    expect(profileLines({ ...paid, willRenew: false }, monthly, NOW)).toEqual({ title: 'Monthly plan, until Jan 14, 2027', detail: "It won't renew." });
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
