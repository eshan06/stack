/**
 * The seeded logs the Maestro flows and hand checks open, written into a real SQLite log and
 * read back through the same view the screens use.
 */
import { DatabaseSync } from 'node:sqlite';

import catalogJson from '../../../catalog/catalog.json';
import { RULES } from '../../core/__fixtures__/rules';
import { candidatesPath, databaseCounts, findNoPriceSwaps } from '../../core/candidates';
import { parseCatalog, type Catalog } from '../../core/catalog';
import { EMPTY_AVOID_LIST } from '../../core/clean';
import { checkinMonth } from '../../core/checkin';
import { isFull } from '../../core/progress';
import { findFoodSwaps } from '../../core/swaps';
import { addDays } from '../../core/weeks';
import { buildLogView, rankedSwaps } from '../logView';
import { makeScanLog, migrate, type LogDb } from '../scanLog';
import { replaySeed, seedPlan, SEEDS, writeSeedInTurn, type SeedName } from '../seed';
import { STORE_FOODS, storeCandidates, storeCatalog } from '../storeWorld';

function nodeDb(): LogDb {
  const raw = new DatabaseSync(':memory:');
  return {
    exec: async (sql) => void raw.exec(sql),
    run: async (sql, ...params) => void raw.prepare(sql).run(...params),
    all: async <T,>(sql: string, ...params: (string | number | null)[]) => raw.prepare(sql).all(...params) as T[],
  };
}

const parsed = parseCatalog(catalogJson);
if (!parsed.ok) throw new Error('catalog/catalog.json is invalid');
const CATALOG: Catalog = parsed.catalog;
const NY = -300;
/** Saturday Dec 12, 2026, 6 PM in New York. */
const NOW = Date.UTC(2026, 11, 12, 23, 0);

async function seeded(name: SeedName, now = NOW) {
  // The store seed swaps in its made-up catalog, as the app does while it is open.
  const catalog = name === 'store' ? storeCatalog(CATALOG, '2026-12-12') : CATALOG;
  const ctx = { catalog, rules: RULES, avoid: EMPTY_AVOID_LIST, now, offset: NY };
  const db = nodeDb();
  await migrate(db);
  const plan = seedPlan(name, ctx);
  await replaySeed(db, plan);
  const history = await makeScanLog(db).history();
  return { plan, history, view: buildLogView(history, { rules: RULES, avoid: EMPTY_AVOID_LIST, catalog, now, nowOffset: NY }) };
}

describe('seed plans', () => {
  it('is the same plan every time', () => {
    const ctx = { catalog: CATALOG, rules: RULES, avoid: EMPTY_AVOID_LIST, now: NOW, offset: NY };
    for (const name of SEEDS) expect(seedPlan(name, ctx)).toEqual(seedPlan(name, ctx));
  });

  it('never dates anything after now', () => {
    const ctx = { catalog: CATALOG, rules: RULES, avoid: EMPTY_AVOID_LIST, now: NOW, offset: NY };
    for (const name of SEEDS) for (const e of seedPlan(name, ctx)) expect(e.at).toBeLessThanOrEqual(NOW);
  });

  it('empty logs nothing', async () => {
    const { history } = await seeded('empty');
    expect(history.scans).toHaveLength(0);
    expect(history.stackEvents).toHaveLength(0);
  });

  it('1-week: one week of four products and two saved', async () => {
    const { view } = await seeded('1-week');
    expect(view.progress.weeks).toHaveLength(1);
    expect(view.progress.weeks[0].average.n).toBe(4);
    expect(view.stack).toHaveLength(2);
    expect(view.stackScore.clean).not.toBeNull();
  });

  it('1-week also works early on a Sunday morning', async () => {
    // Sunday Dec 6, 2026, 9 AM in New York: the scans before 9 still land this week.
    const { view } = await seeded('1-week', Date.UTC(2026, 11, 6, 14, 0));
    expect(view.progress.weeks).toHaveLength(1);
    expect(view.progress.weeks[0].average.n).toBe(4);
  });

  it('3-weeks: the first week is thin and drawn hollow', async () => {
    const { view } = await seeded('3-weeks');
    expect(view.progress.weeks).toHaveLength(3);
    expect(view.progress.weeks[0].average.n).toBe(2);
    expect(isFull(view.progress.weeks[0].average, 'clean')).toBe(false);
    expect(isFull(view.progress.weeks[1].average, 'clean')).toBe(true);
    expect(view.progress.ticks).toEqual([]);
  });

  it('20-weeks: a gap, a repeat scan, a swap and stack changes, no method tick', async () => {
    const { view, history } = await seeded('20-weeks');
    expect(view.progress.weeks).toHaveLength(20);
    expect(view.progress.weeks.filter((w) => w.average.n === 0)).toHaveLength(1);
    expect(view.swapsMade).toBe(1);
    expect(history.stackEvents.filter((e) => e.action === 'remove')).toHaveLength(1);
    expect(view.stack).toHaveLength(4);
    // The stack line moves: the score at the start is not the score now.
    const stackScores = new Set(view.progress.weeks.map((w) => w.stack.clean));
    expect(stackScores.size).toBeGreaterThan(1);
    expect(view.progress.ticks).toEqual([]);
    // Last week's swap counts as the swap.
    const lastWeek = view.progress.weeks[18];
    expect(lastWeek.products.some((p) => p.swappedFrom !== null)).toBe(true);
  });

  it('method-change: one tick, five days ago, on the score the change moved', async () => {
    const { view } = await seeded('method-change');
    expect(view.progress.ticks).toHaveLength(1);
    const [tick] = view.progress.ticks;
    expect(tick.version).toBe(RULES.version);
    expect(tick.day).toBe('2026-12-07');
    const latest = RULES.changes.find((c) => c.version === RULES.version)!;
    expect(tick.scores).toEqual(latest.scores);
  });
});

