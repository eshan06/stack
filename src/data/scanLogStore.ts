/** The scan log's SQLite file on this phone, opened once. */
import * as SQLite from 'expo-sqlite';

import { makeScanLog, migrate, type LogDb, type ScanLog } from './scanLog';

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

/** The log, or null if this phone cannot open it: the app works without it. */
export function scanLog(): Promise<ScanLog | null> {
  opening ??= (async () => {
    try {
      const db = adapter(await SQLite.openDatabaseAsync(FILE));
      await migrate(db);
      return makeScanLog(db);
    } catch (e) {
      console.warn('scan log unavailable', e);
      return null;
    }
  })();
  return opening;
}
