import {
  CHECKIN_HOUR,
  checkinBody,
  checkinLine,
  checkinMonth,
  checkinRange,
  isCheckinDay,
  monthChange,
  nextCheckins,
  parseCheckinDay,
  type Arrival,
} from '../checkin';
import type { LoggedScan, ScoreOf } from '../progress';
import type { Scores, StackEvent } from '../stack';

const NY = -300;

/** 10:00 in New York (winter) on a day. */
const arrival: Arrival = (day) => {
  const [y, m, d] = day.split('-').map(Number);
  return Date.UTC(y, m - 1, d, CHECKIN_HOUR + 5);
};

function at(day: string, hour = 12, minute = 0): number {
  const [y, m, d] = day.split('-').map(Number);
  return Date.UTC(y, m - 1, d, hour + 5, minute);
}

let id = 1;
function scan(code: string, day: string): LoggedScan {
  return { id: id++, code, mode: 'food', at: at(day), offset: NY };
}
function stack(code: string, day: string, action: 'add' | 'remove' = 'add'): StackEvent {
  return { id: id++, code, mode: 'food', action, at: at(day), offset: NY };
}

function fixed(table: Record<string, Partial<Scores>>): ScoreOf {
  return (ref) => {
    const s = table[ref.code];
    return s ? { clean: s.clean ?? null, gains: s.gains ?? null } : null;
  };
}

const SCORES = fixed({ a: { clean: 90, gains: 80 }, b: { clean: 50, gains: 60 }, c: { clean: 70 }, d: { clean: 66, gains: 70 }, x: {} });

describe('when check-ins come', () => {
  // Installed Monday Dec 14, 2026: the install week starts Sunday Dec 13.
  const install = '2026-12-13';

  it('comes every 4 weeks from the install week, the first one 4 weeks in', () => {
    expect(nextCheckins(install, at('2026-12-14', 9), arrival, 3, NY)).toEqual(['2027-01-10', '2027-02-07', '2027-03-07']);
  });

  it('still counts a check-in day before 10:00, and moves on once it has come', () => {
    expect(nextCheckins(install, at('2027-01-10', 9, 59), arrival, 1, NY)).toEqual(['2027-01-10']);
    expect(nextCheckins(install, at('2027-01-10', 10), arrival, 1, NY)).toEqual(['2027-02-07']);
  });

  it('finds the next one however long ago stack was installed', () => {
    expect(nextCheckins('2020-01-05', at('2026-12-14'), arrival, 1, NY)).toEqual(['2026-12-27']);
    expect(isCheckinDay('2020-01-05', '2026-12-27')).toBe(true);
  });

  it('knows a check-in day from any other Sunday', () => {
    expect(isCheckinDay(install, '2027-01-10')).toBe(true);
    expect(isCheckinDay(install, '2027-01-03')).toBe(false);
    expect(isCheckinDay(install, '2027-01-11')).toBe(false);
    expect(isCheckinDay(install, install)).toBe(false);
  });
});

describe('the month a check-in covers', () => {
  // The Nov 15 check-in covers Oct 18 to Nov 14.
  const day = '2026-11-15';
  const events = [
    stack('a', '2026-09-20'),
    stack('b', '2026-09-20'),
    stack('b', '2026-10-20', 'remove'),
    stack('d', '2026-10-27'),
    // In and out again inside the month: not something that moved it.
    stack('c', '2026-11-01'),
    stack('c', '2026-11-02', 'remove'),
    // After the month: not counted.
    stack('c', '2026-11-15'),
  ];
  const scans = [scan('a', '2026-10-17'), scan('a', '2026-10-18'), scan('b', '2026-10-30'), scan('b', '2026-10-31'), scan('d', '2026-11-14'), scan('d', '2026-11-15')];
  const month = checkinMonth({ day, scans, stackEvents: events, scoreOf: SCORES });

  it('covers the 4 weeks before the check-in', () => {
    expect([month.start, month.end]).toEqual(['2026-10-18', '2026-11-14']);
    expect(checkinRange(month)).toBe('Oct 18 to Nov 14');
  });

  it('scores the stack as the month began and as it ended', () => {
    expect(month.before.clean).toBe(70); // a 90, b 50
    expect(month.after.clean).toBe(78); // a 90, d 66
    expect(month.size).toBe(2);
    expect(monthChange(month)).toBe(8);
  });

  it('counts every scan in the 4 weeks, repeats included', () => {
    expect(month.scans).toBe(4);
  });

  it('lists what came in and went out, oldest first', () => {
    expect(month.moved).toEqual([
      { code: 'b', mode: 'food', action: 'remove', day: '2026-10-20' },
      { code: 'd', mode: 'food', action: 'add', day: '2026-10-27' },
    ]);
  });

  it('says how the stack moved, and counts scans', () => {
    expect(checkinBody(month)).toBe('Stack 78, up 8 since Oct 18. 4 scans in 4 weeks.');
    expect(checkinLine(month)).toBe('Stack score, 2 products. 4 scans in these 4 weeks.');
  });
});

