/**
 * Words for the paywall (approved onboarding v2 boards 14a, 14b and 16) and Subscription
 * (approved M6 board 10), from what the store says. Every price and date is the store's; nothing
 * here knows a price.
 */
import {
  dateMaybeYear,
  everyPeriod,
  perMonth,
  perPeriod,
  planOf,
  shortDate,
  trialEnd,
  trialNoun,
  type Entitlement,
  type PlanKey,
  type StoreProduct,
} from '../../core/plans';
import { colors } from '../../ui/theme';

/** A line in parts, the middle one bold: "Just **$29.99 per year** ($2.50/mo)". */
export type BoldLine = { before: string; bold: string; after: string };

/**
 * The line over Continue (onboarding v2 boards 14a, 14b and 16): no payment now with a trial,
 * billed today without one, and on the paywall a lapsed plan opens, that their stack is still
 * there.
 */
export function assureLine(trial: StoreProduct['trial'], ended: boolean): { text: string; icon: 'check' | 'card' } {
  if (trial) return { text: 'No payment due now', icon: 'check' };
  if (ended) return { text: 'Your stack and scans are still here', icon: 'check' };
  return { text: 'Billed today, no free trial', icon: 'card' };
}

/**
 * The price under Continue. The amount billed is bolder than its monthly share, which follows it
 * in brackets (Apple's guideline 3.1.2: the billed amount is the most prominent price).
 */
export function priceLine(product: StoreProduct, plan: PlanKey): BoldLine {
  const { unit, value } = product.period;
  const bold = `${product.displayPrice} ${value === 1 ? `per ${unit}` : `every ${value} ${unit}s`}`;
  if (plan === 'yearly') {
    const month = perMonth(product);
    return { before: 'Just ', bold, after: month ? ` (${month}/mo)` : '' };
  }
  return { before: '', bold, after: `, billed ${value === 1 ? BILLED[unit] : `every ${value} ${unit}s`}` };
}

const BILLED: Record<StoreProduct['period']['unit'], string> = { day: 'daily', week: 'weekly', month: 'monthly', year: 'yearly' };

/** The small link that swaps the plan in place: "Or $9.99 a month, no free trial". */
export function switchLabel(other: StoreProduct, otherPlan: PlanKey, current: StoreProduct): string {
  const price = `Or ${other.displayPrice} ${perPeriod(other.period)}`;
  if (other.trial) return `${price} with ${trialNoun(other.trial)} free`;
  if (otherPlan === 'monthly' && current.trial) return `${price}, no free trial`;
  return price;
}

/** The terms in small type under the price (guideline 3.1.2): the trial and when it ends, renewal, how to cancel. */
export function disclosure(product: StoreProduct, now: number): string {
  const cancel = 'Cancel any time in Settings, at least a day before it renews.';
  const trial = product.trial;
  if (trial) {
    const noun = trialNoun(trial);
    return `${noun.charAt(0).toUpperCase()}${noun.slice(1)} free, then ${product.displayPrice} ${perPeriod(product.period)} from ${shortDate(trialEnd(now, trial))}. Renews automatically until you cancel. ${cancel}`;
  }
  return `Billed ${product.displayPrice} today, then ${everyPeriod(product.period)} until you cancel. Renews automatically. ${cancel}`;
}

export type Status = { badge: string; color: string; head: string; line: string; note: string };

export function statusFor(e: Entitlement, product: StoreProduct | null, now: number): Status {
  const price = product ? `${product.displayPrice}` : null;
  const end = e.expiresAt;
  const when = end !== undefined ? dateMaybeYear(end, now) : null;
  const keep = 'Your stack and scans stay on this phone either way.';
  if (e.trial) {
    if (e.willRenew === false) {
      return { badge: 'TRIAL, CANCELLED', color: colors.caution, head: when ? `Free until ${when}.` : 'Free trial.', line: "Then it ends. You won't be charged.", note: keep };
    }
    return {
      badge: 'FREE TRIAL',
      color: colors.good,
      head: when ? `Free until ${when}.` : 'Free trial.',
      line: price && product ? `Then ${price} ${perPeriod(product.period)}. You haven't been charged.` : "You haven't been charged.",
      note: when ? `Cancel at least a day before ${when} and you won't be charged. ${keep}` : keep,
    };
  }
  const name = planOf(e.productId) === 'monthly' ? 'Monthly plan.' : 'Yearly plan.';
  if (e.willRenew === false) {
    return { badge: 'CANCELLED', color: colors.caution, head: when ? `Yours until ${when}.` : name, line: "It won't renew.", note: keep };
  }
  return {
    badge: 'ACTIVE',
    color: colors.good,
    head: name,
    line: when ? `Renews ${when}${price ? ` at ${price}` : ''}.` : 'Renews automatically.',
    note: `Cancel at least a day before it renews. ${keep}`,
  };
}

/**
 * Profile's card (approved M6 board 12, without its "No account, no sign-up." now that there are
 * accounts: accounts board 5): the plan in one line, then what happens next.
 */
export function profileLines(e: Entitlement, product: StoreProduct | null, now: number): { title: string; detail: string } {
  const plan = planOf(e.productId) === 'monthly' ? 'Monthly plan' : 'Yearly plan';
  const when = e.expiresAt !== undefined ? dateMaybeYear(e.expiresAt, now) : null;
  if (e.trial && when) {
    if (e.willRenew === false) return { title: `Free trial, until ${when}`, detail: 'Cancelled, so no charge.' };
    return { title: `Free trial, until ${when}`, detail: product ? `Then ${product.displayPrice} ${perPeriod(product.period)}.` : 'Free for now.' };
  }
  if (!when) return { title: plan, detail: 'Active.' };
  if (e.willRenew === false) return { title: `${plan}, until ${when}`, detail: "It won't renew." };
  return { title: plan, detail: `Renews ${when}.` };
}
