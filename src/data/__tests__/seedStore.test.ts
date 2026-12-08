/**
 * Cold start with a stack://seed link, through the real store (scanLogStore) on a SQLite
 * connection that, like SQLite itself, refuses a BEGIN inside a transaction. Only expo-sqlite is
 * faked, on node:sqlite.
 */
import catalogJson from '../../../catalog/catalog.json';
import { RULES } from '../../core/__fixtures__/rules';
import { parseCatalog } from '../../core/catalog';
import { EMPTY_AVOID_LIST } from '../../core/clean';
import { seedPlan } from '../seed';

jest.unmock('../scanLogStore');
jest.mock('expo-sqlite', () => {
  // eslint-disable-next-line @typescript-eslint/no-require-imports -- jest.mock factories cannot use imports
  const { DatabaseSync: Sync } = require('node:sqlite');
  const raw = new Sync(':memory:');
  let inTransaction = false;
  const tick = () => new Promise((r) => setTimeout(r, 0));
  return {
    openDatabaseAsync: async () => {
      await tick();
      return {
        execAsync: async (sql: string) => {
          await tick();
          if (sql === 'BEGIN') {
            if (inTransaction) throw new Error('cannot start a transaction within a transaction');
            inTransaction = true;
          }
          if (sql === 'COMMIT' || sql === 'ROLLBACK') inTransaction = false;
          raw.exec(sql);
        },
        runAsync: async (sql: string, params: unknown[]) => {
          await tick();
          raw.prepare(sql).run(...params);
        },
        getAllAsync: async (sql: string, params: unknown[]) => {
          await tick();
          return raw.prepare(sql).all(...params);
        },
      };
    },
    deleteDatabaseAsync: async () => {},
  };
});

// eslint-disable-next-line import/first
import { scanLog, writeSeed } from '../scanLogStore';

const parsed = parseCatalog(catalogJson);
if (!parsed.ok) throw new Error('catalog/catalog.json is invalid');
const NOW = Date.UTC(2026, 11, 12, 23, 0);
const plan = seedPlan('3-weeks', { catalog: parsed.catalog, rules: RULES, avoid: EMPTY_AVOID_LIST, now: NOW, offset: -300 });

describe('a seed link on a cold start', () => {
  it('never nests a transaction: the link delivered twice while the log opens and the app records rules', async () => {
    // Nothing has opened the log yet: the seed link, its twin and App's rules tick all race to open it.
    const results = await Promise.allSettled([
      writeSeed(plan),
      writeSeed(plan),
      scanLog().then((log) => log?.rulesSeen('1')),
      writeSeed(plan),
    ]);
    expect(results.map((r) => r.status)).toEqual(['fulfilled', 'fulfilled', 'fulfilled', 'fulfilled']);
    const log = await scanLog();
    expect((await log!.history()).scans.length).toBeGreaterThan(0);
  });
});
