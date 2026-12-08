import {
  dateMaybeYear,
  longDate,
  parsePeriod,
  perMonth,
  perPeriod,
  planOf,
  reminderAt,
  shortDate,
  trialAdjective,
  trialEnd,
  trialNoun,
  yearlySaving,
  type Plans,
  type StoreProduct,
} from '../plans';

const yearly: StoreProduct = {
  id: 'stack.pro.yearly',
  displayPrice: '$39.99',
  price: 39.99,
  currency: 'USD',
  period: { unit: 'year', value: 1 },
  trial: { unit: 'week', value: 1 },
};
const monthly: StoreProduct = { id: 'stack.pro.monthly', displayPrice: '$9.99', price: 9.99, currency: 'USD', period: { unit: 'month', value: 1 }, trial: null };
const plans: Plans = { yearly, monthly };
const DAY = 24 * 60 * 60 * 1000;

describe('periods', () => {
  it('reads ISO periods', () => {
    expect(parsePeriod('P1W')).toEqual({ unit: 'week', value: 1 });
    expect(parsePeriod('P7D')).toEqual({ unit: 'day', value: 7 });
    expect(parsePeriod('P1Y')).toEqual({ unit: 'year', value: 1 });
    expect(parsePeriod('1W')).toBeNull();
    expect(parsePeriod(null)).toBeNull();
  });

  it('names a trial in days when it has a fixed length', () => {
    expect(trialAdjective({ unit: 'week', value: 1 })).toBe('7-day');
    expect(trialNoun({ unit: 'day', value: 1 })).toBe('1 day');
    expect(trialNoun({ unit: 'month', value: 1 })).toBe('1 month');
    expect(trialNoun({ unit: 'month', value: 3 })).toBe('3 months');
  });

  it('works out when a trial ends and when to remind', () => {
    const start = new Date(2026, 11, 14, 9).getTime();
    const end = trialEnd(start, { unit: 'day', value: 3 });
    expect(shortDate(end)).toBe('Dec 17');
    expect(longDate(end)).toBe('Thursday, Dec 17');
    expect(reminderAt(end)).toBe(end - DAY);
    expect(shortDate(trialEnd(start, { unit: 'week', value: 1 }))).toBe('Dec 21');
    expect(shortDate(trialEnd(start, { unit: 'month', value: 1 }))).toBe('Jan 14');
  });

  it('adds the year only outside this year', () => {
    const now = new Date(2026, 11, 7).getTime();
    expect(dateMaybeYear(new Date(2026, 11, 21).getTime(), now)).toBe('Dec 21');
    expect(dateMaybeYear(new Date(2027, 0, 4).getTime(), now)).toBe('Jan 4, 2027');
  });

  it('says how often a plan bills', () => {
    expect(perPeriod({ unit: 'year', value: 1 })).toBe('a year');
    expect(perPeriod({ unit: 'month', value: 3 })).toBe('every 3 months');
  });
});

describe('prices', () => {
  it('rounds the saving down so it is never overstated', () => {
    // 39.99 against 12 x 9.99 = 119.88: 66.6% off.
    expect(yearlySaving(plans)).toBe(66);
  });

  it('claims no saving when Yearly is not cheaper or the currencies differ', () => {
    expect(yearlySaving({ yearly: { ...yearly, price: 200 }, monthly })).toBeNull();
    expect(yearlySaving({ yearly: { ...yearly, currency: 'EUR' }, monthly })).toBeNull();
  });

  it("gives Yearly's price a month, rounded down", () => {
    expect(perMonth(yearly, 'en-US')).toBe('$3.33');
    expect(perMonth({ ...yearly, price: 29.99 }, 'en-US')).toBe('$2.50');
    expect(perMonth(monthly, 'en-US')).toBeNull();
  });

  it('knows which plan a product is', () => {
    expect(planOf('stack.pro.yearly')).toBe('yearly');
    expect(planOf('stack.pro.monthly')).toBe('monthly');
    expect(planOf('other')).toBeNull();
    expect(planOf(undefined)).toBeNull();
  });
});
