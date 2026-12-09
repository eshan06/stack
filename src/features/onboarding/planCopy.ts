/**
 * Words for the paywall and Subscription (approved M6 boards 6a, 6b, 10 and 11), from what the
 * store says. Every price and date is the store's; nothing here knows a price.
 */
import {
  dateMaybeYear,
  everyPeriod,
  perPeriod,
  periodDays,
  planOf,
  shortDate,
  trialAdjective,
  trialEnd,
  trialNoun,
  type Entitlement,
  type StoreProduct,
} from '../../core/plans';
import { colors } from '../../ui/theme';

export function ctaLabel(product: StoreProduct, trial: StoreProduct['trial']): string {
  if (trial) return `Start ${trialAdjective(trial)} free trial`;
  return `Subscribe for ${product.displayPrice} ${perPeriod(product.period)}`;
}

/** The terms of the plan picked, right above the button (guideline 3.1.2). */
export function finePrint(product: StoreProduct, trial: StoreProduct['trial'], now: number): string {
  const cancel = 'Cancel in Settings at least a day before it renews.';
  if (trial) {
    // Two lines on the board's width, so the plans, the terms and the button keep the 16 px rhythm.
    return `No payment now. Then ${product.displayPrice} ${perPeriod(product.period)} from ${shortDate(trialEnd(now, trial))}. Cancel in Settings a day before it renews.`;
  }
  return `Billed ${product.displayPrice} today, then ${everyPeriod(product.period)} until you cancel. ${cancel}`;
}

/** Beside Monthly when only Yearly has a trial (board 6b): "The 3 free days come with Yearly only." */
export function monthlyNote(trial: NonNullable<StoreProduct['trial']>): string {
  const days = periodDays(trial);
  if (days === 7) return 'The free week comes with Yearly only.';
  if (days === 1) return 'The free day comes with Yearly only.';
  if (days !== null) return `The ${days} free days come with Yearly only.`;
  return `The free ${trialNoun(trial)} come${trial.value === 1 ? 's' : ''} with Yearly only.`;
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

/** Profile's card (approved M6 board 12): the plan in one line, then what happens next. */
export function profileLines(e: Entitlement, product: StoreProduct | null, now: number): { title: string; detail: string } {
  const tail = 'No account, no sign-up.';
  const plan = planOf(e.productId) === 'monthly' ? 'Monthly plan' : 'Yearly plan';
  const when = e.expiresAt !== undefined ? dateMaybeYear(e.expiresAt, now) : null;
  if (e.trial && when) {
    if (e.willRenew === false) return { title: `Free trial, until ${when}`, detail: `Cancelled, so no charge. ${tail}` };
    return { title: `Free trial, until ${when}`, detail: product ? `Then ${product.displayPrice} ${perPeriod(product.period)}. ${tail}` : tail };
  }
  if (!when) return { title: plan, detail: tail };
  if (e.willRenew === false) return { title: `${plan}, until ${when}`, detail: `It won't renew. ${tail}` };
  return { title: plan, detail: `Renews ${when}. ${tail}` };
}