describe('what the check-in says', () => {
  const base = { day: '2026-11-15', start: '2026-10-18', end: '2026-11-14', size: 3, moved: [] };
  const avg = (clean: number | null, n = clean === null ? 0 : 3) => ({ n, clean, nGains: 0, gains: null });

  it('a stack that went down or held, with scans', () => {
    expect(checkinBody({ ...base, before: avg(80), after: avg(71), scans: 1 })).toBe('Stack 71, down 9 since Oct 18. 1 scan in 4 weeks.');
    expect(checkinBody({ ...base, before: avg(71), after: avg(71), scans: 6 })).toBe('Stack 71, same as Oct 18. 6 scans in 4 weeks.');
  });

  it('a stack started during the month', () => {
    expect(checkinBody({ ...base, before: avg(null), after: avg(64), scans: 9 })).toBe('Stack 64, new since Oct 18. 9 scans in 4 weeks.');
  });

  it('a quiet month, the stack held or changed from the picker', () => {
    expect(checkinBody({ ...base, before: avg(78), after: avg(78), scans: 0 })).toBe('Quiet month: nothing scanned in 4 weeks. Your stack held at 78.');
    expect(checkinBody({ ...base, before: avg(70), after: avg(78), scans: 0 })).toBe('Quiet month: nothing scanned in 4 weeks. Your stack scores 78.');
    expect(checkinLine({ ...base, size: 4, before: avg(78), after: avg(78, 4), scans: 0 })).toBe(
      'Stack score, 4 products. Nothing scanned in these 4 weeks, so the weeks are blank.',
    );
  });

  it('no stack yet', () => {
    expect(checkinBody({ ...base, size: 0, before: avg(null), after: avg(null), scans: 13 })).toBe(
      "13 scans in 4 weeks. Save what you take and I'll score it as one stack.",
    );
    expect(checkinBody({ ...base, size: 0, before: avg(null), after: avg(null), scans: 0 })).toBe('Nothing scanned in 4 weeks. Show me the label.');
  });

  it('a stack with a product it cannot score names what the score averages', () => {
    expect(checkinLine({ ...base, size: 4, before: avg(70), after: avg(72, 3), scans: 2 })).toBe('Stack score, average of 3 of 4 products. 2 scans in these 4 weeks.');
  });

  it('never rates the person', () => {
    const lines = [
      checkinBody({ ...base, before: avg(80), after: avg(40), scans: 2 }),
      checkinBody({ ...base, before: avg(80), after: avg(80), scans: 0 }),
      checkinBody({ ...base, size: 0, before: avg(null), after: avg(null), scans: 0 }),
    ].join(' ');
    expect(lines).not.toMatch(/\byou(r)? (did|failed|slipped|should)\b|great job|well done|streak|!/i);
  });
});

describe('a check-in link', () => {
  it('takes a Sunday', () => {
    expect(parseCheckinDay('2026-11-15')).toBe('2026-11-15');
  });

  it('refuses anything else', () => {
    expect(parseCheckinDay('2026-11-16')).toBeNull();
    expect(parseCheckinDay('2026-02-30')).toBeNull();
    expect(parseCheckinDay('latest')).toBeNull();
    expect(parseCheckinDay(undefined)).toBeNull();
    expect(parseCheckinDay(['2026-11-15'])).toBeNull();
  });
});
