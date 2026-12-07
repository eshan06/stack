/** The scan log's SQLite file on this phone, opened once. */
import * as SQLite from 'expo-sqlite';

import { makeScanLog, migrate, type LogDb, type ScanLog } from './scanLog';
import { replaySeed, type SeedEvent } from './seed';

const FILE = 'stack.db';

function adapter(db: SQLite.SQLiteDatabase): LogDb {
  return {
    exec: (sql) => db.execAsync(sql),
    run: async (sql, ...params) => {
      await db.runAsync(sql, params);
    },
    all: (sql, ...params) => db.getAllAsync(sql, params),
  };
}

/** Removes the log's file, for when it cannot be opened and so cannot be emptied. */
export async function deleteScanLogFile(): Promise<void> {
  try {
    await SQLite.deleteDatabaseAsync(FILE);
  } catch (e) {
    // No file means nothing to delete.
    console.warn('scan log file not deleted', e);
  }
}

let opening: Promise<ScanLog | null> | null = null;
let openDb: LogDb | null = null;

const listeners = new Set<() => void>();

/** Calls `listener` after every write to the log; returns the call that stops it. */
export function onLogChange(listener: () => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

/** The log, or null if this phone cannot open it: the app works without it. */
export function scanLog(): Promise<ScanLog | null> {
  opening ??= (async () => {
    try {
      const db = adapter(await SQLite.openDatabaseAsync(FILE));
      await migrate(db);
      openDb = db;
      return makeScanLog(db, { onChange: () => listeners.forEach((listener) => listener()) });
    } catch (e) {
      console.warn('scan log unavailable', e);
      return null;
    }
  })();
  return opening;
}

/**
 * Development builds only: empties the log, then writes a seed plan (seed.ts) with each event at
 * its own time and UTC offset. Resolves false when the log cannot be opened.
 */
export async function writeSeed(events: readonly SeedEvent[]): Promise<boolean> {
  const live = await scanLog();
  if (!live || !openDb) return false;
  await live.deleteAll();
  await replaySeed(openDb, events);
  listeners.forEach((listener) => listener());
  return true;
}
