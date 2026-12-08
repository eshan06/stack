/**
 * The subscription's two plans (Yearly with a 3-day free trial, Monthly with none), as the
 * store reports them, and the paywall's numbers worked out from what the store says. Prices,
 * the trial and its length always come from the store; nothing here hard-codes a price.
 */

/** App Store product IDs. Create these exact IDs in App Store Connect (README, "Subscriptions"). */
export const PLAN_IDS = { yearly: 'stack.pro.yearly', monthly: 'stack.pro.monthly' } as const;
export type PlanKey = keyof typeof PLAN_IDS;
export const ALL_PLAN_IDS: string[] = [PLAN_IDS.yearly, PLAN_IDS.monthly];

/** The RevenueCat entitlement both plans unlock. */
export const ENTITLEMENT = 'pro';

export type PeriodUnit = 'day' | 'week' | 'month' | 'year';
export type Period = { unit: PeriodUnit; value: number };

export type StoreProduct = {
  id: string;
  /** The price as the store formats it for this person, such as "$29.99". */
  displayPrice: string;
  price: number;
  currency: string;
  period: Period;
  /** A free trial this Apple Account can still take; null when there is none or it was used. */
  trial: Period | null;
};

export type Plans = { yearly: StoreProduct; monthly: StoreProduct };

/** What the store says about this person's subscription. */
export type Entitlement = {
  active: boolean;
  /** True once this Apple Account has had either plan, even if it has lapsed. */
  ever: boolean;
  productId?: string;
  /** Milliseconds since 1970; when the trial ends or the plan next renews or lapses. */
  expiresAt?: number;
  willRenew?: boolean;
  trial?: boolean;
};

export const NO_ENTITLEMENT: Entitlement = { active: false, ever: false };

const DAY = 24 * 60 * 60 * 1000;

/** "P1W" or "P7D" or "P1Y" (ISO 8601, as RevenueCat gives it) to a period; null when unreadable. */
export function parsePeriod(iso: string | null | undefined): Period | null {
  const m = /^P(\d+)([DWMY])$/.exec(iso ?? '');
  if (!m) return null;
  const unit = ({ D: 'day', W: 'week', M: 'month', Y: 'year' } as const)[m[2] as 'D' | 'W' | 'M' | 'Y'];
  return { unit, value: Number(m[1]) };
}

/** A trial's length in days, for "3-day free trial". Months and years have no fixed length. */
export function periodDays(p: Period): number | null {
  if (p.unit === 'day') return p.value;
  if (p.unit === 'week') return p.value * 7;
  return null;
}

/** "3-day", "1-month": the trial's length as an adjective. */
export function trialAdjective(p: Period): string {
  const days = periodDays(p);
  if (days !== null) return `${days}-day`;
  return `${p.value}-${p.unit}`;
}

/** "7 days", "1 month": the trial's length as a noun. */
export function trialNoun(p: Period): string {
  const days = periodDays(p);
  if (days !== null) return `${days} ${days === 1 ? 'day' : 'days'}`;
  return `${p.value} ${p.unit}${p.value === 1 ? '' : 's'}`;
}

/** The date a trial started now would end, the first charge. */
export function trialEnd(start: number, trial: Period): number {
  const days = periodDays(trial);
  if (days !== null) return start + days * DAY;
  const d = new Date(start);
  if (trial.unit === 'month') d.setMonth(d.getMonth() + trial.value);
  else d.setFullYear(d.getFullYear() + trial.value);
  return d.getTime();
}

/** The trial reminder goes out the day before the first charge (approved M6 boards 6a and 9). */
export const REMINDER_LEAD_DAYS = 1;
export function reminderAt(end: number): number {
  return end - REMINDER_LEAD_DAYS * DAY;
}

/** Yearly against twelve months of Monthly, as a whole percent rounded down; null if not cheaper. */
export function yearlySaving(plans: Plans): number | null {
  const { yearly, monthly } = plans;
  if (yearly.period.unit !== 'year' || monthly.period.unit !== 'month' || yearly.currency !== monthly.currency) return null;
  const twelve = (monthly.price * 12) / (monthly.period.value * yearly.period.value);
  if (!(twelve > 0)) return null;
  const pct = Math.floor((1 - yearly.price / twelve) * 100);
  return pct > 0 ? pct : null;
}

/**
 * Yearly's price a month, in the store's currency, to the nearest cent: $29.99 is "$2.50". Not
 * rounded down, which would show twelve months as less than the price billed.
 */
export function perMonth(yearly: StoreProduct, locale?: string): string | null {
  if (yearly.period.unit !== 'year') return null;
  const value = Math.round((yearly.price / (12 * yearly.period.value)) * 100) / 100;
  try {
    return new Intl.NumberFormat(locale, { style: 'currency', currency: yearly.currency }).format(value);
  } catch {
    return null;
  }
}

/** "a year", "a month", "every 3 months". */
export function perPeriod(p: Period): string {
  if (p.value === 1) return `a ${p.unit}`;
  return `every ${p.value} ${p.unit}s`;
}

/** "every year": for "then every year until you cancel". */
export function everyPeriod(p: Period): string {
  return p.value === 1 ? `every ${p.unit}` : `every ${p.value} ${p.unit}s`;
}

/** "Dec 21": the paywall's short dates, in the phone's time zone. */
export function shortDate(ms: number): string {
  const d = new Date(ms);
  return `${MONTHS[d.getMonth()]} ${d.getDate()}`;
}

/** "Dec 21", or "Dec 21, 2027" outside the year of `now`. */
export function dateMaybeYear(ms: number, now: number): string {
  const y = new Date(ms).getFullYear();
  return y === new Date(now).getFullYear() ? shortDate(ms) : `${shortDate(ms)}, ${y}`;
}

/** "Monday, Dec 21". */
export function longDate(ms: number): string {
  const d = new Date(ms);
  return `${WEEKDAYS[d.getDay()]}, ${shortDate(ms)}`;
}

/** "Monday". */
export function weekday(ms: number): string {
  return WEEKDAYS[new Date(ms).getDay()];
}

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const WEEKDAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];

/** The plan a product ID belongs to. */
export function planOf(productId: string | undefined): PlanKey | null {
  if (productId === PLAN_IDS.yearly) return 'yearly';
  if (productId === PLAN_IDS.monthly) return 'monthly';
  return null;
}
