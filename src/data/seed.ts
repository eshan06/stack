/**
 * Seeded scan logs for tests and hand checks, opened by stack://seed/<name> in a development
 * build (src/core/seedLink.ts, written on Home by src/features/home/useSeedLink.ts). Each plan is a dated list of what a person did: scans of
 * catalog products, swaps made, stack changes and rules versions first seen. Made-up dates,
 * real products and real scores. Pure, so Jest checks the plans as the app replays them.
 *
 *   empty          nothing logged
 *   1-week         four products this week, two saved: Progress's "One week in"
 *   3-weeks        three weeks, the first one thin (hollow point)
 *   20-weeks       twenty weeks with a gap, a swap and stack changes
 *   swap-day       a bar scanned the day before today and swapped today: Home's strip counts the swap on the scan's day
 *   method-change  the 20 weeks, with the current rules first seen five days ago: a tick on each score they moved
 *   store          the App Store screenshots' 12 weeks, made-up brands only (src/data/storeWorld.ts)
 */
import { catalogProduct, catalogSupplement, type Catalog, type CatalogEntry } from '../core/catalog';
import type { AvoidList } from '../core/clean';
import { scoreLogged } from '../core/logged';
import type { Rules } from '../core/rules';
import type { Mode, ProductRef, StackAction } from '../core/stack';
import { addDays, localDay, weekOf, type Day } from '../core/weeks';
import { makeScanLog, type LogDb, type ProductEntry, type ScanEntry, type ScanLog } from './scanLog';
import { storePlan } from './storeWorld';

export const SEEDS = ['empty', '1-week', '3-weeks', '20-weeks', 'method-change', 'swap-day', 'store'] as const;
export type SeedName = (typeof SEEDS)[number];

export function isSeedName(name: string): name is SeedName {
  return (SEEDS as readonly string[]).includes(name);
}

export type SeedEvent = { at: number; offset: number } & (
  | { kind: 'scan'; scan: ScanEntry; product: ProductEntry }
  | { kind: 'swap'; from: string; to: string }
  | { kind: 'stack'; ref: ProductRef; action: StackAction }
  | { kind: 'rules'; version: string }
);

export type SeedContext = { catalog: Catalog; rules: Rules; avoid: AvoidList; now: number; offset: number };
type Ctx = SeedContext;

const MINUTE = 60_000;

/** Milliseconds for a local day and time, at this offset. */
function at(day: Day, hour: number, minute: number, offset: number): number {
  return Date.parse(`${day}T00:00:00Z`) + (hour * 60 + minute - offset) * MINUTE;
}

/** A small fixed generator, so a plan is the same on every run. */
function random(seed: number): () => number {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 2 ** 32;
  };
}

function modeOf(entry: CatalogEntry): Mode {
  return entry.category === 'preworkout' ? 'supplement' : 'food';
}

function scanOf(entry: CatalogEntry, ctx: Ctx, rulesVersion: string): { scan: ScanEntry; product: ProductEntry } {
  const mode = modeOf(entry);
  const data = mode === 'supplement' ? catalogSupplement(entry as Extract<CatalogEntry, { category: 'preworkout' }>) : catalogProduct(entry as Exclude<CatalogEntry, { category: 'preworkout' }>);
  const scores = scoreLogged(mode, data, ctx.rules, ctx.avoid);
  const source = entry.source.kind;
  return {
    scan: {
      code: entry.code,
      mode,
      source,
      clean: scores?.clean ?? null,
      gains: scores?.gains ?? null,
      safety: scores?.safety ? { passed: scores.safety.passed, total: scores.safety.total } : null,
      rulesVersion,
    },
    product: { code: entry.code, mode, name: entry.name, brand: entry.brand, source, data },
  };
}

/** The catalog products a plan draws from, in a fixed order, with scores that vary. */
function pool(ctx: Ctx): CatalogEntry[] {
  const scored = ctx.catalog.products.filter((e) => {
    const s = e.category === 'preworkout' ? scoreLogged('supplement', catalogSupplement(e), ctx.rules, ctx.avoid) : scoreLogged('food', catalogProduct(e), ctx.rules, ctx.avoid);
    return s?.clean != null;
  });
  return [...scored].sort((a, b) => a.code.localeCompare(b.code));
}

/**
 * The k-th of `total` moments before now that a seed places this week: `gap` apart, ending a
 * few minutes ago, or squeezed in evenly since midnight on Sunday when the week is younger
 * than that. So this week has them whatever the day and time.
 */
function sinceSunday(week: Day, k: number, total: number, gap: number, ctx: Ctx): number {
  const sunday = at(week, 0, 0, ctx.offset);
  const spaced = ctx.now - (total - k) * gap;
  if (ctx.now - total * gap > sunday) return spaced;
  return sunday + Math.floor(((ctx.now - sunday) * (k + 1)) / (total + 1));
}

/**
 * Scans spread over a week's days and hours. This week's are spread from Sunday morning to a
 * few minutes ago instead, so this week always has its scans whatever the weekday.
 */
