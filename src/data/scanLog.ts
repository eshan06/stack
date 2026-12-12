/**
 * The scan log: what this phone looked up and what it showed, kept on the phone in SQLite, and
 * backed up for someone who signs in (src/data/account/). Home, the stack, Progress and Scan
 * history are all read from it.
 *
 *   scans         one row per result shown: barcode, mode, scores and safety passes, rules version
 *   products      the last label or product seen for each barcode, as shown
 *   rules_seen    each rules version this phone has used, and when it first did
 *   events        app events worth keeping, such as a label photo read or shared
 *   swaps         each swap made: a pick the person said they bought ("Did you buy it?" Yes,
 *                 after its store button), from one barcode to another; one row per pair a day
 *   stack_events  each product added to or removed from the saved stack, so the stack on any
 *                 past day, and so the stack score's history, can be rebuilt
 *   meta          the format version
 *
 * Times are UTC milliseconds. Scans, swaps and stack events also keep the phone's UTC offset
 * at that moment (minutes east of UTC), so each stays in the week it was made in after travel
 * or a daylight saving change (see core/weeks.ts).
 *
 * The format is versioned: MIGRATIONS[n] takes a database from format n to n + 1, and a
 * database from a newer app is left alone rather than damaged. "Delete my data" empties every
 * table and keeps only the format version, which describes the empty tables that remain: a
 * migration that adds a column cannot run twice on the same table.
 *
 * One connection serves every call, and a transaction is several statements, so the log runs
 * its calls one at a time: no call can land inside another's transaction.
 */

import type { BackupLog } from '../core/backup';
import type { Mode, ProductRef, StackAction, StackEvent } from '../core/stack';
import { offsetAt } from '../core/weeks';

/** The slice of a SQLite connection the log needs; expo-sqlite in the app, node:sqlite in tests. */
export interface LogDb {
  exec(sql: string): Promise<void>;
  run(sql: string, ...params: (string | number | null)[]): Promise<void>;
  all<T>(sql: string, ...params: (string | number | null)[]): Promise<T[]>;
}

export const TABLES = ['scans', 'products', 'rules_seen', 'events', 'swaps', 'stack_events', 'meta'] as const;

/** MIGRATIONS[n] upgrades format n to n + 1. Never edit a shipped step: add one. */
export const MIGRATIONS: readonly string[] = [
  `CREATE TABLE IF NOT EXISTS meta (key TEXT PRIMARY KEY NOT NULL, value TEXT NOT NULL);
   CREATE TABLE IF NOT EXISTS scans (
     id INTEGER PRIMARY KEY AUTOINCREMENT,
     code TEXT NOT NULL,
     mode TEXT NOT NULL CHECK (mode IN ('food', 'supplement')),
     scanned_at INTEGER NOT NULL,
     source TEXT,
     clean INTEGER,
     gains INTEGER,
     safety_passed INTEGER,
     safety_total INTEGER,
     rules_version TEXT NOT NULL
   );
   CREATE INDEX IF NOT EXISTS scans_by_time ON scans (scanned_at);
   CREATE TABLE IF NOT EXISTS products (
     code TEXT NOT NULL,
     mode TEXT NOT NULL CHECK (mode IN ('food', 'supplement')),
     name TEXT,
     brand TEXT,
     source TEXT NOT NULL,
     data_json TEXT NOT NULL,
     saved_at INTEGER NOT NULL,
     PRIMARY KEY (code, mode)
   );
   CREATE TABLE IF NOT EXISTS rules_seen (version TEXT PRIMARY KEY NOT NULL, first_seen_at INTEGER NOT NULL);
   CREATE TABLE IF NOT EXISTS events (
     id INTEGER PRIMARY KEY AUTOINCREMENT,
     name TEXT NOT NULL,
     at INTEGER NOT NULL,
     data_json TEXT
   );`,
  // Format 2 (milestone 4): swaps made. `day` is the phone's local date, so a pair counts once a day.
  `CREATE TABLE IF NOT EXISTS swaps (
     id INTEGER PRIMARY KEY AUTOINCREMENT,
     from_code TEXT,
     to_code TEXT NOT NULL,
     at INTEGER NOT NULL,
     day TEXT NOT NULL
   );
   CREATE INDEX IF NOT EXISTS swaps_by_day ON swaps (day, to_code);`,
  // Format 3 (milestone 5): the saved stack, the UTC offset each scan and swap was made at, and
  // each product's data source in full, so a saved product opens again after a restart. Rows
  // from before have no offset; they are read with the offset the phone's zone gives that moment.
  `ALTER TABLE scans ADD COLUMN utc_offset INTEGER;
   ALTER TABLE swaps ADD COLUMN utc_offset INTEGER;
   ALTER TABLE products ADD COLUMN source_json TEXT;
   CREATE TABLE IF NOT EXISTS stack_events (
     id INTEGER PRIMARY KEY AUTOINCREMENT,
     code TEXT NOT NULL,
     mode TEXT NOT NULL CHECK (mode IN ('food', 'supplement')),
     action TEXT NOT NULL CHECK (action IN ('add', 'remove')),
     at INTEGER NOT NULL,
     utc_offset INTEGER NOT NULL
   );
   CREATE INDEX IF NOT EXISTS stack_events_by_product ON stack_events (code, mode, at);`,
  // Format 4: a swap made is a purchase the person confirmed, no longer a store button tapped.
  // Every row before this was a tap that nobody confirmed, so none of them is counted any more.
  `DELETE FROM swaps;`,
];

