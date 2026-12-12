/**
 * Public behavior: an account's backup brings back the stack, scan history, swaps, avoid list and
 * answers, and two copies merge without losing a row. Oracle: core/backup.ts's contract, each row
 * kept once by its natural key (a scan by barcode and time, a product by barcode, a swap by pair
 * and day). Rejects: a merge that drops or doubles a row, a backup from a newer app read as this
 * one's, and settings from an empty phone overwriting the account's.
 */
import {
  BACKUP_FORMAT,
  canonicalJson,
  EMPTY_LOG,
  isEmptyBackup,
  mergeBackups,
  NO_ANSWERS,
  normalize,
  parseBackup,
  type Backup,
  type BackupProduct,
  type BackupScan,
} from '../backup';

const scan = (code: string, at: number, extra: Partial<BackupScan> = {}): BackupScan => ({
  code,
  mode: 'food',
  at,
  offset: -300,
  source: 'usda',
  clean: 80,
  gains: 60,
  safetyPassed: null,
  safetyTotal: null,
  rulesVersion: '1.2.0',
  ...extra,
});

const product = (code: string, savedAt: number, name = 'Bar'): BackupProduct => ({
  code,
  mode: 'food',
  name,
  brand: 'Brand',
  source: 'usda',
  data: { rows: [] },
  sourceInfo: null,
  savedAt,
});

const backup = (log: Partial<Backup['log']> = {}, settings: Partial<Backup['settings']> = {}): Backup => ({
  format: BACKUP_FORMAT,
  log: { ...EMPTY_LOG, ...log },
  settings: { avoid: { picked: [], switchedOff: [] }, answers: NO_ANSWERS, ...settings },
});

describe('reading a backup from the API', () => {
  it('reads one this app wrote, unchanged', () => {
    const b = normalize(
      backup(
        {
          scans: [scan('1', 10)],
          products: [product('1', 10)],
          rulesSeen: [{ version: '1.2.0', at: 5 }],
          swaps: [{ from: '1', to: '2', at: 20, day: '2026-12-09', offset: -300, confirmed: true }],
          stackEvents: [{ code: '1', mode: 'food', action: 'add', at: 15, offset: -300 }],
          events: [{ name: 'label-read', at: 12, data: { code: '1' } }],
        },
        { avoid: { picked: ['seed-oils'], switchedOff: ['added-sugar'] }, answers: { kinds: ['bar'], goals: ['muscle'], workouts: 'mid', weekly: 5, blockers: ['labels'] } },
      ),
    );
    expect(parseBackup(JSON.parse(JSON.stringify(b)))).toEqual(b);
  });

  it('refuses a backup from a newer app, or anything that is not a backup', () => {
    expect(parseBackup({ ...backup(), format: 2 })).toBeNull();
    for (const v of [null, 'backup', 1, [], {}]) expect(parseBackup(v)).toBeNull();
  });

  it('leaves out rows and answers it cannot read, and keeps the rest', () => {
    const parsed = parseBackup({
      format: 1,
      log: {
        scans: [scan('1', 10), { code: 2, mode: 'food', at: 1, offset: 0, rulesVersion: '1' }, { ...scan('3', 11), mode: 'drink' }, 'junk'],
        products: [product('1', 10), { code: '2', mode: 'food', source: 'usda', savedAt: 1 }],
        stackEvents: [{ code: '1', mode: 'food', action: 'toggle', at: 1, offset: 0 }],
      },
      settings: { avoid: { picked: ['a', 'a', 3], switchedOff: 'x' }, answers: { kinds: ['bar', 'nope'], goals: 'muscle', workouts: 'many', weekly: 4, blockers: ['price'] } },
    });
    expect(parsed?.log.scans.map((s) => s.code)).toEqual(['1']);
    expect(parsed?.log.products.map((p) => p.code)).toEqual(['1']);
    expect(parsed?.log.stackEvents).toEqual([]);
    expect(parsed?.settings.avoid).toEqual({ picked: ['a'], switchedOff: [] });
    expect(parsed?.settings.answers).toEqual({ kinds: ['bar'], goals: [], workouts: null, weekly: null, blockers: ['price'] });
  });

  it('leaves out the swaps an app before "Did you buy it?" wrote for every store button tapped', () => {
    const tapped = { from: '1', to: '2', at: 20, day: '2026-12-09', offset: 0 };
    const bought = { from: '1', to: '3', at: 30, day: '2026-12-09', offset: 0, confirmed: true };
    const parsed = parseBackup({ format: 1, log: { swaps: [tapped, { ...tapped, confirmed: 'yes' }, bought] }, settings: {} });
    expect(parsed?.log.swaps).toEqual([bought]);
  });

  it('reads a backup made before labels a week was asked as that one answer unanswered', () => {
    const parsed = parseBackup({ format: 1, log: {}, settings: { answers: { kinds: ['bar'], goals: [], workouts: 'mid', blockers: [] } } });
    expect(parsed?.settings.answers).toEqual({ kinds: ['bar'], goals: [], workouts: 'mid', weekly: null, blockers: [] });
    // Every target the question offers comes back as it went in.
    for (const weekly of [3, 5, 10, 'all']) {
      expect(parseBackup({ format: 1, log: {}, settings: { answers: { weekly } } })?.settings.answers.weekly).toBe(weekly);
    }
  });

  it('never carries the gender or the why, which stay on the phone (onboarding v3)', () => {
    expect(Object.keys(NO_ANSWERS).sort()).toEqual(['blockers', 'goals', 'kinds', 'weekly', 'workouts']);
    const parsed = parseBackup({ format: 1, log: {}, settings: { answers: { ...NO_ANSWERS, gender: 'female', why: 'event' } } });
    expect(parsed?.settings.answers).toEqual(NO_ANSWERS);
  });
});