describe('the numbers .maestro/progress.yaml and the hand checks expect', () => {
  const expected: Record<Exclude<SeedName, 'empty' | 'swap-day' | 'store'>, { week: object; stack: object }> = {
    '1-week': { week: { n: 4, clean: 84, nGains: 4, gains: 88 }, stack: { n: 2, clean: 94, nGains: 2, gains: 99 } },
    '3-weeks': { week: { n: 6, clean: 91, nGains: 5, gains: 77 }, stack: { n: 3, clean: 88, nGains: 3, gains: 90 } },
    '20-weeks': { week: { n: 7, clean: 90, nGains: 7, gains: 58 }, stack: { n: 4, clean: 89, nGains: 4, gains: 76 } },
    'method-change': { week: { n: 8, clean: 89, nGains: 8, gains: 61 }, stack: { n: 4, clean: 89, nGains: 4, gains: 76 } },
  };
  for (const [name, want] of Object.entries(expected)) {
    it(name, async () => {
      const { view } = await seeded(name as SeedName);
      expect(view.progress.weeks[view.progress.weeks.length - 1].average).toEqual(want.week);
      expect(view.stackScore).toEqual(want.stack);
    });
  }

  it('20-weeks: a repeat scan counted once, and a swap counted as its swap', async () => {
    const { view } = await seeded('20-weeks');
    const weeks = view.progress.weeks;
    // Six products, one of them scanned twice: (77 + 82 + 87 + 72 + 87 + 92) / 6 = 82.8.
    expect(weeks[17].average).toMatchObject({ n: 6, clean: 83 });
    // The bar scanned at 57 counts as the 92 it was swapped for: (87 + 67 + 92 + 82 + 85 + 92) / 6 = 84.2.
    expect(weeks[18].average).toMatchObject({ n: 6, clean: 84 });
  });
});