export const FORMAT_VERSION = MIGRATIONS.length;

export type MigrateResult = { from: number; to: number } | { from: number; to: number; newer: true };

async function formatOf(db: LogDb): Promise<number> {
  const hasMeta = await db.all<{ name: string }>("SELECT name FROM sqlite_master WHERE type = 'table' AND name = 'meta'");
  if (hasMeta.length === 0) return 0;
  const row = await db.all<{ value: string }>("SELECT value FROM meta WHERE key = 'format'");
  return row.length ? Number(row[0].value) : 0;
}

/** Brings the log to the current format, one step at a time, each step in a transaction. */
export async function migrate(db: LogDb): Promise<MigrateResult> {
  const from = await formatOf(db);
  // A newer app wrote this: leave it as it is.
  if (from > FORMAT_VERSION) return { from, to: from, newer: true };
  for (let v = from; v < FORMAT_VERSION; v++) {
    await db.exec('BEGIN');
    try {
      await db.exec(MIGRATIONS[v]);
      await db.run("INSERT INTO meta (key, value) VALUES ('format', ?) ON CONFLICT (key) DO UPDATE SET value = excluded.value", String(v + 1));
      await db.exec('COMMIT');
    } catch (e) {
      await db.exec('ROLLBACK');
      throw e;
    }
  }
  return { from, to: FORMAT_VERSION };
}

export type ScanEntry = {
  code: string;
  mode: Mode;
  source: string | null;
  clean: number | null;
  gains: number | null;
  safety: { passed: number; total: number } | null;
  rulesVersion: string;
};

export type ProductEntry = {
  code: string;
  mode: Mode;
  name: string | null;
  brand: string | null;
  source: string;
  /** The product or label as the result screen showed it. */
  data: unknown;
  /** Where the data came from, in full (name, link, license), as the result screen showed it. */
  sourceInfo?: unknown;
};

export type SwapMade = { from: string | null; to: string; at: number };

/**
 * What "Did you buy it?" Yes wrote: the swap-made row (null when the pair was already made today),
 * the stack events, and whether the pick took the other product's place in the stack.
 */
export type SwapChanges = { swap: number | null; stackEvents: number[]; replaced: boolean };

