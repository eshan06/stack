/**
 * The backup an account keeps (Amendment 6): the scan log (the stack, scan history, swaps and
 * the rest of Progress), the avoid list and the onboarding answers. Not backed up: label photos,
 * recent lookups (a cache), the subscription (Apple keeps it) and settings that belong to one
 * phone (the trial reminder, Privacy).
 *
 * Two copies merge by each row's natural key, so a phone that signs in to an account with a
 * backup keeps both, and two phones that both changed something lose neither change. The
 * settings are a whole: this phone's win, unless it has none yet.
 *
 * Pure TypeScript, so the server and the tests can share it.
 */
import type { AvoidList } from './clean';
import {
  isBlocker,
  isGoal,
  isKind,
  isWeeklyTarget,
  isWorkouts,
  type Blocker,
  type Goal,
  type Kind,
  type WeeklyTarget,
  type Workouts,
} from './onboarding';
import type { Mode, StackAction } from './stack';

export const BACKUP_FORMAT = 1;

export type BackupScan = {
  code: string;
  mode: Mode;
  at: number;
  /** Minutes east of UTC when it was made. */
  offset: number;
  source: string | null;
  clean: number | null;
  gains: number | null;
  safetyPassed: number | null;
  safetyTotal: number | null;
  rulesVersion: string;
};

export type BackupProduct = {
  code: string;
  mode: Mode;
  name: string | null;
  brand: string | null;
  source: string;
  data: unknown;
  sourceInfo: unknown;
  savedAt: number;
};

/**
 * A swap made: a pick the person said they bought. Apps before that question wrote a row for every
 * store button tapped, with no `confirmed`; those are never read, so they count nowhere.
 */
export type BackupSwap = { from: string | null; to: string; at: number; day: string; offset: number; confirmed: true };
export type BackupStackEvent = { code: string; mode: Mode; action: StackAction; at: number; offset: number };
export type BackupEvent = { name: string; at: number; data: unknown };
export type BackupRulesSeen = { version: string; at: number };

export type BackupLog = {
  scans: BackupScan[];
  products: BackupProduct[];
  rulesSeen: BackupRulesSeen[];
  swaps: BackupSwap[];
  stackEvents: BackupStackEvent[];
  events: BackupEvent[];
};

export type BackupAnswers = { kinds: Kind[]; goals: Goal[]; workouts: Workouts | null; weekly: WeeklyTarget | null; blockers: Blocker[] };

export type Backup = {
  format: typeof BACKUP_FORMAT;
  log: BackupLog;
  settings: { avoid: AvoidList; answers: BackupAnswers };
};

export const EMPTY_LOG: BackupLog = { scans: [], products: [], rulesSeen: [], swaps: [], stackEvents: [], events: [] };
export const NO_ANSWERS: BackupAnswers = { kinds: [], goals: [], workouts: null, weekly: null, blockers: [] };

// ------------------------------------------------------------------ reading a backup

const isObject = (v: unknown): v is Record<string, unknown> => !!v && typeof v === 'object' && !Array.isArray(v);
const str = (v: unknown): string | null => (typeof v === 'string' ? v : null);
const num = (v: unknown): number | null => (typeof v === 'number' && Number.isFinite(v) ? v : null);
const isMode = (v: unknown): v is Mode => v === 'food' || v === 'supplement';
const isAction = (v: unknown): v is StackAction => v === 'add' || v === 'remove';
const strings = (v: unknown): string[] => (Array.isArray(v) ? [...new Set(v.filter((x): x is string => typeof x === 'string'))] : []);

function rows<T>(v: unknown, read: (r: Record<string, unknown>) => T | null): T[] {
  if (!Array.isArray(v)) return [];
  return v.flatMap((r) => {
    const out = isObject(r) ? read(r) : null;
    return out === null ? [] : [out];
  });
}