describe('the log view for Home', () => {
  it('scores each day of this week for the week strip', async () => {
    const { view } = await seeded('20-weeks');
    expect(view.days.map((d) => d.day)).toEqual(['2026-12-06', '2026-12-07', '2026-12-08', '2026-12-09', '2026-12-10', '2026-12-11', '2026-12-12']);
    expect(view.today).toBe('2026-12-12');
    const scanned = view.days.filter((d) => d.average);
    expect(scanned.length).toBeGreaterThan(0);
    for (const d of scanned) expect(d.average!.n).toBeGreaterThan(0);
  });

  // A label with no ingredient list and none of the nutrients cannot be scored (computeClean).
  const SCORED_BAR = { code: '2', name: '2', brand: null, category: 'bar', servingLabel: '1 bar', kcal: 200, proteinG: 20, addedSugarG: 1, satFatG: 2, sodiumMg: 100, sugarAlcoholG: 0, ingredients: 'water', source: 'off' };
  const NOTHING_TO_SCORE = { code: '1', name: '1', brand: null, category: 'bar', servingLabel: null, kcal: null, proteinG: null, addedSugarG: null, satFatG: null, sodiumMg: null, sugarAlcoholG: null, ingredients: null, source: 'off' };

  it('keeps a day with scans but no Clean score apart from a day with no scans, and counts only scored products in the stack score', async () => {
    const db = nodeDb();
    await migrate(db);
    let clock = Date.UTC(2026, 11, 12, 15, 0);
    const log = makeScanLog(db, { now: () => clock, offsetOf: () => NY });
    const entry = (code: string, clean: number | null) => ({
      scan: { code, mode: 'food' as const, source: 'off', clean, gains: 70, safety: null, rulesVersion: RULES.version },
      product: { code, mode: 'food' as const, name: code, brand: null, source: 'off', data: clean === null ? NOTHING_TO_SCORE : SCORED_BAR },
    });
    const unscored = entry('1', null);
    await log.logScan(unscored.scan, unscored.product);
    await log.stackChange({ code: '1', mode: 'food' }, 'add');
    const only = buildLogView(await log.history(), { rules: RULES, avoid: EMPTY_AVOID_LIST, catalog: CATALOG, now: NOW, nowOffset: NY });
    // Home shows the stack card whenever the stack has products; its score is just empty.
    expect(only.stack).toHaveLength(1);
    expect(only.stackScore).toMatchObject({ n: 0, clean: null });
    const today = only.days.find((d) => d.day === only.today)!;
    expect(today).toMatchObject({ average: null, scanned: true });
    expect(only.days.filter((d) => d.scanned)).toHaveLength(1);

    const scored = entry('2', 80);
    clock += 1000;
    await log.logScan(scored.scan, scored.product);
    await log.stackChange({ code: '2', mode: 'food' }, 'add');
    const both = buildLogView(await log.history(), { rules: RULES, avoid: EMPTY_AVOID_LIST, catalog: CATALOG, now: NOW, nowOffset: NY });
    expect(both.stack).toHaveLength(2);
    // Two products in the stack, one in the average: the count beside the score must say 1.
    expect(both.stackScore.n).toBe(1);
    expect(both.stackScore.clean).not.toBeNull();
  });

  it('counts the labels read this week toward the weekly target, a label read twice once, unscorable ones too', async () => {
    const db = nodeDb();
    await migrate(db);
    // Saturday Dec 12, then a week later: last week's scans count for last week only.
    let clock = Date.UTC(2026, 11, 12, 15, 0);
    const log = makeScanLog(db, { now: () => clock, offsetOf: () => NY });
    const read = async (code: string, data: object) => {
      clock += 1000;
      await log.logScan(
        { code, mode: 'food', source: 'off', clean: null, gains: null, safety: null, rulesVersion: RULES.version },
        { code, mode: 'food', name: code, brand: null, source: 'off', data },
      );
    };
    const view = async () => buildLogView(await log.history(), { rules: RULES, avoid: EMPTY_AVOID_LIST, catalog: CATALOG, now: clock, nowOffset: NY });
    expect((await view()).labelsThisWeek).toBe(0);
    await read('2', SCORED_BAR);
    await read('1', NOTHING_TO_SCORE);
    await read('2', SCORED_BAR);
    expect((await view()).labelsThisWeek).toBe(2);
    clock = Date.UTC(2026, 11, 14, 15, 0);
    expect((await view()).labelsThisWeek).toBe(0);
    await read('2', SCORED_BAR);
    expect((await view()).labelsThisWeek).toBe(1);
  });

  it('names a swap target from the catalog when the log never stored it', async () => {
    const { view, history } = await seeded('20-weeks');
    const swap = history.swaps[0];
    const entry = CATALOG.products.find((e) => e.code === swap.to)!;
    expect(view.titleFor({ code: swap.to, mode: 'food' })).toContain(entry.name);
    expect(view.entryFor(swap.to)).toBe(entry);
    expect(view.titleFor({ code: 'nothing', mode: 'food' })).toBeNull();
  });
});

describe('swap-day', () => {
  const swapDay = (now: number) => seeded('swap-day', now);

  it('counts a swap made today on the day of the scan, the day before', async () => {
    const { view, history } = await swapDay(NOW);
    expect(history.swaps).toHaveLength(1);
    expect(view.today).toBe('2026-12-12');
    const scanDay = view.days.find((d) => d.day === '2026-12-11')!;
    const swapTarget = CATALOG.products.find((e) => e.code === history.swaps[0].to)!;
    // The strip shows the swap target's score on the scan's day, none on today, and the week agrees.
    expect(scanDay.average).toMatchObject({ n: 1 });
    expect(view.days.find((d) => d.day === view.today)!.average).toBeNull();
    const week = view.progress.weeks[view.progress.weeks.length - 1];
    expect(week.average).toEqual(scanDay.average);
    expect(view.titleFor({ code: swapTarget.code, mode: 'food' })).toContain(swapTarget.name);
  });

  it('puts both on Sunday, hours apart, when today is Sunday', async () => {
    // Sunday Dec 13, 2026, 6 PM in New York.
    const now = Date.UTC(2026, 11, 13, 23, 0);
    const { view, history } = await swapDay(now);
    expect(view.today).toBe('2026-12-13');
    const day = view.days.find((d) => d.day === '2026-12-13')!;
    expect(day.average).toMatchObject({ n: 1 });
    expect(history.scans).toHaveLength(1);
    expect(history.swaps[0].at - history.scans[0].at).toBeGreaterThanOrEqual(60 * 60_000);
    expect(view.progress.weeks[view.progress.weeks.length - 1].average).toEqual(day.average);
  });
});

