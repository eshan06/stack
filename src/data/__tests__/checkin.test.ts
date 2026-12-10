import * as Notifications from 'expo-notifications';

import type { Arrival } from '../../core/checkin';
import type { LoggedScan, ScoreOf } from '../../core/progress';
import type { StackEvent } from '../../core/stack';
import { AHEAD, checkinChanges, checkinOfUrl, checkinPlans, checkinUrl, localArrival, syncCheckins } from '../checkin';

jest.mock('expo-notifications', () => ({
  getAllScheduledNotificationsAsync: jest.fn(),
  cancelScheduledNotificationAsync: jest.fn(),
  scheduleNotificationAsync: jest.fn(),
  getPermissionsAsync: jest.fn(),
  SchedulableTriggerInputTypes: { DATE: 'date' },
}));

const mocked = Notifications as jest.Mocked<typeof Notifications>;
const NY = -300;
/** 10:00 in New York (winter) on a day. */
const arrival: Arrival = (day) => {
  const [y, m, d] = day.split('-').map(Number);
  return Date.UTC(y, m - 1, d, 15);
};
const noon = (day: string) => {
  const [y, m, d] = day.split('-').map(Number);
  return Date.UTC(y, m - 1, d, 17);
};
let id = 1;
const scan = (code: string, day: string): LoggedScan => ({ id: id++, code, mode: 'food', at: noon(day), offset: NY });
const add = (code: string, day: string): StackEvent => ({ id: id++, code, mode: 'food', action: 'add', at: noon(day), offset: NY });
const scoreOf: ScoreOf = (ref) => ({ a: { clean: 90, gains: 80 }, b: { clean: 60, gains: 70 } })[ref.code] ?? null;

describe('the check-in link', () => {
  it('opens Progress on the check-in it came from', () => {
    expect(checkinUrl('2027-01-10')).toBe('stack://progress?checkin=2027-01-10');
    expect(checkinOfUrl(checkinUrl('2027-01-10'))).toBe('2027-01-10');
  });

  it('ignores any other link', () => {
    expect(checkinOfUrl('stack://subscription')).toBeNull();
    expect(checkinOfUrl('stack://progress?checkin=soon')).toBeNull();
    expect(checkinOfUrl(undefined)).toBeNull();
  });
});

describe('10:00 on the phone', () => {
  it('is 10:00 local time on the day', () => {
    const at = new Date(localArrival('2027-01-10'));
    expect([at.getFullYear(), at.getMonth(), at.getDate(), at.getHours(), at.getMinutes()]).toEqual([2027, 0, 10, 10, 0]);
  });
});

describe('what gets scheduled', () => {
  // Installed in the week of Sun Dec 13, 2026; now is Fri Jan 8, 2027.
  const input = {
    installWeek: '2026-12-13',
    scans: [scan('a', '2026-12-14'), scan('b', '2026-12-20'), scan('b', '2027-01-04')],
    stackEvents: [add('a', '2026-12-14'), add('b', '2026-12-20')],
    scoreOf,
    now: noon('2027-01-08'),
    nowOffset: NY,
    arrival,
  };

  it('keeps the next three ahead, the first with the numbers as they stand', () => {
    const plans = checkinPlans(input);
    expect(plans.map((p) => p.day)).toEqual(['2027-01-10', '2027-02-07', '2027-03-07']);
    expect(plans).toHaveLength(AHEAD);
    expect(plans[0]).toEqual({
      day: '2027-01-10',
      at: arrival('2027-01-10'),
      title: 'Your stack, a month on.',
      body: 'Stack 75, new since Dec 13. 3 scans in 4 weeks.',
    });
  });

  it('says a later one is a quiet month, until stack is opened before it', () => {
    expect(checkinPlans(input)[1].body).toBe('Quiet month: nothing scanned in 4 weeks. Your stack held at 75.');
  });

  it('schedules nothing before stack has a log', () => {
    expect(checkinPlans({ ...input, installWeek: null })).toEqual([]);
  });
});

describe('keeping the phone in step', () => {
  const plan = (day: string, body = 'b') => ({ day, at: arrival(day), title: 't', body });

  it('leaves what already matches, and replaces what changed or passed', () => {
    const held = [
      { id: 'checkin-2027-01-10', body: 'b', at: arrival('2027-01-10') },
      { id: 'checkin-2027-02-07', body: 'old', at: arrival('2027-02-07') },
      { id: 'checkin-2026-12-13', body: 'b', at: arrival('2026-12-13') },
    ];
    const { cancel, schedule } = checkinChanges(held, [plan('2027-01-10'), plan('2027-02-07'), plan('2027-03-07')]);
    expect(cancel).toEqual(['checkin-2027-02-07', 'checkin-2026-12-13']);
    expect(schedule.map((p) => p.day)).toEqual(['2027-02-07', '2027-03-07']);
  });

  it('removes every check-in when there is nothing to schedule', () => {
    expect(checkinChanges([{ id: 'checkin-2027-01-10', body: 'b', at: 1 }], [])).toEqual({ cancel: ['checkin-2027-01-10'], schedule: [] });
  });
});

describe('syncing with the phone', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    mocked.getAllScheduledNotificationsAsync.mockResolvedValue([
      { identifier: 'trial-reminder', content: { title: 'x', body: 'y', data: {} }, trigger: { type: 'date', value: 1 } },
      { identifier: 'checkin-2027-01-10', content: { title: 't', body: 'old', data: {} }, trigger: { type: 'date', value: arrival('2027-01-10') } },
    ] as never);
  });

  it('schedules with the link to its month, and never touches the trial reminder', async () => {
    mocked.getPermissionsAsync.mockResolvedValue({ status: 'granted' } as never);
    await syncCheckins([{ day: '2027-01-10', at: arrival('2027-01-10'), title: 't', body: 'new' }]);
    expect(mocked.cancelScheduledNotificationAsync.mock.calls).toEqual([['checkin-2027-01-10']]);
    expect(mocked.scheduleNotificationAsync).toHaveBeenCalledWith({
      identifier: 'checkin-2027-01-10',
      content: { title: 't', body: 'new', data: { url: 'stack://progress?checkin=2027-01-10' } },
      trigger: { type: 'date', date: arrival('2027-01-10') },
    });
  });

  it('schedules nothing without permission, and clears what is there', async () => {
    mocked.getPermissionsAsync.mockResolvedValue({ status: 'denied' } as never);
    await syncCheckins([{ day: '2027-01-10', at: arrival('2027-01-10'), title: 't', body: 'new' }]);
    expect(mocked.cancelScheduledNotificationAsync.mock.calls).toEqual([['checkin-2027-01-10']]);
    expect(mocked.scheduleNotificationAsync).not.toHaveBeenCalled();
  });
});
