/**
 * The trial reminder (approved M6 boards 7 and 9): one local notification, scheduled by the phone
 * itself the day before a free trial's first charge, so it needs no server and no push. It is
 * kept in step with the subscription: scheduled while a trial runs and will renew, removed as
 * soon as it is cancelled, ends, or the person turns the reminder off.
 */
import * as Notifications from 'expo-notifications';

import { perPeriod, reminderAt, shortDate, type Entitlement, type StoreProduct } from '../core/plans';

const ID = 'trial-reminder';
/** Where a tap on the reminder goes: Subscription (board 10). */
export const REMINDER_URL = 'stack://subscription';

export type ReminderPlan = { at: number; title: string; body: string } | null;

/** The reminder this status calls for, or null for none. */
export function reminderPlan(e: Entitlement, product: StoreProduct | null, now: number): ReminderPlan {
  if (!e.active || !e.trial || e.willRenew === false || e.expiresAt === undefined || !product) return null;
  const at = reminderAt(e.expiresAt);
  if (at <= now + 60_000) return null;
  return {
    at,
    title: 'Your trial ends tomorrow',
    body: `Free until ${shortDate(e.expiresAt)}, then ${product.displayPrice} ${perPeriod(product.period)}. Tap to keep it or cancel.`,
  };
}

export async function permission(): Promise<'granted' | 'denied' | 'undetermined'> {
  const { status } = await Notifications.getPermissionsAsync();
  return status;
}

/** Shows the system prompt once; after a "Don't Allow" iOS answers without asking. */
export async function askPermission(): Promise<'granted' | 'denied' | 'undetermined'> {
  const { status } = await Notifications.requestPermissionsAsync({ ios: { allowAlert: true, allowSound: true, allowBadge: false } });
  return status;
}

/** Makes the scheduled reminder match `plan`: the same one stays, a different one replaces it. */
export async function syncReminder(plan: ReminderPlan): Promise<void> {
  try {
    const scheduled = await Notifications.getAllScheduledNotificationsAsync();
    const current = scheduled.find((n) => n.identifier === ID);
    if (!plan) {
      if (current) await Notifications.cancelScheduledNotificationAsync(ID);
      return;
    }
    const trigger = current?.trigger as { value?: number; date?: number } | null;
    const same = current && current.content.body === plan.body && (trigger?.value ?? trigger?.date) === plan.at;
    if (same) return;
    if ((await permission()) !== 'granted') return;
    if (current) await Notifications.cancelScheduledNotificationAsync(ID);
    await Notifications.scheduleNotificationAsync({
      identifier: ID,
      content: { title: plan.title, body: plan.body, data: { url: REMINDER_URL } },
      trigger: { type: Notifications.SchedulableTriggerInputTypes.DATE, date: plan.at },
    });
  } catch (e) {
    console.warn('trial reminder not scheduled', e);
  }
}

/** Show the reminder as a banner even when stack is open. */
export function showWhileOpen(): void {
  Notifications.setNotificationHandler({
    handleNotification: async () => ({ shouldShowBanner: true, shouldShowList: true, shouldPlaySound: false, shouldSetBadge: false }),
  });
}