describe('this week in a seed', () => {
  it('has scans and stays in the past just after midnight on a Sunday', async () => {
    // Sunday Dec 13, 2026, 12:03 AM in New York: three minutes into the week.
    const now = Date.UTC(2026, 11, 13, 5, 3);
    for (const name of SEEDS.filter((n) => n !== 'empty' && n !== 'swap-day')) {
      const ctx = { catalog: CATALOG, rules: RULES, avoid: EMPTY_AVOID_LIST, now, offset: NY };
      for (const e of seedPlan(name, ctx)) expect(e.at).toBeLessThanOrEqual(now);
      const { view } = await seeded(name, now);
      const week = view.progress.weeks[view.progress.weeks.length - 1];
      expect(week.start).toBe('2026-12-13');
      expect(week.average.n).toBeGreaterThanOrEqual(4);
    }
  });

  it('has scans whatever the weekday, even early on a Monday', async () => {
    // Monday Dec 7, 2026, 9 AM in New York.
    const { view } = await seeded('20-weeks', Date.UTC(2026, 11, 7, 14, 0));
    const now = view.progress.weeks[view.progress.weeks.length - 1];
    expect(now.current).toBe(true);
    expect(now.average.n).toBeGreaterThanOrEqual(4);
  });
});

describe('writeSeedInTurn', () => {
  /** A database that counts how deep BEGINs nest: SQLite itself would refuse a second BEGIN. */
  function watched() {
    const inner = nodeDb();
    const state = { open: 0, deepest: 0 };
    const db: LogDb = {
      ...inner,
      exec: async (sql) => {
        if (sql === 'BEGIN') state.deepest = Math.max(state.deepest, ++state.open);
        if (sql === 'COMMIT' || sql === 'ROLLBACK') state.open--;
        await new Promise((r) => setTimeout(r, 0));
        await inner.exec(sql);
      },
    };
    return { db, state };
  }
  const ctx = { catalog: CATALOG, rules: RULES, avoid: EMPTY_AVOID_LIST, now: NOW, offset: NY };

  it('never begins a transaction inside another: overlapping seeds and a live write', async () => {
    const { db, state } = watched();
    await migrate(db);
    const live = makeScanLog(db);
    const scan = { code: '1', mode: 'food' as const, source: null, clean: 80, gains: null, safety: null, rulesVersion: '1' };
    const product = { code: '1', mode: 'food' as const, name: 'x', brand: null, source: 'off', data: {} };
    await Promise.all([
      writeSeedInTurn(live, db, seedPlan('1-week', ctx)),
      live.logScan(scan, product),
      writeSeedInTurn(live, db, seedPlan('3-weeks', ctx)),
      live.logScan(scan, product),
    ]);
    expect(state.deepest).toBe(1);
    expect(state.open).toBe(0);
  });
});

