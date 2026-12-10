/**
 * The monthly stack check-in's notifications (src/core/checkin.ts): scheduled by the phone itself,
 * so it needs no server and no push. The next three are kept scheduled and worked out again
 * whenever the log changes or stack comes back to the front. Nothing changes the log while stack
 * is closed, so the text worked out now is still right when a check-in arrives; the second and
 * third are quiet months unless stack is opened before them, which schedules them again.
 *
 * It uses the trial reminder's permission (src/data/trialReminder.ts): no second prompt.
 */
import * as Notifications from 'expo-notifications';

import { CHECKIN_HOUR, CHECKIN_TITLE, checkinBody, checkinMonth, nextCheckins, type Arrival } from '../core/checkin';
import type { LoggedScan, ScoreOf } from '../core/progress';
import type { StackEvent } from '../core/stack';
import type { Day } from '../core/weeks';
import { permission } from './trialReminder';

const PREFIX = 'checkin-';
/** How many check-ins are kept scheduled ahead. */
export const AHEAD = 3;

/** Where a tap on a check-in goes: Progress, on that check-in's month. */
export function checkinUrl(day: Day): string {
  return `stack://progress?checkin=${day}`;
}

/** The check-in day a notification's link names, or null for any other link. */
export function checkinOfUrl(url: unknown): string | null {
  if (typeof url !== 'string') return null;
  const match = /^stack:\/\/progress\?checkin=(\d{4}-\d{2}-\d{2})$/.exec(url);
  return match ? match[1] : null;
}

/** 10:00 on a day, in the phone's time zone on that day. */
export const localArrival: Arrival = (day) => {
  const [y, m, d] = day.split('-').map(Number);
  return new Date(y, m - 1, d, CHECKIN_HOUR, 0, 0, 0).getTime();
};

export type CheckinPlan = { day: Day; at: number; title: string; body: string };

/** The check-ins to keep scheduled, from the log as it stands; none before stack has a log. */
export function checkinPlans(input: {
  installWeek: Day | null;
  scans: readonly LoggedScan[];
  stackEvents: readonly StackEvent[];
  scoreOf: ScoreOf;
  now: number;
  nowOffset: number;
  arrival?: Arrival;
}): CheckinPlan[] {
  if (!input.installWeek) return [];
  const arrival = input.arrival ?? localArrival;
  return nextCheckins(input.installWeek, input.now, arrival, AHEAD, input.nowOffset).map((day) => ({
    day,
    at: arrival(day),
    title: CHECKIN_TITLE,
    body: checkinBody(checkinMonth({ day, scans: input.scans, stackEvents: input.stackEvents, scoreOf: input.scoreOf })),
  }));
}

/** The scheduled check-ins as the phone holds them: identifier, text and when. */
type Held = { id: string; body: string; at: number | undefined };

/** What to cancel and what to schedule so the phone holds exactly `plans`. */
export function checkinChanges(held: readonly Held[], plans: readonly CheckinPlan[]): { cancel: string[]; schedule: CheckinPlan[] } {
  const wanted = new Map(plans.map((p) => [PREFIX + p.day, p]));
  const keep = new Set(held.filter((h) => wanted.get(h.id)?.body === h.body && wanted.get(h.id)?.at === h.at).map((h) => h.id));
  return {
    cancel: held.filter((h) => !keep.has(h.id)).map((h) => h.id),
    schedule: plans.filter((p) => !keep.has(PREFIX + p.day)),
  };
}

let syncing: Promise<void> = Promise.resolve();

/** Makes the scheduled check-ins match `plans`, one sync at a time. Empty `plans` removes them all. */
export function syncCheckins(plans: readonly CheckinPlan[]): Promise<void> {
  syncing = syncing.then(() => sync(plans)).catch((e) => console.warn('check-in not scheduled', e));
  return syncing;
}

async function sync(plans: readonly CheckinPlan[]): Promise<void> {
  const scheduled = await Notifications.getAllScheduledNotificationsAsync();
  const held: Held[] = scheduled
    .filter((n) => n.identifier.startsWith(PREFIX))
    .map((n) => {
      const trigger = n.trigger as { value?: number; date?: number } | null;
      return { id: n.identifier, body: n.content.body ?? '', at: trigger?.value ?? trigger?.date };
    });
  const allowed = plans.length === 0 || (await permission()) === 'granted';
  const { cancel, schedule } = checkinChanges(held, allowed ? plans : []);
  for (const id of cancel) await Notifications.cancelScheduledNotificationAsync(id);
  for (const plan of schedule) {
    await Notifications.scheduleNotificationAsync({
      identifier: PREFIX + plan.day,
      content: { title: plan.title, body: plan.body, data: { url: checkinUrl(plan.day) } },
      trigger: { type: Notifications.SchedulableTriggerInputTypes.DATE, date: plan.at },
    });
  }
}