function scan(r: Record<string, unknown>): BackupScan | null {
  const code = str(r.code);
  const at = num(r.at);
  const offset = num(r.offset);
  const rulesVersion = str(r.rulesVersion);
  if (code === null || !isMode(r.mode) || at === null || offset === null || rulesVersion === null) return null;
  return {
    code,
    mode: r.mode,
    at,
    offset,
    source: str(r.source),
    clean: num(r.clean),
    gains: num(r.gains),
    safetyPassed: num(r.safetyPassed),
    safetyTotal: num(r.safetyTotal),
    rulesVersion,
  };
}

function product(r: Record<string, unknown>): BackupProduct | null {
  const code = str(r.code);
  const source = str(r.source);
  const savedAt = num(r.savedAt);
  if (code === null || !isMode(r.mode) || source === null || savedAt === null || r.data === undefined) return null;
  return { code, mode: r.mode, name: str(r.name), brand: str(r.brand), source, data: r.data, sourceInfo: r.sourceInfo ?? null, savedAt };
}

function swap(r: Record<string, unknown>): BackupSwap | null {
  const to = str(r.to);
  const at = num(r.at);
  const day = str(r.day);
  const offset = num(r.offset);
  if (to === null || at === null || day === null || offset === null || (r.from !== null && typeof r.from !== 'string')) return null;
  // A store button tapped, from an app before "Did you buy it?": never a confirmed swap.
  if (r.confirmed !== true) return null;
  return { from: r.from as string | null, to, at, day, offset, confirmed: true };
}

function stackEvent(r: Record<string, unknown>): BackupStackEvent | null {
  const code = str(r.code);
  const at = num(r.at);
  const offset = num(r.offset);
  if (code === null || !isMode(r.mode) || !isAction(r.action) || at === null || offset === null) return null;
  return { code, mode: r.mode, action: r.action, at, offset };
}

function event(r: Record<string, unknown>): BackupEvent | null {
  const name = str(r.name);
  const at = num(r.at);
  return name === null || at === null ? null : { name, at, data: r.data ?? null };
}

function rulesSeen(r: Record<string, unknown>): BackupRulesSeen | null {
  const version = str(r.version);
  const at = num(r.at);
  return version === null || at === null ? null : { version, at };
}

export function parseAnswers(v: unknown): BackupAnswers {
  if (!isObject(v)) return NO_ANSWERS;
  return {
    kinds: strings(v.kinds).filter(isKind),
    goals: strings(v.goals).filter(isGoal),
    workouts: isWorkouts(v.workouts) ? v.workouts : null,
    // Labels a week came after the first backups: one without it reads as unanswered.
    weekly: isWeeklyTarget(v.weekly) ? v.weekly : null,
    blockers: strings(v.blockers).filter(isBlocker),
  };
}

/** A backup as the API returns it, or null when it is not one this app can read. Rows it cannot read are left out. */
export function parseBackup(v: unknown): Backup | null {
  if (!isObject(v) || v.format !== BACKUP_FORMAT) return null;
  const log = isObject(v.log) ? v.log : {};
  const settings = isObject(v.settings) ? v.settings : {};
  const avoid = isObject(settings.avoid) ? settings.avoid : {};
  return normalize({
    format: BACKUP_FORMAT,
    log: {
      scans: rows(log.scans, scan),
      products: rows(log.products, product),
      rulesSeen: rows(log.rulesSeen, rulesSeen),
      swaps: rows(log.swaps, swap),
      stackEvents: rows(log.stackEvents, stackEvent),
      events: rows(log.events, event),
    },
    settings: { avoid: { picked: strings(avoid.picked), switchedOff: strings(avoid.switchedOff) }, answers: parseAnswers(settings.answers) },
  });
}

// ------------------------------------------------------------------ merging

/** Each row's natural key: two rows with the same key are the same thing. */
const KEYS = {
  scans: (r: BackupScan) => `${r.mode}|${r.code}|${r.at}`,
  products: (r: BackupProduct) => `${r.mode}|${r.code}`,
  rulesSeen: (r: BackupRulesSeen) => r.version,
  // One row per pair a day (scanLog.ts).
  swaps: (r: BackupSwap) => `${r.from ?? ''}|${r.to}|${r.day}`,
  stackEvents: (r: BackupStackEvent) => `${r.mode}|${r.code}|${r.action}|${r.at}`,
  events: (r: BackupEvent) => `${r.name}|${r.at}|${JSON.stringify(r.data)}`,
};