function weekScans(week: Day, entries: CatalogEntry[], ctx: Ctx, rand: () => number, rulesVersion: string): SeedEvent[] {
  const start = at(week, 7, 0, ctx.offset);
  const current = at(week, 0, 0, ctx.offset) <= ctx.now && ctx.now < at(addDays(week, 7), 0, 0, ctx.offset);
  return entries.map((entry, i) => {
    let when: number;
    if (current && ctx.now - start < (entries.length + 5) * MINUTE) {
      // The small hours of Sunday: no morning yet, so the scans are the minutes just gone.
      when = sinceSunday(week, i, entries.length, MINUTE, ctx);
    } else if (current) {
      const span = Math.max(ctx.now - 5 * MINUTE - start, entries.length * MINUTE);
      when = Math.min(ctx.now - MINUTE * (entries.length - i), start + Math.floor((span * (i + rand() * 0.8)) / entries.length));
      // Nobody scans at 3 AM: a night-time slot moves to that morning, if that is still past.
      const hour = Math.floor((((when / MINUTE + ctx.offset) % 1440) + 1440) % 1440 / 60);
      const morningOf = at(localDay(when, ctx.offset), 7 + i, 10 * i, ctx.offset);
      if (hour < 7 && morningOf < ctx.now - MINUTE * (entries.length - i)) when = morningOf;
    } else {
      const day = addDays(week, Math.min(6, Math.floor((i * 7) / Math.max(entries.length, 1)) + Math.floor(rand() * 2)));
      when = at(day, 7 + Math.floor(rand() * 13), Math.floor(rand() * 60), ctx.offset);
    }
    return { kind: 'scan', at: when, offset: ctx.offset, ...scanOf(entry, ctx, rulesVersion) } as SeedEvent;
  });
}

function stack(entry: CatalogEntry, when: number, action: StackAction, offset: number): SeedEvent {
  return { kind: 'stack', at: when, offset, ref: { code: entry.code, mode: modeOf(entry) }, action };
}

/** Saving a product, as a person does it: scanned, then added from its result a minute later. */
function scanAndSave(entry: CatalogEntry, when: number, ctx: Ctx, rulesVersion: string): SeedEvent[] {
  return [
    { kind: 'scan', at: when - 60_000, offset: ctx.offset, ...scanOf(entry, ctx, rulesVersion) },
    stack(entry, when, 'add', ctx.offset),
  ];
}