/** The phone's local calendar date, YYYY-MM-DD. */
export function localDay(ms: number): string {
  const d = new Date(ms);
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

/** One scan as the history screens read it: the scan row with its offset, never missing. */
export type ScanRow = ScanEntry & { id: number; at: number; offset: number };

export type SwapRow = { from: string | null; to: string; at: number; offset: number };

/** A stored product; `sourceInfo` is null for one stored before milestone 5. */
export type ProductRow = ProductEntry & { sourceInfo: unknown; savedAt: number };

export type RulesSeen = { version: string; at: number };

/** Everything the stack, Progress and Scan history need, read in one turn. */
export type LogHistory = {
  scans: ScanRow[];
  swaps: SwapRow[];
  stackEvents: StackEvent[];
  products: ProductRow[];
  /** Oldest first. */
  rulesSeen: RulesSeen[];
};

export type LogOptions = {
  now?: () => number;
  /** The phone's UTC offset at a moment, in minutes east of UTC. */
  offsetOf?: (ms: number) => number;
  /** Called after every write, so screens showing the log can read it again. */
  onChange?: () => void;
};

export function makeScanLog(db: LogDb, nowOrOptions: (() => number) | LogOptions = {}) {
  const options: LogOptions = typeof nowOrOptions === 'function' ? { now: nowOrOptions } : nowOrOptions;
  const now = options.now ?? Date.now;
  const offsetOf = options.offsetOf ?? offsetAt;
  const changed = () => options.onChange?.();

  let tail: Promise<unknown> = Promise.resolve();
  const inTurn = <T,>(work: () => Promise<T>): Promise<T> => {
    const result = tail.then(work);
    tail = result.catch(() => {});
    return result;
  };
  /** A write: runs in turn, then tells whoever listens that the log changed. */
  const writing = <T,>(work: () => Promise<T>): Promise<T> =>
    inTurn(work).then((value) => {
      changed();
      return value;
    });

  async function inTransaction(work: () => Promise<void>): Promise<void> {
    await db.exec('BEGIN');
    try {
      await work();
      await db.exec('COMMIT');
    } catch (e) {
      await db.exec('ROLLBACK');
      throw e;
    }
  }

  const offsetFor = (value: unknown, at: number) => (value === null || value === undefined ? offsetOf(at) : Number(value));

  return {
    /** Runs `work` alone, in turn with every other call, as a write: for a caller that holds the same connection. */
    exclusive: <T,>(work: () => Promise<T>): Promise<T> => writing(work),

    logScan: (scan: ScanEntry, product: ProductEntry): Promise<void> =>
      writing(async () => {
        const at = now();
        await inTransaction(async () => {
          await db.run(
            'INSERT INTO scans (code, mode, scanned_at, source, clean, gains, safety_passed, safety_total, rules_version, utc_offset) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)',
            scan.code,
            scan.mode,
            at,
            scan.source,
            scan.clean,
            scan.gains,
            scan.safety?.passed ?? null,
            scan.safety?.total ?? null,
            scan.rulesVersion,
            offsetOf(at),
          );
          await db.run('INSERT INTO rules_seen (version, first_seen_at) VALUES (?, ?) ON CONFLICT (version) DO NOTHING', scan.rulesVersion, at);
          await db.run(
            `INSERT INTO products (code, mode, name, brand, source, data_json, saved_at, source_json) VALUES (?, ?, ?, ?, ?, ?, ?, ?)
             ON CONFLICT (code, mode) DO UPDATE SET name = excluded.name, brand = excluded.brand, source = excluded.source,
               data_json = excluded.data_json, saved_at = excluded.saved_at, source_json = excluded.source_json`,
            product.code,
            product.mode,
            product.name,
            product.brand,
            product.source,
            JSON.stringify(product.data),
            at,
            product.sourceInfo === undefined ? null : JSON.stringify(product.sourceInfo),
          );
        });
      }),

    /**
     * Replaces a stored product with a newer copy of it, without logging a scan. Resolves false,
     * and stores nothing, when the log has no product under that barcode and mode.
     */
    updateProduct: (product: ProductEntry): Promise<boolean> =>
      writing(async () => {
        const stored = await db.all<{ n: number }>('SELECT COUNT(*) AS n FROM products WHERE code = ? AND mode = ?', product.code, product.mode);
        if (stored[0].n === 0) return false;
        await db.run(
          'UPDATE products SET name = ?, brand = ?, source = ?, data_json = ?, saved_at = ?, source_json = ? WHERE code = ? AND mode = ?',
          product.name,
          product.brand,
          product.source,
          JSON.stringify(product.data),
          now(),
          product.sourceInfo === undefined ? null : JSON.stringify(product.sourceInfo),
          product.code,
          product.mode,
        );
        return true;
      }),

    rulesSeen: (version: string): Promise<void> =>
      inTurn(() => db.run('INSERT INTO rules_seen (version, first_seen_at) VALUES (?, ?) ON CONFLICT (version) DO NOTHING', version, now())),

    event: (name: string, data: Record<string, string | number | boolean | null> | null = null): Promise<void> =>
      inTurn(() => db.run('INSERT INTO events (name, at, data_json) VALUES (?, ?, ?)', name, now(), data ? JSON.stringify(data) : null)),

    /**
     * A swap made: a pick the person bought. One row per pair a day; `from` is null for a label
     * read from photos without a barcode. Resolves true when a row was written.
     */
    swapMade: (from: string | null, to: string): Promise<boolean> =>
      writing(async () => {
        const at = now();
        const day = localDay(at);
        const seen = await db.all<{ n: number }>('SELECT COUNT(*) AS n FROM swaps WHERE from_code IS ? AND to_code = ? AND day = ?', from, to, day);
        if (seen[0].n > 0) return false;
        await db.run('INSERT INTO swaps (from_code, to_code, at, day, utc_offset) VALUES (?, ?, ?, ?, ?)', from, to, at, day, offsetOf(at));
        return true;
      }),

    swapsMade: (limit = 50): Promise<SwapMade[]> =>
      inTurn(async () => {
        const rows = await db.all<{ from_code: string | null; to_code: string; at: number }>(
          'SELECT from_code, to_code, at FROM swaps ORDER BY at DESC, id DESC LIMIT ?',
          limit,
        );
        return rows.map((r) => ({ from: r.from_code === null ? null : String(r.from_code), to: String(r.to_code), at: Number(r.at) }));
      }),

    /**
     * Adds a product to the stack or removes it, as one event. Resolves the event's id, which
     * Undo hands back to `undoStackEvent`, or null when the stack already was that way.
     */
    stackChange: (product: ProductRef, action: StackAction): Promise<number | null> =>
      writing(async () => {
        const last = await db.all<{ action: string }>(
          'SELECT action FROM stack_events WHERE code = ? AND mode = ? ORDER BY at DESC, id DESC LIMIT 1',
          product.code,
          product.mode,
        );
        const isIn = last.length > 0 && last[0].action === 'add';
        if (isIn === (action === 'add')) return null;
        const at = now();
        await db.run(
          'INSERT INTO stack_events (code, mode, action, at, utc_offset) VALUES (?, ?, ?, ?, ?)',
          product.code,
          product.mode,
          action,
          at,
          offsetOf(at),
        );
        const row = await db.all<{ id: number }>('SELECT last_insert_rowid() AS id');
        return Number(row[0].id);
      }),

    /** Undo: the event is deleted, so the history reads as if it never happened. */
    undoStackEvent: (id: number): Promise<void> => writing(() => db.run('DELETE FROM stack_events WHERE id = ?', id)),

    /**
     * "Did you buy it?" Yes: the swap made, and, when the product swapped away from is in the
     * stack, the pick in its place there (a remove and an add, as any save and remove), all at
     * once. The pick's label is stored when the log has none for it, so the stack and the week
     * can score it; no scan is logged. Resolves what Undo hands back to `undoChanges`.
     */
    confirmSwap: (from: ProductRef | null, pick: ProductEntry): Promise<SwapChanges> =>
      writing(async () => {
        const at = now();
        const day = localDay(at);
        const offset = offsetOf(at);
        const changes: SwapChanges = { swap: null, stackEvents: [], replaced: false };
        const lastId = async () => Number((await db.all<{ id: number }>('SELECT last_insert_rowid() AS id'))[0].id);
        const isIn = async (ref: ProductRef) => {
          const last = await db.all<{ action: string }>(
            'SELECT action FROM stack_events WHERE code = ? AND mode = ? ORDER BY at DESC, id DESC LIMIT 1',
            ref.code,
            ref.mode,
          );
          return last.length > 0 && last[0].action === 'add';
        };
        const stackEvent = async (ref: ProductRef, action: StackAction) => {
          await db.run('INSERT INTO stack_events (code, mode, action, at, utc_offset) VALUES (?, ?, ?, ?, ?)', ref.code, ref.mode, action, at, offset);
          changes.stackEvents.push(await lastId());
        };
        await inTransaction(async () => {
          await db.run(
            `INSERT INTO products (code, mode, name, brand, source, data_json, saved_at, source_json) VALUES (?, ?, ?, ?, ?, ?, ?, ?)
             ON CONFLICT (code, mode) DO NOTHING`,
            pick.code,
            pick.mode,
            pick.name,
            pick.brand,
            pick.source,
            JSON.stringify(pick.data),
            at,
            pick.sourceInfo === undefined ? null : JSON.stringify(pick.sourceInfo),
          );
          const fromCode = from?.code ?? null;
          const seen = await db.all<{ n: number }>('SELECT COUNT(*) AS n FROM swaps WHERE from_code IS ? AND to_code = ? AND day = ?', fromCode, pick.code, day);
          if (seen[0].n === 0) {
            await db.run('INSERT INTO swaps (from_code, to_code, at, day, utc_offset) VALUES (?, ?, ?, ?, ?)', fromCode, pick.code, at, day, offset);
            changes.swap = await lastId();
          }
          if (from && (await isIn(from))) {
            await stackEvent(from, 'remove');
            const to = { code: pick.code, mode: pick.mode };
            if (!(await isIn(to))) await stackEvent(to, 'add');
            changes.replaced = true;
          }
        });
        return changes;
      }),

    /** Undo of several changes at once: the stack events and the swap made are deleted. */
    undoChanges: (changes: Pick<SwapChanges, 'swap' | 'stackEvents'>): Promise<void> =>
      writing(() =>
        inTransaction(async () => {
          for (const id of changes.stackEvents) await db.run('DELETE FROM stack_events WHERE id = ?', id);
          if (changes.swap !== null) await db.run('DELETE FROM swaps WHERE id = ?', changes.swap);
        }),
      ),

    history: (): Promise<LogHistory> =>
      inTurn(async () => {
        const scans = await db.all<Record<string, string | number | null>>('SELECT * FROM scans ORDER BY scanned_at, id');
        const swaps = await db.all<Record<string, string | number | null>>('SELECT * FROM swaps ORDER BY at, id');
        const stack = await db.all<Record<string, string | number | null>>('SELECT * FROM stack_events ORDER BY at, id');
        const products = await db.all<Record<string, string | number | null>>('SELECT * FROM products');
        const seen = await db.all<{ version: string; first_seen_at: number }>('SELECT version, first_seen_at FROM rules_seen ORDER BY first_seen_at');
        return {
          scans: scans.map((r) => ({ ...scanEntry(r), id: Number(r.id), at: Number(r.scanned_at), offset: offsetFor(r.utc_offset, Number(r.scanned_at)) })),
          swaps: swaps.map((r) => ({
            from: r.from_code === null ? null : String(r.from_code),
            to: String(r.to_code),
            at: Number(r.at),
            offset: offsetFor(r.utc_offset, Number(r.at)),
          })),
          stackEvents: stack.map((r) => ({
            id: Number(r.id),
            code: String(r.code),
            mode: r.mode as Mode,
            action: r.action as StackAction,
            at: Number(r.at),
            offset: Number(r.utc_offset),
          })),
          products: products.flatMap((r) => {
            try {
              return [
                {
                  code: String(r.code),
                  mode: r.mode as Mode,
                  name: r.name === null ? null : String(r.name),
                  brand: r.brand === null ? null : String(r.brand),
                  source: String(r.source),
                  data: JSON.parse(String(r.data_json)) as unknown,
                  sourceInfo: r.source_json === null || r.source_json === undefined ? null : (JSON.parse(String(r.source_json)) as unknown),
                  savedAt: Number(r.saved_at),
                },
              ];
            } catch {
              return [];
            }
          }),
          rulesSeen: seen.map((r) => ({ version: String(r.version), at: Number(r.first_seen_at) })),
        };
      }),

    count: (): Promise<Record<(typeof TABLES)[number], number>> =>
      inTurn(async () => {
        const out = {} as Record<(typeof TABLES)[number], number>;
        for (const t of TABLES) out[t] = (await db.all<{ n: number }>(`SELECT COUNT(*) AS n FROM ${t}`))[0].n;
        return out;
      }),

    recentScans: (limit = 50): Promise<(ScanEntry & { at: number })[]> =>
      inTurn(async () => {
        const rows = await db.all<Record<string, string | number | null>>('SELECT * FROM scans ORDER BY scanned_at DESC, id DESC LIMIT ?', limit);
        return rows.map((r) => ({ ...scanEntry(r), at: Number(r.scanned_at) }));
      }),

    /** "Delete my data": every table emptied; meta keeps only the format version of the tables. */
    deleteAll: (): Promise<void> => writing(() => inTransaction(emptyTables)),

    /** Every row a backup keeps (core/backup.ts), read in one turn. */
    exportLog: (): Promise<BackupLog> => inTurn(readLog),

    /** Replaces every row with a backup's, in one transaction: nothing changes if any row fails to write. */
    replaceLog: (log: BackupLog): Promise<void> => writing(() => inTransaction(() => writeLog(log))),

    /**
     * Reads every row, lets `merge` say what the log should hold instead, and writes that, all in
     * one turn, so no scan or stack change made meanwhile can be lost: taking in a backup.
     */
    mergeLog: (merge: (mine: BackupLog) => BackupLog): Promise<BackupLog> =>
      writing(async () => {
        const next = merge(await readLog());
        await inTransaction(() => writeLog(next));
        return next;
      }),
  };

  async function emptyTables(): Promise<void> {
    for (const t of TABLES) await db.exec(t === 'meta' ? "DELETE FROM meta WHERE key <> 'format'" : `DELETE FROM ${t}`);
    await db.exec("DELETE FROM sqlite_sequence WHERE name IN ('scans', 'events', 'swaps', 'stack_events')");
  }

  async function readLog(): Promise<BackupLog> {
    type Row = Record<string, string | number | null>;
    const json = (v: string | number | null | undefined): unknown => {
      if (v === null || v === undefined) return null;
      try {
        return JSON.parse(String(v)) as unknown;
      } catch {
        return null;
      }
    };
    const scans = await db.all<Row>('SELECT * FROM scans ORDER BY scanned_at, id');
    const products = await db.all<Row>('SELECT * FROM products');
    const seen = await db.all<Row>('SELECT version, first_seen_at FROM rules_seen ORDER BY first_seen_at');
    const swaps = await db.all<Row>('SELECT * FROM swaps ORDER BY at, id');
    const stack = await db.all<Row>('SELECT * FROM stack_events ORDER BY at, id');
    const events = await db.all<Row>('SELECT * FROM events ORDER BY at, id');
    return {
      scans: scans.map((r) => {
        const e = scanEntry(r);
        const at = Number(r.scanned_at);
        return {
          code: e.code,
          mode: e.mode,
          at,
          offset: offsetFor(r.utc_offset, at),
          source: e.source,
          clean: e.clean,
          gains: e.gains,
          safetyPassed: e.safety?.passed ?? null,
          safetyTotal: e.safety?.total ?? null,
          rulesVersion: e.rulesVersion,
        };
      }),
      products: products.flatMap((r) => {
        const data = json(r.data_json);
        if (data === null) return [];
        return [
          {
            code: String(r.code),
            mode: r.mode as Mode,
            name: r.name === null ? null : String(r.name),
            brand: r.brand === null ? null : String(r.brand),
            source: String(r.source),
            data,
            sourceInfo: json(r.source_json),
            savedAt: Number(r.saved_at),
          },
        ];
      }),
      rulesSeen: seen.map((r) => ({ version: String(r.version), at: Number(r.first_seen_at) })),
      swaps: swaps.map((r) => ({
        from: r.from_code === null ? null : String(r.from_code),
        to: String(r.to_code),
        at: Number(r.at),
        day: String(r.day),
        offset: offsetFor(r.utc_offset, Number(r.at)),
        confirmed: true as const,
      })),
      stackEvents: stack.map((r) => ({
        code: String(r.code),
        mode: r.mode as Mode,
        action: r.action as StackAction,
        at: Number(r.at),
        offset: Number(r.utc_offset),
      })),
      events: events.map((r) => ({ name: String(r.name), at: Number(r.at), data: json(r.data_json) })),
    };
  }

  /** Empties every table, then writes the backup's rows. Run inside a transaction. */
  async function writeLog(log: BackupLog): Promise<void> {
    await emptyTables();
    for (const s of log.scans) {
      await db.run(
        'INSERT INTO scans (code, mode, scanned_at, source, clean, gains, safety_passed, safety_total, rules_version, utc_offset) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)',
        s.code,
        s.mode,
        s.at,
        s.source,
        s.clean,
        s.gains,
        s.safetyPassed,
        s.safetyTotal,
        s.rulesVersion,
        s.offset,
      );
    }
    for (const p of log.products) {
      await db.run(
        'INSERT INTO products (code, mode, name, brand, source, data_json, saved_at, source_json) VALUES (?, ?, ?, ?, ?, ?, ?, ?) ON CONFLICT (code, mode) DO NOTHING',
        p.code,
        p.mode,
        p.name,
        p.brand,
        p.source,
        JSON.stringify(p.data),
        p.savedAt,
        p.sourceInfo === null || p.sourceInfo === undefined ? null : JSON.stringify(p.sourceInfo),
      );
    }
    for (const r of log.rulesSeen) {
      await db.run('INSERT INTO rules_seen (version, first_seen_at) VALUES (?, ?) ON CONFLICT (version) DO NOTHING', r.version, r.at);
    }
    for (const w of log.swaps) {
      await db.run('INSERT INTO swaps (from_code, to_code, at, day, utc_offset) VALUES (?, ?, ?, ?, ?)', w.from, w.to, w.at, w.day, w.offset);
    }
    for (const e of log.stackEvents) {
      await db.run('INSERT INTO stack_events (code, mode, action, at, utc_offset) VALUES (?, ?, ?, ?, ?)', e.code, e.mode, e.action, e.at, e.offset);
    }
    for (const e of log.events) {
      await db.run('INSERT INTO events (name, at, data_json) VALUES (?, ?, ?)', e.name, e.at, e.data === null ? null : JSON.stringify(e.data));
    }
  }
}

function scanEntry(r: Record<string, string | number | null>): ScanEntry {
  return {
    code: String(r.code),
    mode: r.mode as Mode,
    source: r.source === null ? null : String(r.source),
    clean: r.clean === null ? null : Number(r.clean),
    gains: r.gains === null ? null : Number(r.gains),
    safety: r.safety_passed === null ? null : { passed: Number(r.safety_passed), total: Number(r.safety_total) },
    rulesVersion: String(r.rules_version),
  };
}

export type ScanLog = ReturnType<typeof makeScanLog>;
