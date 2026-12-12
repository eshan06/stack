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
    // A phone still on format 1, with a scan the milestone 3 app wrote.
    db.raw.exec(MIGRATIONS[0]);
    db.raw.exec("INSERT INTO meta (key, value) VALUES ('format', '1')");
    db.raw.exec("INSERT INTO scans (code, mode, scanned_at, source, clean, gains, rules_version) VALUES ('0842595133387', 'supplement', 1000, 'dsld', 95, NULL, '1.1.0')");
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
    expect(await migrate(db)).toEqual({ from: 1, to: FORMAT_VERSION });
    const log = makeScanLog(db, () => 1000);
    expect(await log.swapMade('748927055726', '753656709222')).toBe(true);
    expect(await log.count()).toMatchObject({ events: 1, swaps: 1 });
    expect(await db.all("SELECT value FROM meta WHERE key = 'format'")).toEqual([{ value: String(FORMAT_VERSION) }]);
  });

  it('adds the stack and UTC offsets to a format 2 log (milestone 5), reading older rows with the phone zone offset', async () => {
    const db = nodeDb();
    db.raw.exec(MIGRATIONS[0]);
    db.raw.exec(MIGRATIONS[1]);
    db.raw.exec("INSERT INTO meta (key, value) VALUES ('format', '2')");
    db.raw.exec("INSERT INTO scans (code, mode, scanned_at, source, clean, gains, rules_version) VALUES ('748927055726', 'food', 5000, 'usda', 37, 71, '1.2.0')");
    db.raw.exec("INSERT INTO swaps (from_code, to_code, at, day) VALUES ('748927055726', '753656709222', 6000, '1970-01-01')");
    expect(await migrate(db)).toEqual({ from: 2, to: FORMAT_VERSION });
    const log = makeScanLog(db, { now: () => 7000, offsetOf: () => -300 });
    const history = await log.history();
    expect(history.scans).toEqual([expect.objectContaining({ code: '748927055726', at: 5000, offset: -300 })]);
    // A store button tapped, never confirmed: format 4 drops it.
    expect(history.swaps).toEqual([]);
    expect(history.stackEvents).toEqual([]);
  });

  it('drops the swaps a format 3 log recorded for store buttons tapped, which nobody confirmed, and keeps the rest', async () => {
    const db = nodeDb();
    for (const step of MIGRATIONS.slice(0, 3)) db.raw.exec(step);
    db.raw.exec("INSERT INTO meta (key, value) VALUES ('format', '3')");
    db.raw.exec("INSERT INTO scans (code, mode, scanned_at, source, clean, gains, rules_version, utc_offset) VALUES ('748927055726', 'food', 5000, 'usda', 37, 71, '1.3.0', 0)");
    db.raw.exec("INSERT INTO swaps (from_code, to_code, at, day, utc_offset) VALUES ('748927055726', '753656709222', 6000, '1970-01-01', 0)");
    db.raw.exec("INSERT INTO stack_events (code, mode, action, at, utc_offset) VALUES ('748927055726', 'food', 'add', 5500, 0)");
    expect(await migrate(db)).toEqual({ from: 3, to: 4 });
    expect(await makeScanLog(db).count()).toMatchObject({ scans: 1, swaps: 0, stack_events: 1 });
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
    expect(await log.count()).toEqual({ scans: 2, products: 1, rules_seen: 1, events: 1, swaps: 0, stack_events: 0, meta: 1 });
    const [latest] = await log.recentScans();
    expect(latest).toMatchObject({ code: SCAN.code, clean: 90, safety: { passed: 3, total: 5 }, at: 1001 });
    expect(await db.all('SELECT name FROM products')).toEqual([{ name: 'C4 Original Watermelon' }]);
  });

  it('empties every table on "Delete my data", keeps the format version, and the log opens again afterwards', async () => {
    const db = nodeDb();
    await migrate(db);
    const log = makeScanLog(db);
    await log.logScan(SCAN, PRODUCT);
    await log.rulesSeen('1.1.0');
    await log.event('label-shared');
    await log.swapMade('748927055726', '753656709222');
    await log.stackChange({ code: SCAN.code, mode: 'supplement' }, 'add');
    await log.deleteAll();
    expect(await log.count()).toEqual({ scans: 0, products: 0, rules_seen: 0, events: 0, swaps: 0, stack_events: 0, meta: 1 });
    expect(await db.all('SELECT key FROM meta')).toEqual([{ key: 'format' }]);
    // The next launch opens it as it is: adding a column again would fail.
    expect(await migrate(db)).toEqual({ from: FORMAT_VERSION, to: FORMAT_VERSION });
    await log.logScan(SCAN, PRODUCT);
    expect((await log.recentScans())[0]).toMatchObject({ code: SCAN.code });
  });

  it('opens a log a milestone 4 app emptied with "Delete my data" (no format version, format 2 tables)', async () => {
    const db = nodeDb();
    db.raw.exec(MIGRATIONS[0]);
    db.raw.exec(MIGRATIONS[1]);
    expect(await migrate(db)).toEqual({ from: 0, to: FORMAT_VERSION });
    await makeScanLog(db).stackChange({ code: SCAN.code, mode: 'supplement' }, 'add');
    expect((await makeScanLog(db).history()).stackEvents).toHaveLength(1);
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
    expect(await log.count()).toEqual({ scans: 2, products: 1, rules_seen: 1, events: 1, swaps: 0, stack_events: 0, meta: 1 });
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

describe('a swap bought ("Did you buy it?" Yes)', () => {
  const noon = new Date(2026, 11, 12, 12).getTime();
  const YOURS = { code: '748927055726', mode: 'food' as const };
  const PICK = { code: '753656709222', mode: 'food' as const, name: 'Pure Protein Chocolate Deluxe', brand: 'Pure Protein', source: 'usda', data: { proteinG: 21 } };
  const setup = async () => {
    const db = nodeDb();
    await migrate(db);
    let t = noon;
    const log = makeScanLog(db, { now: () => t, offsetOf: () => -300 });
    return { db, log, later: () => (t += 60_000) };
  };
  const stackCodes = async (log: ReturnType<typeof makeScanLog>) => (await log.history()).stackEvents.map((e) => `${e.action} ${e.code}`);

  it('puts the pick in the stack in place of the product swapped away from, with the swap made', async () => {
    const { log, later } = await setup();
    await log.stackChange(YOURS, 'add');
    later();
    const changes = await log.confirmSwap(YOURS, PICK);
    expect(changes).toEqual({ swap: expect.any(Number), stackEvents: [expect.any(Number), expect.any(Number)], replaced: true });
    expect(await stackCodes(log)).toEqual(['add 748927055726', 'remove 748927055726', 'add 753656709222']);
    const history = await log.history();
    expect(history.swaps).toEqual([{ from: YOURS.code, to: PICK.code, at: noon + 60_000, offset: -300 }]);
    // The pick's label is kept, so the stack and the week can score it; no scan is logged.
    expect(history.products.map((p) => p.code)).toEqual([PICK.code]);
    expect(history.scans).toEqual([]);
  });

  it('takes all of it back with Undo', async () => {
    const { log } = await setup();
    await log.stackChange(YOURS, 'add');
    await log.undoChanges(await log.confirmSwap(YOURS, PICK));
    expect(await stackCodes(log)).toEqual(['add 748927055726']);
    expect((await log.history()).swaps).toEqual([]);
  });

  it('only records the swap made for a product that was scanned but not saved', async () => {
    const { log } = await setup();
    const changes = await log.confirmSwap(YOURS, PICK);
    expect(changes).toEqual({ swap: expect.any(Number), stackEvents: [], replaced: false });
    expect(await stackCodes(log)).toEqual([]);
    expect((await log.history()).swaps).toHaveLength(1);
  });

  it('keeps a pick already in the stack there once, and a label already stored as it is', async () => {
    const { log, db } = await setup();
    await log.logScan(
      { code: PICK.code, mode: 'food', source: 'usda', clean: 90, gains: 98, safety: null, rulesVersion: '1.4.0' },
      { ...PICK, data: { proteinG: 20, scanned: true } },
    );
    await log.stackChange(YOURS, 'add');
    await log.stackChange(PICK, 'add');
    const changes = await log.confirmSwap(YOURS, PICK);
    expect(changes.stackEvents).toHaveLength(1);
    expect(await stackCodes(log)).toEqual(['add 748927055726', 'add 753656709222', 'remove 748927055726']);
    expect(await db.all('SELECT data_json FROM products')).toEqual([{ data_json: JSON.stringify({ proteinG: 20, scanned: true }) }]);
  });

  it('records a pair once a day, and has nothing to undo for the swap made the second time', async () => {
    const { log } = await setup();
    await log.confirmSwap(YOURS, PICK);
    expect(await log.confirmSwap(YOURS, PICK)).toEqual({ swap: null, stackEvents: [], replaced: false });
  });
});

describe('the saved stack', () => {
  const BAR = { code: '748927055726', mode: 'food' as const };
  const PRE = { code: '0842595133387', mode: 'supplement' as const };

  it('writes one event per add or remove, with the time and the UTC offset it was made at', async () => {
    const db = nodeDb();
    await migrate(db);
    let t = 1000;
    const log = makeScanLog(db, { now: () => t++, offsetOf: () => -300 });
    expect(await log.stackChange(BAR, 'add')).toBe(1);
    expect(await log.stackChange(PRE, 'add')).toBe(2);
    expect(await log.stackChange(BAR, 'remove')).toBe(3);
    const { stackEvents } = await log.history();
    expect(stackEvents).toEqual([
      { id: 1, ...BAR, action: 'add', at: 1000, offset: -300 },
      { id: 2, ...PRE, action: 'add', at: 1001, offset: -300 },
      { id: 3, ...BAR, action: 'remove', at: 1002, offset: -300 },
    ]);
  });

  it('writes nothing when the stack already is that way', async () => {
    const db = nodeDb();
    await migrate(db);
    const log = makeScanLog(db);
    expect(await log.stackChange(BAR, 'remove')).toBeNull();
    await log.stackChange(BAR, 'add');
    expect(await log.stackChange(BAR, 'add')).toBeNull();
    // The same barcode as a supplement is another product.
    expect(await log.stackChange({ ...BAR, mode: 'supplement' }, 'add')).not.toBeNull();
    expect((await log.count()).stack_events).toBe(2);
  });

  it('undoes an add or a remove by deleting its event, so the history reads as if it never happened', async () => {
    const db = nodeDb();
    await migrate(db);
    const log = makeScanLog(db);
    await log.stackChange(BAR, 'add');
    const removed = await log.stackChange(BAR, 'remove');
    await log.undoStackEvent(removed!);
    expect((await log.history()).stackEvents.map((e) => e.action)).toEqual(['add']);
    // After the undo the product is in the stack, so removing it again writes an event.
    expect(await log.stackChange(BAR, 'remove')).not.toBeNull();
  });

  it('tells its listener after every write, and not after a read', async () => {
    const db = nodeDb();
    await migrate(db);
    const onChange = jest.fn();
    const log = makeScanLog(db, { onChange });
    await log.logScan(SCAN, PRODUCT);
    await log.swapMade('748927055726', '753656709222');
    const id = await log.stackChange(BAR, 'add');
    await log.undoStackEvent(id!);
    await log.history();
    await log.count();
    expect(onChange).toHaveBeenCalledTimes(4);
    await log.deleteAll();
    expect(onChange).toHaveBeenCalledTimes(5);
  });

  it('replaces a stored product with a newer copy without logging a scan, and only one it has', async () => {
    const db = nodeDb();
    await migrate(db);
    let t = 1000;
    const onChange = jest.fn();
    const log = makeScanLog(db, { now: () => t++, onChange });
    await log.logScan(SCAN, PRODUCT);
    const newer = { ...PRODUCT, name: 'C4 Original Icy Blue Razz', data: { rows: [1] }, sourceInfo: { id: 'dsld' } };
    expect(await log.updateProduct(newer)).toBe(true);
    expect(await log.updateProduct({ ...newer, code: '0000000000017' })).toBe(false);
    expect(await log.count()).toMatchObject({ scans: 1, products: 1 });
    expect((await log.history()).products).toEqual([{ ...newer, savedAt: 1001 }]);
    expect(onChange).toHaveBeenCalledTimes(3);
  });

  it('reads the whole history: scans with their offsets, products with their labels, rules versions oldest first', async () => {
    const db = nodeDb();
    await migrate(db);
    let t = 1000;
    const log = makeScanLog(db, { now: () => t++, offsetOf: () => 60 });
    await log.rulesSeen('1.1.0');
    await log.logScan({ ...SCAN, rulesVersion: '1.2.0' }, PRODUCT);
    const history = await log.history();
    expect(history.scans).toEqual([expect.objectContaining({ id: 1, code: SCAN.code, mode: 'supplement', at: 1001, offset: 60, clean: 95 })]);
    expect(history.products).toEqual([{ ...PRODUCT, sourceInfo: null, savedAt: 1001 }]);
    expect(history.rulesSeen).toEqual([
      { version: '1.1.0', at: 1000 },
      { version: '1.2.0', at: 1001 },
    ]);
  });
});

describe('the backup (accounts)', () => {
  const STACK_BAR = { code: '0850027880037', mode: 'food' as const };

  async function filled() {
    const db = nodeDb();
    await migrate(db);
    let t = 1000;
    const log = makeScanLog(db, { now: () => t++, offsetOf: () => -300 });
    await log.rulesSeen('1.2.0');
    await log.logScan(SCAN, PRODUCT);
    await log.swapMade('748927055726', '753656709222');
    await log.stackChange(STACK_BAR, 'add');
    await log.event('label-read', { code: SCAN.code });
    return { db, log };
  }

  it('exports every row a backup keeps, and another phone writes them back the same', async () => {
    const { log } = await filled();
    const exported = await log.exportLog();
    expect(exported.scans).toEqual([expect.objectContaining({ code: SCAN.code, offset: -300, safetyPassed: 3, safetyTotal: 5, rulesVersion: '1.1.0' })]);
    expect(exported.products).toEqual([expect.objectContaining({ code: PRODUCT.code, name: 'C4 Original', data: PRODUCT.data })]);
    expect(exported.swaps).toEqual([expect.objectContaining({ from: '748927055726', to: '753656709222', offset: -300 })]);
    expect(exported.stackEvents).toEqual([expect.objectContaining({ code: STACK_BAR.code, action: 'add', offset: -300 })]);
    expect(exported.events).toEqual([expect.objectContaining({ name: 'label-read', data: { code: SCAN.code } })]);
    expect(exported.rulesSeen.map((r) => r.version)).toEqual(['1.2.0', '1.1.0']);

    const other = nodeDb();
    await migrate(other);
    const otherLog = makeScanLog(other);
    await otherLog.replaceLog(exported);
    expect(await otherLog.exportLog()).toEqual(exported);
    expect((await otherLog.history()).scans).toHaveLength(1);
  });

  it('replaces what was there, all or nothing', async () => {
    const { log } = await filled();
    const before = await log.exportLog();
    const bad = { ...before, scans: [{ ...before.scans[0], code: null as unknown as string }] };
    await expect(log.replaceLog(bad)).rejects.toThrow();
    expect(await log.exportLog()).toEqual(before);
    await log.replaceLog({ scans: [], products: [], rulesSeen: [], swaps: [], stackEvents: [], events: [] });
    expect(await log.count()).toMatchObject({ scans: 0, products: 0, swaps: 0, stack_events: 0, events: 0 });
  });

  it('merges a backup in one turn, so a scan made meanwhile is never lost, and says it changed', async () => {
    const { db, log } = await filled();
    const onChange = jest.fn();
    const watched = makeScanLog(db, { onChange, now: () => 5000 });
    const incoming = { ...(await log.exportLog()), scans: [] };
    let release!: () => void;
    const gate = new Promise<void>((resolve) => (release = resolve));
    const merging = watched.mergeLog((mine) => ({ ...mine, events: [...mine.events, { name: 'restored', at: 4000, data: null }] }));
    // A scan that comes in while the merge runs waits for it, then lands on top of it.
    const scanning = gate.then(() => watched.logScan({ ...SCAN, code: '000000000001' }, { ...PRODUCT, code: '000000000001' }));
    release();
    const merged = await merging;
    await scanning;
    expect(merged.events.map((e) => e.name)).toEqual(['label-read', 'restored']);
    const after = await watched.exportLog();
    expect(after.scans.map((s) => s.code)).toEqual([SCAN.code, '000000000001']);
    expect(after.events.map((e) => e.name)).toEqual(['label-read', 'restored']);
    expect(incoming.scans).toEqual([]);
    expect(onChange).toHaveBeenCalledTimes(2);
  });
});