/** The plan for a seed, oldest first. `latest` is the rules version in use now. */
export function seedPlan(name: SeedName, ctx: Ctx): SeedEvent[] {
  if (name === 'empty') return [];
  if (name === 'store') return storePlan(ctx);
  const latest = ctx.rules.version;
  const today = localDay(ctx.now, ctx.offset);
  const thisWeek = weekOf(today);
  const items = pool(ctx);
  const rand = random(name.length * 7919);
  /** n different products, stepping through the pool from `from`. */
  const pick = (n: number, from = 0) => {
    const out: CatalogEntry[] = [];
    for (let k = 0; out.length < Math.min(n, items.length); k++) {
      const entry = items[(from + k * 5 + Math.floor((k * 5) / items.length)) % items.length];
      if (!out.includes(entry)) out.push(entry);
    }
    return out;
  };
  const events: SeedEvent[] = [];
  const morning = (day: Day) => at(day, 8, 0, ctx.offset);

  if (name === '1-week') {
    const four = pick(4, 1);
    // Four scans in the last hour, then two saved, so the week has them whatever the weekday.
    const when = (k: number) => sinceSunday(thisWeek, k, 6, 8 * MINUTE, ctx);
    events.push({ kind: 'rules', at: Math.min(morning(thisWeek), when(0) - 1), offset: ctx.offset, version: latest });
    four.forEach((entry, i) => {
      events.push({ kind: 'scan', at: when(i), offset: ctx.offset, ...scanOf(entry, ctx, latest) });
    });
    events.push(stack(four[0], when(4), 'add', ctx.offset), stack(four[1], when(5), 'add', ctx.offset));
    return events.sort((a, b) => a.at - b.at);
  }

  if (name === 'swap-day') {
    const bars = items.filter((e) => e.category === 'bar');
    const clean = (e: CatalogEntry) => scanOf(e, ctx, latest).scan.clean ?? 0;
    const low = [...bars].sort((a, b) => clean(a) - clean(b))[0];
    const best = [...bars].sort((a, b) => clean(b) - clean(a))[0];
    if (!low || !best || low.code === best.code) return [];
    const sunday = at(thisWeek, 0, 0, ctx.offset);
    // The scan the day before today; on a Sunday that is last week, so both go on Sunday, hours apart.
    let scanned = today === thisWeek ? Math.max(sunday, ctx.now - 3 * 60 * MINUTE) : at(addDays(today, -1), 16, 30, ctx.offset);
    if (today === thisWeek && scanned === sunday) scanned = sunday + Math.floor((ctx.now - sunday) / 2);
    const swapped = Math.max(scanned + 1, ctx.now - MINUTE);
    return [
      { kind: 'rules', at: scanned - MINUTE, offset: ctx.offset, version: latest },
      { kind: 'scan', at: scanned, offset: ctx.offset, ...scanOf(low, ctx, latest) },
      { kind: 'swap', at: swapped, offset: ctx.offset, from: low.code, to: best.code },
    ].filter((e) => e.at <= ctx.now) as SeedEvent[];
  }

  const weeks = name === '3-weeks' ? 3 : 20;
  const first = addDays(thisWeek, -7 * (weeks - 1));
  // The method change: the current rules first seen five days ago; everything before was scanned
  // under the version before them.
  const change = name === 'method-change' ? at(addDays(today, -5), 9, 30, ctx.offset) : null;
  const older = ctx.rules.changes.find((c) => c.version !== latest)?.version ?? latest;
  const versionAt = (when: number) => (change !== null && when < change ? older : latest);
  events.push({ kind: 'rules', at: morning(first) - MINUTE, offset: ctx.offset, version: change !== null ? older : latest });
  if (change !== null) events.push({ kind: 'rules', at: change, offset: ctx.offset, version: latest });

  const saved = pick(5, 2);
  for (let w = 0; w < weeks; w++) {
    const week = addDays(first, 7 * w);
    // Week 9 of 20 is a gap: a holiday with no scans.
    if (weeks === 20 && w === 9) continue;
    // The first week of three is thin: two products, drawn hollow.
    const n = weeks === 3 && w === 0 ? 2 : 4 + Math.floor(rand() * 5);
    const entries = pick(n, w * 3 + 1);
    const scans = weekScans(week, entries, ctx, rand, latest);
    for (const e of scans) if (e.kind === 'scan') e.scan.rulesVersion = versionAt(e.at);
    events.push(...scans);
    // One product scanned twice in a week: it still counts once.
    if (scans.length > 1 && w % 4 === 1) {
      const again = scans[0];
      if (again.kind === 'scan') events.push({ ...again, at: again.at + 3 * 60 * MINUTE > ctx.now ? again.at + MINUTE : again.at + 3 * 60 * MINUTE });
    }
  }

  // The stack: three saved early, two more later, one removed.
  // Saved in the first full week, so a thin first week stays thin.
  const firstDay = morning(addDays(first, weeks === 3 ? 8 : 1));
  const save = (entry: CatalogEntry, when: number) => events.push(...scanAndSave(entry, when, ctx, versionAt(when)));
  save(saved[0], firstDay);
  save(saved[1], firstDay + 2 * MINUTE);
  save(saved[2], firstDay + 4 * MINUTE);
  if (weeks > 3) {
    save(saved[3], morning(addDays(first, 7 * 6 + 2)));
    events.push(stack(saved[1], morning(addDays(first, 7 * 12 + 3)), 'remove', ctx.offset));
    save(saved[4], morning(addDays(first, 7 * 15 + 1)));
  }

  // A swap last week: the lowest Clean bar scanned then, for the cleanest bar in the catalog.
  const lastWeek = addDays(thisWeek, -7);
  const bars = items.filter((e) => e.category === 'bar');
  const score = (e: CatalogEntry) => scanOf(e, ctx, latest).scan.clean ?? 0;
  const low = [...bars].sort((a, b) => score(a) - score(b))[0];
  const best = [...bars].sort((a, b) => score(b) - score(a))[0];
  if (low && best && low.code !== best.code) {
    const scanned = at(addDays(lastWeek, 2), 16, 30, ctx.offset);
    events.push({ kind: 'scan', at: scanned, offset: ctx.offset, ...scanOf(low, ctx, versionAt(scanned)) });
    events.push({ kind: 'swap', at: scanned + 2 * MINUTE, offset: ctx.offset, from: low.code, to: best.code });
  }
  return events.filter((e) => e.at <= ctx.now).sort((a, b) => a.at - b.at);
}

/** Writes a plan into a log, each event at its own time and UTC offset. */
export async function replaySeed(db: LogDb, events: readonly SeedEvent[]): Promise<void> {
  let clock = 0;
  let offset = 0;
  const log = makeScanLog(db, { now: () => clock, offsetOf: () => offset });
  for (const e of events) {
    clock = e.at;
    offset = e.offset;
    if (e.kind === 'scan') await log.logScan(e.scan, e.product);
    else if (e.kind === 'swap') await log.swapMade(e.from, e.to);
    else if (e.kind === 'stack') await log.stackChange(e.ref, e.action);
    else await log.rulesSeen(e.version);
  }
}

/**
 * Empties the log, then writes the plan, all inside one turn of the live log so no live write
 * can begin a transaction in the middle of it, and two seeds run one after the other.
 */
export function writeSeedInTurn(live: ScanLog, db: LogDb, events: readonly SeedEvent[]): Promise<void> {
  return live.exclusive(async () => {
    await makeScanLog(db).deleteAll();
    await replaySeed(db, events);
  });
}
