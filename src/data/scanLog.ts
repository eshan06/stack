/**
 * The scan log: what this phone looked up and what it showed, kept on the phone in SQLite and
 * nowhere else. No screen shows it yet; it is the history later milestones read.
 *
 *   scans       one row per result shown: barcode, mode, scores and safety passes, rules version
 *   products    the last label or product seen for each barcode, as shown
 *   rules_seen  each rules version this phone has used, and when it first did
 *   events      app events worth keeping, such as a label photo read or shared
 *   swaps       each swap made: a store button tapped for a pick, from one barcode to another;
 *               one row per pair a day, since we cannot see purchases, only the intent
 *   meta        the format version
 *
 * The format is versioned: MIGRATIONS[n] takes a database from format n to n + 1, and a
 * database from a newer app is left alone rather than damaged. "Delete my data" empties every
 * table, meta included; the next open migrates the empty log again.
 *
 * One connection serves every call, and a transaction is several statements, so the log runs
 * its calls one at a time: no call can land inside another's transaction.
 */

/** The slice of a SQLite connection the log needs; expo-sqlite in the app, node:sqlite in tests. */
export interface LogDb {
  exec(sql: string): Promise<void>;
  run(sql: string, ...params: (string | number | null)[]): Promise<void>;
  all<T>(sql: string, ...params: (string | number | null)[]): Promise<T[]>;
}

export const TABLES = ['scans', 'products', 'rules_seen', 'events', 'swaps', 'meta'] as const;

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
  mode: 'food' | 'supplement';
  source: string | null;
  clean: number | null;
  gains: number | null;
  safety: { passed: number; total: number } | null;
  rulesVersion: string;
};

export type ProductEntry = {
  code: string;
  mode: 'food' | 'supplement';
  name: string | null;
  brand: string | null;
  source: string;
  /** The product or label as the result screen showed it. */
  data: unknown;
};

export type SwapMade = { from: string | null; to: string; at: number };

/** The phone's local calendar date, YYYY-MM-DD. */
export function localDay(ms: number): string {
  const d = new Date(ms);
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

export function makeScanLog(db: LogDb, now: () => number = Date.now) {
  let tail: Promise<unknown> = Promise.resolve();
  const inTurn = <T,>(work: () => Promise<T>): Promise<T> => {
    const result = tail.then(work);
    tail = result.catch(() => {});
    return result;
  };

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

  return {
    logScan: (scan: ScanEntry, product: ProductEntry): Promise<void> =>
      inTurn(async () => {
        const at = now();
        await inTransaction(async () => {
          await db.run(
            'INSERT INTO scans (code, mode, scanned_at, source, clean, gains, safety_passed, safety_total, rules_version) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)',
            scan.code,
            scan.mode,
            at,
            scan.source,
            scan.clean,
            scan.gains,
            scan.safety?.passed ?? null,
            scan.safety?.total ?? null,
            scan.rulesVersion,
          );
          await db.run('INSERT INTO rules_seen (version, first_seen_at) VALUES (?, ?) ON CONFLICT (version) DO NOTHING', scan.rulesVersion, at);
          await db.run(
            `INSERT INTO products (code, mode, name, brand, source, data_json, saved_at) VALUES (?, ?, ?, ?, ?, ?, ?)
             ON CONFLICT (code, mode) DO UPDATE SET name = excluded.name, brand = excluded.brand, source = excluded.source,
               data_json = excluded.data_json, saved_at = excluded.saved_at`,
            product.code,
            product.mode,
            product.name,
            product.brand,
            product.source,
            JSON.stringify(product.data),
            at,
          );
        });
      }),

    rulesSeen: (version: string): Promise<void> =>
      inTurn(() => db.run('INSERT INTO rules_seen (version, first_seen_at) VALUES (?, ?) ON CONFLICT (version) DO NOTHING', version, now())),

    event: (name: string, data: Record<string, string | number | boolean | null> | null = null): Promise<void> =>
      inTurn(() => db.run('INSERT INTO events (name, at, data_json) VALUES (?, ?, ?)', name, now(), data ? JSON.stringify(data) : null)),

    /**
     * A swap made: a store button tapped for a pick. One row per pair a day; `from` is null for
     * a label read from photos without a barcode. Resolves true when a row was written.
     */
    swapMade: (from: string | null, to: string): Promise<boolean> =>
      inTurn(async () => {
        const at = now();
        const day = localDay(at);
        const seen = await db.all<{ n: number }>('SELECT COUNT(*) AS n FROM swaps WHERE from_code IS ? AND to_code = ? AND day = ?', from, to, day);
        if (seen[0].n > 0) return false;
        await db.run('INSERT INTO swaps (from_code, to_code, at, day) VALUES (?, ?, ?, ?)', from, to, at, day);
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

    count: (): Promise<Record<(typeof TABLES)[number], number>> =>
      inTurn(async () => {
        const out = {} as Record<(typeof TABLES)[number], number>;
        for (const t of TABLES) out[t] = (await db.all<{ n: number }>(`SELECT COUNT(*) AS n FROM ${t}`))[0].n;
        return out;
      }),

    recentScans: (limit = 50): Promise<(ScanEntry & { at: number })[]> =>
      inTurn(async () => {
        const rows = await db.all<Record<string, string | number | null>>('SELECT * FROM scans ORDER BY scanned_at DESC, id DESC LIMIT ?', limit);
        return rows.map((r) => ({
          code: String(r.code),
          mode: r.mode as 'food' | 'supplement',
          source: r.source === null ? null : String(r.source),
          clean: r.clean === null ? null : Number(r.clean),
          gains: r.gains === null ? null : Number(r.gains),
          safety: r.safety_passed === null ? null : { passed: Number(r.safety_passed), total: Number(r.safety_total) },
          rulesVersion: String(r.rules_version),
          at: Number(r.scanned_at),
        }));
      }),

    /** "Delete my data": every table emptied, meta too; the next open migrates the empty log again. */
    deleteAll: (): Promise<void> =>
      inTurn(() =>
        inTransaction(async () => {
          for (const t of TABLES) await db.exec(`DELETE FROM ${t}`);
          await db.exec("DELETE FROM sqlite_sequence WHERE name IN ('scans', 'events', 'swaps')");
        }),
      ),
  };
}

export type ScanLog = ReturnType<typeof makeScanLog>;