describe('the store seed, for the App Store screenshots (store/README.md)', () => {
  it('climbs over 12 weeks, as the approved frames tell it', async () => {
    const { view } = await seeded('store');
    expect(view.progress.weeks.map((w) => w.average.clean)).toEqual([47, 51, 55, 51, 56, 59, 62, 69, 74, 74, 77, 81]);
    expect(view.progress.weeks.map((w) => w.stack.clean)).toEqual([49, 49, 58, 58, 64, 69, 69, 69, 71, 71, 71, 71]);
    expect(view.stackScore).toMatchObject({ n: 6, clean: 71 });
    expect(view.installWeek).toBe('2026-09-20');
  });

  it("puts this week's scans before 9:41 in the morning, as under the screenshots' status bar", async () => {
    // Captured on a Saturday at 10 PM or at 10 AM, or on a Wednesday at 10 PM, in New York: this
    // week's moved scans read as this morning, today's own afternoon scans too.
    for (const now of [Date.UTC(2026, 11, 13, 3, 0), Date.UTC(2026, 11, 12, 15, 0), Date.UTC(2026, 11, 10, 3, 0)]) {
      const midnight = now - ((now - 5 * 3600_000) % 86_400_000);
      const ctx = { catalog: CATALOG, rules: RULES, avoid: EMPTY_AVOID_LIST, now, offset: NY };
      const plan = seedPlan('store', ctx);
      const today = plan.filter((e) => e.kind === 'scan' && e.at >= midnight);
      expect(today.length).toBeGreaterThan(0);
      for (const e of today) expect(e.at).toBeLessThan(midnight + 9.5 * 3600_000);
      expect(plan.map((e) => e.at)).toEqual([...plan.map((e) => e.at)].sort((x, y) => x - y));
      const { view } = await seeded('store', now);
      expect(view.progress.weeks.map((w) => w.average.clean).slice(-1)).toEqual([81]);
    }
  });

  it('puts the birthday-cake tub first to fix, +9 to the stack', async () => {
    const { view } = await seeded('store');
    const [fix] = rankedSwaps(view.stack);
    expect([fix.title, fix.scores?.clean, fix.swap.title, fix.swap.gain]).toEqual(['Summit Whey Protein, Birthday Cake', 42, 'Iron Bloom Whey Isolate, Vanilla', 9]);
  });

  it('reads 58 to 69 at the check-in 8 weeks in, with what moved it', async () => {
    const { view, history } = await seeded('store');
    const month = checkinMonth({ day: addDays('2026-09-20', 56), scans: history.scans, stackEvents: history.stackEvents, scoreOf: view.scoreOf });
    expect([month.day, month.before.clean, month.after.clean, month.scans]).toEqual(['2026-11-15', 58, 69, 30]);
    expect(month.moved.map((m) => [view.titleFor(m), m.action, m.day])).toEqual([
      ['Summit Crunch Protein Bar, Frosted Brownie', 'remove', '2026-10-20'],
      ['Northfield Greek Yogurt, Vanilla', 'add', '2026-10-27'],
    ]);
  });

  it('shows made-up brands only, under barcodes no real product carries', async () => {
    const { view } = await seeded('store');
    const brands = new Set(['Summit', 'Summit Crunch', 'Peak Fury', 'Iron Bloom', 'Northfield', 'Oat & Whey']);
    for (const p of view.products.values()) {
      expect(p.code).toMatch(/^20\d{11}$/);
      expect(brands.has(p.row.brand ?? '')).toBe(true);
    }
    for (const e of storeCatalog(CATALOG, '2026-12-12').products) {
      expect(e.code).toMatch(/^20\d{11}$/);
      expect(brands.has(e.brand)).toBe(true);
      expect(e.store.url).toMatch(/^https:\/\/example\.com\//);
    }
  });

  it("answers Swaps' label database with made-up powders only, and other kinds with none", () => {
    const catalog = storeCatalog(CATALOG, '2026-12-12');
    const swaps = findFoodSwaps(STORE_FOODS.scw, catalog, RULES, new Date(Date.UTC(2026, 11, 12)), EMPTY_AVOID_LIST)!;
    const path = candidatesPath(swaps);
    expect(path).toBe('/v1/candidates/powder/dairy?gains=76');
    const body = storeCandidates(path, RULES, '2026-12-12');
    const exclude = new Set([...catalog.products.map((e) => e.code), STORE_FOODS.scw.code]);
    const picks = findNoPriceSwaps(swaps, body.candidates, RULES, catalog.rules.minClean, exclude);
    expect(picks.map((p) => p.candidate.brand)).toEqual(['Northfield', 'Iron Bloom', 'Oat & Whey']);
    for (const p of picks) {
      expect(p.candidate.code).toMatch(/^20\d{11}$/);
      expect(p.clean.score).toBeGreaterThan(42);
    }
    expect(databaseCounts(body, 42, catalog.rules.minClean)).toEqual({ checked: 3, passClean: 3, passSecond: 3 });
    for (const other of ['/v1/candidates/bar/dairy?gains=60', '/v1/candidates/powder/plant?gains=70', '/v1/candidates/preworkout?passed=0']) {
      expect(storeCandidates(other, RULES, '2026-12-12').candidates).toEqual([]);
    }
  });

  it("keeps this week's eight products in this week, whatever the day, and nothing after now", async () => {
    // Sunday just after midnight, Wednesday morning, and Saturday evening in New York.
    for (const now of [Date.UTC(2026, 11, 6, 5, 30), Date.UTC(2026, 11, 9, 14, 0), NOW]) {
      const { plan, view } = await seeded('store', now);
      expect(plan.every((e) => e.at <= now)).toBe(true);
      expect(view.progress.weeks).toHaveLength(12);
      expect(view.progress.weeks[11].average).toMatchObject({ n: 8, clean: 81 });
    }
  });
});
