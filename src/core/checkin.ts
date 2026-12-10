/**
 * The monthly stack check-in (approved M7 boards 1 to 4): one local notification every 4 weeks,
 * Sunday at 10:00 on the phone's calendar, counted from the week stack was installed, saying
 * what the stack score did over those 4 weeks. A tap opens Progress on that check-in's month.
 *
 * Every number rates products (the stack score averages them) or counts scans; none rates the
 * person. A month with no scans says so plainly, never as a failure. Pure, so the tests and the
 * app work it out the same way.
 */
import type { LoggedScan, ScoreOf } from './progress';
import { averageOf, productKey, stackAt, type Average, type ProductRef, type StackAction, type StackEvent } from './stack';
import { addDays, localDay, shortDate, weekday, weeksBetween, type Day } from './weeks';

/** A check-in every this many weeks. */
export const CHECKIN_WEEKS = 4;
/** It arrives at 10:00 on its Sunday, in the phone's time zone. */
export const CHECKIN_HOUR = 10;
export const CHECKIN_TITLE = 'Your stack, a month on.';

const DAYS = CHECKIN_WEEKS * 7;

/** When the check-in on a day arrives, as UTC milliseconds; the phone decides its own time zone. */
export type Arrival = (day: Day) => number;

/**
 * The Sundays the next `count` check-ins fall on, after `now`: every 4 weeks from the Sunday that
 * started the install week, the first one 4 weeks after it.
 */
export function nextCheckins(installWeek: Day, now: number, arrival: Arrival, count: number, nowOffset: number): Day[] {
  const today = localDay(now, nowOffset);
  const passed = Math.max(0, Math.floor(weeksBetween(installWeek, today) / CHECKIN_WEEKS) - 1);
  const out: Day[] = [];
  for (let k = Math.max(1, passed); out.length < count; k++) {
    const day = addDays(installWeek, k * DAYS);
    if (arrival(day) > now) out.push(day);
  }
  return out;
}

/** True for a Sunday that is a check-in day for this install week. */
export function isCheckinDay(installWeek: Day, day: Day): boolean {
  if (weekday(day) !== 0 || day <= installWeek) return false;
  return weeksBetween(installWeek, day) % CHECKIN_WEEKS === 0;
}

/** A product that came into the stack or left it during the month, and on which day. */
export type MovedProduct = ProductRef & { action: StackAction; day: Day };

export type CheckinMonth = {
  /** The check-in's Sunday. */
  day: Day;
  /** The 4 weeks it covers: the Sunday 4 weeks before it to the Saturday before it. */
  start: Day;
  end: Day;
  /** The stack score as the month began, and as it ended. */
  before: Average;
  after: Average;
  /** How many products the stack held as the month ended, scored or not. */
  size: number;
  /** Every scan in the 4 weeks, repeats included. */
  scans: number;
  /** What came in and went out, oldest first; a product that left and came back is not listed. */
  moved: MovedProduct[];
};

/** The month a check-in on `day` covers, from the log as it stands. */
export function checkinMonth(input: {
  day: Day;
  scans: readonly LoggedScan[];
  stackEvents: readonly StackEvent[];
  scoreOf: ScoreOf;
}): CheckinMonth {
  const { day, scoreOf } = input;
  const start = addDays(day, -DAYS);
  const end = addDays(day, -1);
  const dayOf = (e: { at: number; offset: number }) => localDay(e.at, e.offset);
  const beforeItems = stackAt(input.stackEvents.filter((e) => dayOf(e) < start));
  const afterItems = stackAt(input.stackEvents.filter((e) => dayOf(e) <= end));
  const scoresOf = (items: readonly ProductRef[]) => items.map((item) => scoreOf(item) ?? { clean: null, gains: null });

  const was = new Set(beforeItems.map(productKey));
  const is = new Set(afterItems.map(productKey));
  const lastDay = new Map<string, Day>();
  for (const e of input.stackEvents) {
    const d = dayOf(e);
    if (d >= start && d <= end) lastDay.set(`${productKey(e)}|${e.action}`, d);
  }
  const moved: MovedProduct[] = [
    ...beforeItems.filter((p) => !is.has(productKey(p))).map((p) => ({ code: p.code, mode: p.mode, action: 'remove' as const })),
    ...afterItems.filter((p) => !was.has(productKey(p))).map((p) => ({ code: p.code, mode: p.mode, action: 'add' as const })),
  ]
    .map((p) => ({ ...p, day: lastDay.get(`${productKey(p)}|${p.action}`) ?? start }))
    .sort((a, b) => a.day.localeCompare(b.day));

  return {
    day,
    start,
    end,
    before: averageOf(scoresOf(beforeItems)),
    after: averageOf(scoresOf(afterItems)),
    size: afterItems.length,
    scans: input.scans.filter((s) => dayOf(s) >= start && dayOf(s) <= end).length,
    moved,
  };
}

function scanCount(n: number): string {
  return `${n} ${n === 1 ? 'scan' : 'scans'}`;
}

/** How the stack score moved over the month, or null when there was none before or after. */
export function monthChange(month: Pick<CheckinMonth, 'before' | 'after'>): number | null {
  const { before, after } = month;
  return before.clean === null || after.clean === null ? null : after.clean - before.clean;
}

/** The notification's text under its title. */
export function checkinBody(month: CheckinMonth): string {
  const { before, after, scans } = month;
  const since = shortDate(month.start);
  if (after.clean === null) {
    return scans > 0
      ? `${scanCount(scans)} in 4 weeks. Save what you take and I'll score it as one stack.`
      : 'Nothing scanned in 4 weeks. Show me the label.';
  }
  if (scans === 0) {
    return `Quiet month: nothing scanned in 4 weeks. Your stack ${before.clean === after.clean ? 'held at' : 'scores'} ${after.clean}.`;
  }
  const change = monthChange(month);
  const move =
    change === null
      ? `Stack ${after.clean}, new since ${since}.`
      : change > 0
        ? `Stack ${after.clean}, up ${change} since ${since}.`
        : change < 0
          ? `Stack ${after.clean}, down ${-change} since ${since}.`
          : `Stack ${after.clean}, same as ${since}.`;
  return `${move} ${scanCount(scans)} in 4 weeks.`;
}

/** The line under the month card's numbers on Progress. */
export function checkinLine(month: CheckinMonth): string {
  const { after, scans, size } = month;
  if (after.clean === null) {
    return scans > 0 ? `${scanCount(scans)} in these 4 weeks, and nothing saved to your stack yet.` : 'Nothing scanned in these 4 weeks, and nothing in your stack yet.';
  }
  const stack = `Stack score, ${after.n === size ? `${size} ${size === 1 ? 'product' : 'products'}` : `average of ${after.n} of ${size} products`}.`;
  return scans === 0 ? `${stack} Nothing scanned in these 4 weeks, so the weeks are blank.` : `${stack} ${scanCount(scans)} in these 4 weeks.`;
}

/** "Oct 18 to Nov 14". */
export function checkinRange(month: Pick<CheckinMonth, 'start' | 'end'>): string {
  return `${shortDate(month.start)} to ${shortDate(month.end)}`;
}

/** A check-in link's day, when it is a real date; null otherwise. */
export function parseCheckinDay(value: unknown): Day | null {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return null;
  const [y, m, d] = value.split('-').map(Number);
  const date = new Date(Date.UTC(y, m - 1, d));
  if (date.getUTCFullYear() !== y || date.getUTCMonth() !== m - 1 || date.getUTCDate() !== d) return null;
  return weekday(value) === 0 ? value : null;
}
