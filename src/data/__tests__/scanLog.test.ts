/**
 * The scan log on a real SQLite engine (Node's built-in node:sqlite), through the same small
 * interface expo-sqlite fills in the app.
 */
import { DatabaseSync } from 'node:sqlite';

import { FORMAT_VERSION, localDay, MIGRATIONS, makeScanLog, migrate, TABLES, type LogDb } from '../scanLog';

function nodeDb(): LogDb & { raw: DatabaseSync } {
  const raw = new DatabaseSync(':memory:');
  return {
    raw,
    exec: async (sql) => void raw.exec(sql),
    run: async (sql, ...params) => void raw.prepare(sql).run(...params),
    all: async <T,>(sql: string, ...params: (string | number | null)[]) => raw.prepare(sql).all(...params) as T[],
  };
}

const SCAN = { code: '0842595133387', mode: 'supplement' as const, source: 'dsld', clean: 95, gains: null, safety: { passed: 3, total: 5 }, rulesVersion: '1.1.0' };
const PRODUCT = { code: '0842595133387', mode: 'supplement' as const, name: 'C4 Original', brand: 'Cellucor', source: 'dsld', data: { rows: [] } };

describe('format and migrations', () => {
  it('creates every table at the current format on a new phone', async () => {
    const db = nodeDb();
    expect(await migrate(db)).toEqual({ from: 0, to: FORMAT_VERSION });
    const tables = (await db.all<{ name: string }>("SELECT name FROM sqlite_master WHERE type = 'table'")).map((t) => t.name);
    for (const t of TABLES) expect(tables).toContain(t);
    expect(await db.all("SELECT value FROM meta WHERE key = 'format'")).toEqual([{ value: String(FORMAT_VERSION) }]);
  });

  it('does nothing the second time', async () => {
    const db = nodeDb();
    await migrate(db);
    expect(await migrate(db)).toEqual({ from: FORMAT_VERSION, to: FORMAT_VERSION });
  });

  it('upgrades a log one step at a time and keeps what it holds', async () => {
    const db = nodeDb();
    // A phone still on format 1.
    db.raw.exec(MIGRATIONS[0]);
    db.raw.exec("INSERT INTO meta (key, value) VALUES ('format', '1')");
    await makeScanLog(db).logScan(SCAN, PRODUCT);
    const result = await migrate(db);
    expect(result).toEqual({ from: 1, to: FORMAT_VERSION });
    expect((await makeScanLog(db).count()).scans).toBe(1);
  });

  it('adds the swaps table to a format 1 log (milestone 4) and keeps the scans and events', async () => {
    const db = nodeDb();
    db.raw.exec(MIGRATIONS[0]);
    db.raw.exec("INSERT INTO meta (key, value) VALUES ('format', '1')");
    db.raw.exec("INSERT INTO events (name, at, data_json) VALUES ('label-read', 1, NULL)");
    const before = (await db.all<{ name: string }>("SELECT name FROM sqlite_master WHERE type = 'table' AND name = 'swaps'")).length;
    expect(before).toBe(0);
    expect(await migrate(db)).toEqual({ from: 1, to: 2 });
    const log = makeScanLog(db, () => 1000);
    expect(await log.swapMade('748927055726', '753656709222')).toBe(true);
    expect(await log.count()).toMatchObject({ events: 1, swaps: 1 });
    expect(await db.all("SELECT value FROM meta WHERE key = 'format'")).toEqual([{ value: '2' }]);
  });

  it('leaves a log from a newer app alone', async () => {
    const db = nodeDb();
    await migrate(db);
    db.raw.exec(`UPDATE meta SET value = '${FORMAT_VERSION + 1}' WHERE key = 'format'`);
    expect(await migrate(db)).toEqual({ from: FORMAT_VERSION + 1, to: FORMAT_VERSION + 1, newer: true });
  });

  it('rolls a failed step back', async () => {
    const db = nodeDb();
    const failing: LogDb = { ...db, exec: async (sql) => (sql.includes('CREATE TABLE IF NOT EXISTS events') ? Promise.reject(new Error('disk full')) : db.exec(sql)) };
    await expect(migrate(failing)).rejects.toThrow('disk full');
    expect(await db.all("SELECT name FROM sqlite_master WHERE type = 'table' AND name = 'meta'")).toEqual([]);
  });
});

