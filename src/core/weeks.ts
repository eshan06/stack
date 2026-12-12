/**
 * Calendar days and weeks on the phone's own calendar.
 *
 * A moment is stored as UTC milliseconds plus the phone's UTC offset at that moment, in minutes
 * east of UTC. The local day comes from both, so a scan stays on the day and in the week it was
 * made even after a trip to another time zone or a daylight saving change.
 *
 * Weeks run Sunday to Saturday, like Home's week strip, and are named by their Sunday.
 * Days are YYYY-MM-DD strings, so they sort and compare as text.
 */

export type Day = string;

const DAY_MS = 86_400_000;
const MINUTE_MS = 60_000;

/** The phone's UTC offset at `at`, in minutes east of UTC (New York in winter is -300). */
export function offsetAt(at: number): number {
  const offset = -new Date(at).getTimezoneOffset();
  // -0 for UTC would print as "-0" in a test; it is the same offset.
  return offset === 0 ? 0 : offset;
}

function pad(n: number): string {
  return String(n).padStart(2, '0');
}

/** Days since 1970-01-01 for a Day. */
function dayIndex(day: Day): number {
  const [y, m, d] = day.split('-').map(Number);
  return Math.floor(Date.UTC(y, m - 1, d) / DAY_MS);
}

function dayAt(index: number): Day {
  const d = new Date(index * DAY_MS);
  return `${d.getUTCFullYear()}-${pad(d.getUTCMonth() + 1)}-${pad(d.getUTCDate())}`;
}

/** The local calendar day of a moment, given the UTC offset the phone had then. */
export function localDay(at: number, offsetMinutes: number): Day {
  return dayAt(Math.floor((at + offsetMinutes * MINUTE_MS) / DAY_MS));
}

export function addDays(day: Day, days: number): Day {
  return dayAt(dayIndex(day) + days);
}

/** 0 for Sunday to 6 for Saturday. */
export function weekday(day: Day): number {
  // 1970-01-01 was a Thursday.
  return (((dayIndex(day) + 4) % 7) + 7) % 7;
}

/** The Sunday that starts the week holding `day`. */
export function weekOf(day: Day): Day {
  return addDays(day, -weekday(day));
}

/** The Sunday of the week a moment falls in, on the phone's calendar at that moment. */
export function weekAt(at: number, offsetMinutes: number): Day {
  return weekOf(localDay(at, offsetMinutes));
}

/** Whole weeks from the week starting `from` to the week starting `to` (both Sundays). */
export function weeksBetween(from: Day, to: Day): number {
  return Math.round((dayIndex(to) - dayIndex(from)) / 7);
}

/** Every day of the week starting `sunday`, Sunday first. */
export function daysOfWeek(sunday: Day): Day[] {
  return Array.from({ length: 7 }, (_, i) => addDays(sunday, i));
}

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const WEEKDAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];

/** "Dec 6". */
export function shortDate(day: Day): string {
  const [, m, d] = day.split('-').map(Number);
  return `${MONTHS[m - 1]} ${d}`;
}

/** "Dec 6 to Dec 12" for the week starting `sunday`. */
export function weekRange(sunday: Day): string {
  return `${shortDate(sunday)} to ${shortDate(addDays(sunday, 6))}`;
}

/** "Saturday". */
export function weekdayName(day: Day): string {
  return WEEKDAYS[weekday(day)];
}

/** "Sat". */
export function weekdayShort(day: Day): string {
  return WEEKDAYS[weekday(day)].slice(0, 3);
}

/** The day of the month, 1 to 31. */
export function dayOfMonth(day: Day): number {
  return Number(day.slice(8, 10));
}

/**
 * "8:10 AM" for a moment, on the phone's calendar at that moment. A no-break space joins the time
 * and AM or PM, as iOS's own clock does, so large text never leaves "PM" alone on a line.
 */
export function clockTime(at: number, offsetMinutes: number): string {
  const d = new Date(at + offsetMinutes * MINUTE_MS);
  const h = d.getUTCHours();
  return `${h % 12 === 0 ? 12 : h % 12}:${pad(d.getUTCMinutes())}\u00A0${h < 12 ? 'AM' : 'PM'}`;
}
