/**
 * Public behavior: Profile and Account say when the backup was last saved, and Nothing saved yet
 * names the other provider (approved accounts boards 7, 8 and 18). Oracle: the boards' words,
 * "Backed up today at 9:41 AM", "Today at 9:41 AM.", "This Google account has no stack backed up.
 * If you used Apple last time, try that." Rejects: a time on the wrong day and a stale notice.
 */
import { accountRow, backupHead, nothingSavedLine, postNotice, takeNotice, whenBackedUp } from '../accountCopy';

const at = (y: number, m: number, d: number, h: number, min: number) => new Date(y, m - 1, d, h, min).getTime();
const NOW = at(2026, 12, 14, 18, 0);

it("says the backup's time, with the day when it is not today", () => {
  expect(whenBackedUp(at(2026, 12, 14, 9, 41), NOW)).toBe('today at 9:41\u00A0AM');
  expect(whenBackedUp(at(2026, 12, 13, 21, 5), NOW)).toBe('yesterday at 9:05\u00A0PM');
  expect(whenBackedUp(at(2026, 12, 2, 0, 15), NOW)).toBe('Dec 2 at 12:15\u00A0AM');
  expect(whenBackedUp(at(2025, 12, 31, 12, 0), NOW)).toBe('Dec 31, 2025 at 12:00\u00A0PM');
});

it("writes Profile's row and Account's head as the boards do", () => {
  expect(accountRow('apple', at(2026, 12, 14, 9, 41), NOW)).toEqual({ title: 'Signed in with Apple', detail: 'Backed up today at 9:41\u00A0AM' });
  expect(accountRow('google', null, NOW)).toEqual({ title: 'Signed in with Google', detail: 'Backs up after every change' });
  expect(backupHead(at(2026, 12, 14, 9, 41), NOW)).toBe('Today at 9:41\u00A0AM.');
  expect(backupHead(null, NOW)).toBe('Nothing yet.');
});

it('points at the other provider when an account has nothing saved', () => {
  expect(nothingSavedLine('google')).toBe('This Google account has no stack backed up. If you used Apple last time, try that.');
  expect(nothingSavedLine('apple')).toBe('This Apple ID has no stack backed up. If you used Google last time, try that.');
});

it('shows a notice once, and only on the screen it is for', () => {
  postNotice('account-deleted');
  expect(takeNotice('restore-failed', 'restore-newer')).toBeNull();
  expect(takeNotice('account-deleted')).toBe('account-deleted');
  expect(takeNotice('account-deleted')).toBeNull();
});