describe('the log', () => {
  it('keeps each scan, the last product per barcode, rules versions and events', async () => {
    const db = nodeDb();
    await migrate(db);
    let t = 1000;
    const log = makeScanLog(db, () => t++);
    await log.logScan(SCAN, PRODUCT);
    await log.logScan({ ...SCAN, clean: 90 }, { ...PRODUCT, name: 'C4 Original Watermelon' });
    await log.rulesSeen('1.1.0');
    await log.rulesSeen('1.1.0');
    await log.event('label-read', { rows: 12 });
    expect(await log.count()).toEqual({ scans: 2, products: 1, rules_seen: 1, events: 1, swaps: 0, meta: 1 });
    const [latest] = await log.recentScans();
    expect(latest).toMatchObject({ code: SCAN.code, clean: 90, safety: { passed: 3, total: 5 }, at: 1001 });
    expect(await db.all('SELECT name FROM products')).toEqual([{ name: 'C4 Original Watermelon' }]);
  });

  it('empties every table on "Delete my data", meta included, and the log opens again afterwards', async () => {
    const db = nodeDb();
    await migrate(db);
    const log = makeScanLog(db);
    await log.logScan(SCAN, PRODUCT);
    await log.rulesSeen('1.1.0');
    await log.event('label-shared');
    await log.swapMade('748927055726', '753656709222');
    await log.deleteAll();
    expect(await log.count()).toEqual({ scans: 0, products: 0, rules_seen: 0, events: 0, swaps: 0, meta: 0 });
    expect(await migrate(db)).toEqual({ from: 0, to: FORMAT_VERSION });
    await log.logScan(SCAN, PRODUCT);
    expect((await log.recentScans())[0]).toMatchObject({ code: SCAN.code });
    expect((await log.count()).meta).toBe(1);
  });

  it('records the rules version of a scan made after "Delete my data" in the same session', async () => {
    const db = nodeDb();
    await migrate(db);
    const log = makeScanLog(db, () => 5000);
    await log.rulesSeen('1.1.0');
    await log.deleteAll();
    await log.logScan(SCAN, PRODUCT);
    expect(await db.all('SELECT version, first_seen_at FROM rules_seen')).toEqual([{ version: '1.1.0', first_seen_at: 5000 }]);
  });

  it('runs overlapping calls one at a time, so none lands inside another transaction', async () => {
    const db = nodeDb();
    await migrate(db);
    // Every statement yields, as a real connection does, so unserialized calls would interleave.
    const slow: LogDb = {
      raw: db.raw,
      exec: async (sql) => (await Promise.resolve(), db.exec(sql)),
      run: async (sql, ...p) => (await Promise.resolve(), db.run(sql, ...p)),
      all: async <T,>(sql: string, ...p: (string | number | null)[]) => (await Promise.resolve(), db.all<T>(sql, ...p)),
    } as LogDb;
    const log = makeScanLog(slow);
    await Promise.all([log.logScan(SCAN, PRODUCT), log.rulesSeen('1.1.0'), log.logScan({ ...SCAN, clean: 80 }, PRODUCT), log.event('label-read')]);
    expect(await log.count()).toEqual({ scans: 2, products: 1, rules_seen: 1, events: 1, swaps: 0, meta: 1 });
  });

  it('keeps going after a failed call', async () => {
    const db = nodeDb();
    await migrate(db);
    const log = makeScanLog(db);
    const bad = log.logScan({ ...SCAN, mode: 'nope' as 'food' }, PRODUCT);
    const good = log.logScan(SCAN, PRODUCT);
    await expect(bad).rejects.toThrow();
    await good;
    expect((await log.count()).scans).toBe(1);
  });
});

describe('swaps made', () => {
  const DAY = 24 * 60 * 60 * 1000;
  const noon = new Date(2026, 11, 7, 12).getTime();

  it('keeps one swap per pair a day, with its barcodes and time', async () => {
    const db = nodeDb();
    await migrate(db);
    let t = noon;
    const log = makeScanLog(db, () => t);
    expect(await log.swapMade('748927055726', '753656709222')).toBe(true);
    t += 60_000;
    expect(await log.swapMade('748927055726', '753656709222')).toBe(false);
    expect(await log.swapMade('748927055726', '850000429093')).toBe(true);
    expect(await log.swapMade('834266909650', '753656709222')).toBe(true);
    t = noon + DAY;
    expect(await log.swapMade('748927055726', '753656709222')).toBe(true);
    expect((await log.count()).swaps).toBe(4);
    expect((await log.swapsMade())[0]).toEqual({ from: '748927055726', to: '753656709222', at: noon + DAY });
    expect(await db.all('SELECT day FROM swaps ORDER BY id LIMIT 1')).toEqual([{ day: localDay(noon) }]);
  });

  it('counts a swap from a label without a barcode once a day too', async () => {
    const db = nodeDb();
    await migrate(db);
    const log = makeScanLog(db, () => noon);
    expect(await log.swapMade(null, '842595133387')).toBe(true);
    expect(await log.swapMade(null, '842595133387')).toBe(false);
    expect(await log.swapsMade()).toEqual([{ from: null, to: '842595133387', at: noon }]);
  });

  it('uses the local calendar date', () => {
    expect(localDay(new Date(2026, 0, 5, 23, 59).getTime())).toBe('2026-01-05');
    expect(localDay(new Date(2026, 0, 6, 0, 1).getTime())).toBe('2026-01-06');
  });
});