/** The rows of both, one per key; `pick` chooses between two with the same key. */
function union<T>(a: readonly T[], b: readonly T[], key: (r: T) => string, pick: (x: T, y: T) => T = (x) => x): T[] {
  const out = new Map<string, T>();
  for (const r of [...a, ...b]) {
    const k = key(r);
    const seen = out.get(k);
    out.set(k, seen === undefined ? r : pick(seen, r));
  }
  return [...out.values()];
}

/** Oldest first, then by key, so the same rows always make the same backup. */
function sorted<T extends { at?: number; savedAt?: number }>(list: T[], key: (r: T) => string): T[] {
  const time = (r: T) => r.at ?? r.savedAt ?? 0;
  return list.sort((x, y) => time(x) - time(y) || (key(x) < key(y) ? -1 : key(x) > key(y) ? 1 : 0));
}

/** The same backup with its rows in a fixed order and no duplicates. */
export function normalize(b: Backup): Backup {
  return mergeBackups(b, { ...b, log: EMPTY_LOG });
}

export function hasAnswers(a: BackupAnswers): boolean {
  return a.kinds.length + a.goals.length + a.blockers.length > 0 || a.workouts !== null || a.weekly !== null;
}

function hasAvoid(a: AvoidList): boolean {
  return a.picked.length + a.switchedOff.length > 0;
}

/**
 * Both backups in one. Rows: every row of either, once; for a product in both, the one saved
 * last; for a rules version, the first time either saw it. Settings: `mine` (this phone's),
 * except a part it has none of yet, which comes from `theirs`.
 */
export function mergeBackups(mine: Backup, theirs: Backup): Backup {
  const a = mine.log;
  const b = theirs.log;
  return {
    format: BACKUP_FORMAT,
    log: {
      scans: sorted(union(a.scans, b.scans, KEYS.scans), KEYS.scans),
      products: sorted(
        union(a.products, b.products, KEYS.products, (x, y) => (y.savedAt > x.savedAt ? y : x)),
        KEYS.products,
      ),
      rulesSeen: sorted(
        union(a.rulesSeen, b.rulesSeen, KEYS.rulesSeen, (x, y) => (y.at < x.at ? y : x)),
        KEYS.rulesSeen,
      ),
      swaps: sorted(union(a.swaps, b.swaps, KEYS.swaps, (x, y) => (y.at < x.at ? y : x)), KEYS.swaps),
      stackEvents: sorted(union(a.stackEvents, b.stackEvents, KEYS.stackEvents), KEYS.stackEvents),
      events: sorted(union(a.events, b.events, KEYS.events), KEYS.events),
    },
    settings: mergeSettings(mine.settings, theirs.settings),
  };
}

/** This phone's settings, except a part it has none of yet, which comes from the other copy. */
export function mergeSettings(mine: Backup['settings'], theirs: Backup['settings']): Backup['settings'] {
  return {
    avoid: hasAvoid(mine.avoid) ? mine.avoid : theirs.avoid,
    answers: hasAnswers(mine.answers) ? mine.answers : theirs.answers,
  };
}

/** True when the backup holds nothing a person made: no scans, stack, swaps, avoid list or answers. */
export function isEmptyBackup(b: Backup): boolean {
  const l = b.log;
  return (
    l.scans.length + l.stackEvents.length + l.swaps.length + l.events.length === 0 &&
    !hasAvoid(b.settings.avoid) &&
    !hasAnswers(b.settings.answers)
  );
}

/**
 * JSON with every object's keys in order, so the same backup always makes the same text, whichever
 * way its rows were built (read from the log, or from the API): what the backup's hash is taken of.
 */
export function canonicalJson(v: unknown): string {
  return JSON.stringify(v, (_key, value: unknown) =>
    value && typeof value === 'object' && !Array.isArray(value)
      ? Object.fromEntries(Object.entries(value as Record<string, unknown>).sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0)))
      : value,
  );
}
