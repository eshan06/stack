/**
 * The account's words that depend on data: when the backup was last saved, and the one-off
 * notices for the screen that comes next (approved accounts board 12).
 */
import { PROVIDER_NAMES, type Provider } from '../../core/account';
import { dateMaybeYear } from '../../core/plans';
import { clockTime, offsetAt } from '../../core/weeks';

/** What signing in does, in one line: Save your progress and Profile's sign-in sheet. */
export const SAVE_LINE = 'Keep your stack and scan history on any phone.';

function sameDay(a: Date, b: Date): boolean {
  return a.getFullYear() === b.getFullYear() && a.getMonth() === b.getMonth() && a.getDate() === b.getDate();
}

/** "today at 9:41 AM", "yesterday at 9:41 AM", "Dec 12 at 9:41 AM", with the year when it is not this one. */
export function whenBackedUp(at: number, now: number): string {
  const then = new Date(at);
  const today = new Date(now);
  const yesterday = new Date(now);
  yesterday.setDate(today.getDate() - 1);
  const time = clockTime(at, offsetAt(at));
  if (sameDay(then, today)) return `today at ${time}`;
  if (sameDay(then, yesterday)) return `yesterday at ${time}`;
  return `${dateMaybeYear(at, now)} at ${time}`;
}

/** Profile's account row: who, and the last backup. */
export function accountRow(provider: Provider, backedUpAt: number | null, now: number): { title: string; detail: string } {
  return {
    title: `Signed in with ${PROVIDER_NAMES[provider]}`,
    detail: backedUpAt === null ? 'Backs up after every change' : `Backed up ${whenBackedUp(backedUpAt, now)}`,
  };
}

/** Nothing saved yet (board 18): "This Google account has no stack backed up. If you used Apple last time, try that." */
export function nothingSavedLine(provider: Provider): string {
  const other: Provider = provider === 'apple' ? 'google' : 'apple';
  const which = provider === 'apple' ? 'This Apple ID' : 'This Google account';
  return `${which} has no stack backed up. If you used ${PROVIDER_NAMES[other]} last time, try that.`;
}

/** Account's status card: the last backup, as a sentence. */
export function backupHead(backedUpAt: number | null, now: number): string {
  if (backedUpAt === null) return 'Nothing yet.';
  const when = whenBackedUp(backedUpAt, now);
  return `${when[0].toUpperCase()}${when.slice(1)}.`;
}

/**
 * Said on the next screen: Profile after the account is deleted, Welcome when a backup could not
 * be brought back (from a newer app, or the connection dropped).
 */
export type Notice = 'account-deleted' | 'restore-failed' | 'restore-newer';
let pending: Notice | null = null;

/** Leaves a notice for the next screen to show. */
export function postNotice(notice: Notice): void {
  pending = notice;
}

/** The notice waiting, once, if it is one of `kinds`. */
export function takeNotice<K extends Notice>(...kinds: K[]): K | null {
  if (pending === null || !(kinds as Notice[]).includes(pending)) return null;
  const n = pending as K;
  pending = null;
  return n;
}
