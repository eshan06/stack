import {
  addDays,
  clockTime,
  daysOfWeek,
  localDay,
  shortDate,
  weekAt,
  weekday,
  weekdayName,
  weekOf,
  weekRange,
  weeksBetween,
} from '../weeks';

const NEW_YORK_WINTER = -300;
const NEW_YORK_SUMMER = -240;
const LONDON_WINTER = 0;
const PARIS_WINTER = 60;
const TOKYO = 540;

describe('weeks run Sunday to Saturday', () => {
  it('starts each week on its Sunday', () => {
    expect(weekday('2026-12-06')).toBe(0);
    expect(weekday('2026-12-12')).toBe(6);
    expect(weekOf('2026-12-06')).toBe('2026-12-06');
    expect(weekOf('2026-12-12')).toBe('2026-12-06');
    expect(weekOf('2026-12-13')).toBe('2026-12-13');
  });

  it('crosses month and year ends', () => {
    expect(weekOf('2026-12-01')).toBe('2026-11-29');
    expect(weekOf('2027-01-01')).toBe('2026-12-27');
    expect(addDays('2026-12-31', 1)).toBe('2027-01-01');
    expect(addDays('2024-02-28', 1)).toBe('2024-02-29');
  });

  it('counts whole weeks between Sundays', () => {
    expect(weeksBetween('2026-11-29', '2026-12-06')).toBe(1);
    expect(weeksBetween('2026-07-26', '2026-12-06')).toBe(19);
    expect(daysOfWeek('2026-12-06')).toEqual(['2026-12-06', '2026-12-07', '2026-12-08', '2026-12-09', '2026-12-10', '2026-12-11', '2026-12-12']);
  });
});

describe('the local day comes from the moment and the phone offset at that moment', () => {
  // Sunday 2026-12-13 03:30 UTC.
  const at = Date.UTC(2026, 11, 13, 3, 30);

  it('is still Saturday night in New York, so the scan is in the week of Dec 6', () => {
    expect(localDay(at, NEW_YORK_WINTER)).toBe('2026-12-12');
    expect(weekAt(at, NEW_YORK_WINTER)).toBe('2026-12-06');
  });

  it('is already Sunday in London, Paris and Tokyo, so the scan starts the week of Dec 13', () => {
    expect(weekAt(at, LONDON_WINTER)).toBe('2026-12-13');
    expect(weekAt(at, PARIS_WINTER)).toBe('2026-12-13');
    expect(weekAt(at, TOKYO)).toBe('2026-12-13');
  });

  it('keeps a scan in its week after travel: the stored offset decides, not the one the phone has now', () => {
    // Scanned Saturday 11:30 PM in New York, then the phone flew to Paris.
    const saturdayNight = Date.UTC(2026, 11, 13, 4, 30);
    expect(clockTime(saturdayNight, NEW_YORK_WINTER)).toBe('11:30\u00A0PM');
    expect(weekAt(saturdayNight, NEW_YORK_WINTER)).toBe('2026-12-06');
    // Read with Paris time it would wrongly be Sunday morning of the next week.
    expect(weekAt(saturdayNight, PARIS_WINTER)).toBe('2026-12-13');
  });

  it('follows a daylight saving change: each scan keeps the offset it had', () => {
    // US clocks fell back on Sunday 2026-11-01 at 2:00 AM daylight time (06:00 UTC).
    const saturdayLate = Date.UTC(2026, 10, 1, 3, 30); // 11:30 PM Saturday, daylight time
    const sundayEarly = Date.UTC(2026, 10, 1, 5, 30); // 1:30 AM Sunday, still daylight time
    const sundayAfter = Date.UTC(2026, 10, 1, 6, 30); // 1:30 AM Sunday again, standard time
    expect(localDay(saturdayLate, NEW_YORK_SUMMER)).toBe('2026-10-31');
    expect(weekAt(saturdayLate, NEW_YORK_SUMMER)).toBe('2026-10-25');
    expect(weekAt(sundayEarly, NEW_YORK_SUMMER)).toBe('2026-11-01');
    expect(weekAt(sundayAfter, NEW_YORK_WINTER)).toBe('2026-11-01');
    expect(clockTime(sundayEarly, NEW_YORK_SUMMER)).toBe('1:30\u00A0AM');
    expect(clockTime(sundayAfter, NEW_YORK_WINTER)).toBe('1:30\u00A0AM');
  });

  it('puts midnight in the day it starts', () => {
    const midnight = Date.UTC(2026, 11, 6, 5, 0); // 12:00 AM Sunday in New York
    expect(localDay(midnight, NEW_YORK_WINTER)).toBe('2026-12-06');
    expect(clockTime(midnight, NEW_YORK_WINTER)).toBe('12:00\u00A0AM');
    expect(localDay(midnight - 1, NEW_YORK_WINTER)).toBe('2026-12-05');
  });
});

describe('labels', () => {
  it('names days and weeks the way the screens do', () => {
    expect(shortDate('2026-12-06')).toBe('Dec 6');
    expect(weekRange('2026-11-29')).toBe('Nov 29 to Dec 5');
    expect(weekdayName('2026-12-12')).toBe('Saturday');
    expect(clockTime(Date.UTC(2026, 11, 12, 17, 5), 0)).toBe('5:05\u00A0PM');
    expect(clockTime(Date.UTC(2026, 11, 12, 12, 0), 0)).toBe('12:00\u00A0PM');
  });
});