describe('merging two copies', () => {
  it('keeps every row of both, once', () => {
    const mine = backup({ scans: [scan('1', 10), scan('2', 20)], stackEvents: [{ code: '1', mode: 'food', action: 'add', at: 11, offset: 0 }] });
    const theirs = backup({ scans: [scan('2', 20), scan('3', 30)], stackEvents: [{ code: '3', mode: 'food', action: 'add', at: 31, offset: 0 }] });
    const merged = mergeBackups(mine, theirs);
    expect(merged.log.scans.map((s) => s.code)).toEqual(['1', '2', '3']);
    expect(merged.log.stackEvents.map((e) => e.code)).toEqual(['1', '3']);
  });

  it('counts two scans of one barcode at different times as two, the same scan once', () => {
    const merged = mergeBackups(backup({ scans: [scan('1', 10), scan('1', 20)] }), backup({ scans: [scan('1', 20)] }));
    expect(merged.log.scans.map((s) => s.at)).toEqual([10, 20]);
  });

  it('keeps the product saved last, the first time a rules version was seen, and the first swap of a pair that day', () => {
    const merged = mergeBackups(
      backup({
        products: [product('1', 10, 'Old name')],
        rulesSeen: [{ version: '1.2.0', at: 50 }],
        swaps: [{ from: '1', to: '2', at: 40, day: '2026-12-09', offset: 0, confirmed: true }],
      }),
      backup({
        products: [product('1', 30, 'New name')],
        rulesSeen: [{ version: '1.2.0', at: 20 }],
        swaps: [
          { from: '1', to: '2', at: 30, day: '2026-12-09', offset: 0, confirmed: true },
          { from: '1', to: '2', at: 90, day: '2026-12-10', offset: 0, confirmed: true },
        ],
      }),
    );
    expect(merged.log.products).toEqual([product('1', 30, 'New name')]);
    expect(merged.log.rulesSeen).toEqual([{ version: '1.2.0', at: 20 }]);
    expect(merged.log.swaps.map((s) => s.at)).toEqual([30, 90]);
  });

  it("keeps this phone's settings, and takes the other copy's only where this phone has none", () => {
    const mine = backup({}, { avoid: { picked: ['seed-oils'], switchedOff: [] } });
    const theirs = backup({}, { avoid: { picked: ['caffeine'], switchedOff: [] }, answers: { kinds: ['bar'], goals: [], workouts: null, weekly: 10, blockers: [] } });
    const merged = mergeBackups(mine, theirs);
    expect(merged.settings.avoid.picked).toEqual(['seed-oils']);
    expect(merged.settings.answers.kinds).toEqual(['bar']);
    expect(merged.settings.answers.weekly).toBe(10);
    // A new phone, with nothing yet, takes everything.
    expect(mergeBackups(backup(), theirs).settings).toEqual(theirs.settings);
  });

  it('gives the same backup whichever side each row came from, and merging again changes nothing', () => {
    const a = backup({ scans: [scan('2', 20), scan('1', 10)], events: [{ name: 'x', at: 5, data: null }] });
    const b = backup({ scans: [scan('3', 30)], events: [{ name: 'x', at: 5, data: { n: 1 } }] });
    const ab = mergeBackups(a, b);
    expect(ab.log).toEqual(mergeBackups(b, a).log);
    expect(mergeBackups(ab, b)).toEqual(ab);
    expect(ab.log.events).toHaveLength(2);
  });
});

describe('an empty backup', () => {
  it('is one with nothing a person made', () => {
    expect(isEmptyBackup(backup())).toBe(true);
    // A rules version seen and a product cached are the app's, not the person's.
    expect(isEmptyBackup(backup({ rulesSeen: [{ version: '1', at: 1 }], products: [product('1', 1)] }))).toBe(true);
    expect(isEmptyBackup(backup({ scans: [scan('1', 1)] }))).toBe(false);
    expect(isEmptyBackup(backup({}, { avoid: { picked: ['a'], switchedOff: [] } }))).toBe(false);
    expect(isEmptyBackup(backup({}, { answers: { ...NO_ANSWERS, workouts: 'low' } }))).toBe(false);
    expect(isEmptyBackup(backup({}, { answers: { ...NO_ANSWERS, weekly: 'all' } }))).toBe(false);
  });
});

describe('canonical JSON', () => {
  it('is the same text for the same data, whatever order its keys were built in', () => {
    expect(canonicalJson({ b: 1, a: { d: [{ y: 1, x: 2 }], c: null } })).toBe(canonicalJson({ a: { c: null, d: [{ x: 2, y: 1 }] }, b: 1 }));
    expect(canonicalJson({ a: [2, 1] })).not.toBe(canonicalJson({ a: [1, 2] }));
  });
});
