import catalogJson from '../../../catalog/catalog.json';
import { RULES } from '../__fixtures__/rules';
import { catalogProduct, parseCatalog, type FoodEntry } from '../catalog';
import { EMPTY_AVOID_LIST, type AvoidList } from '../clean';
import { scoreLogged } from '../logged';
import {
  buildProgress,
  chartWeeks,
  countWeek,
  countWeekByDay,
  isFull,
  methodChanges,
  ticksFor,
  weekChange,
  type LoggedScan,
  type LoggedSwap,
  type MethodChange,
  type ScoreOf,
} from '../progress';
import type { Rules } from '../rules';
import { productKey, type ProductRef, type Scores, type StackEvent } from '../stack';

const NY = -300;
/** Saturday Dec 12, 2026, 6 PM in New York. */
const NOW = Date.UTC(2026, 11, 12, 23, 0);

/** Noon in New York on a day, for a scan made that day. */
function noon(day: string, minute = 0): number {
  const [y, m, d] = day.split('-').map(Number);
  return Date.UTC(y, m - 1, d, 17, minute);
}

let nextId = 1;
function scan(code: string, day: string, mode: 'food' | 'supplement' = 'food', minute = 0): LoggedScan {
  return { id: nextId++, code, mode, at: noon(day, minute), offset: NY };
}
function stackEvent(code: string, day: string, action: 'add' | 'remove' = 'add'): StackEvent {
  return { id: nextId++, code, mode: 'food', action, at: noon(day), offset: NY };
}
function swap(from: string, to: string, day: string): LoggedSwap {
  return { from, to: { code: to, mode: 'food' }, at: noon(day, 30), offset: NY };
}

/** Fixed scores by barcode, for the counting rules. */
function fixed(table: Record<string, Partial<Scores>>): ScoreOf {
  return (ref) => {
    const s = table[ref.code];
    return s ? { clean: s.clean ?? null, gains: s.gains ?? null } : null;
  };
}

const SCORES = fixed({
  a: { clean: 90, gains: 80 },
  b: { clean: 70, gains: 60 },
  c: { clean: 47, gains: 83 },
  d: { clean: 85 }, // a supplement: no Gains
  e: { clean: 60, gains: 100 },
  swapTo: { clean: 90, gains: 98 },
});

function progress(scans: LoggedScan[], extra: { swaps?: LoggedSwap[]; stack?: StackEvent[]; changes?: MethodChange[]; scoreOf?: ScoreOf } = {}) {
  return buildProgress({
    scans,
    swaps: extra.swaps ?? [],
    stackEvents: extra.stack ?? [],
    scoreOf: extra.scoreOf ?? SCORES,
    changes: extra.changes,
    now: NOW,
    nowOffset: NY,
  });
}

describe('the weekly score', () => {
  it('is the average Clean of the week, each product once, rounded half up', () => {
    const p = progress([scan('a', '2026-12-07'), scan('b', '2026-12-08'), scan('a', '2026-12-09'), scan('c', '2026-12-10')]);
    const week = p.weeks[p.weeks.length - 1];
    expect(week.start).toBe('2026-12-06');
    expect(week.current).toBe(true);
    expect(week.products.map((x) => x.code)).toEqual(['a', 'b', 'c']);
    // (90 + 70 + 47) / 3 = 69.0
    expect(week.average).toEqual({ n: 3, clean: 69, nGains: 3, gains: 74 });
  });

  it('rounds .5 up', () => {
    // (90 + 85) / 2 = 87.5
    const p = progress([scan('a', '2026-12-07'), scan('d', '2026-12-08', 'supplement')]);
    expect(p.weeks[0].average.clean).toBe(88);
  });

  it('averages Gains over the products that have one, and says how many', () => {
    const p = progress([scan('a', '2026-12-07'), scan('d', '2026-12-08', 'supplement'), scan('e', '2026-12-09')]);
    expect(p.weeks[0].average).toEqual({ n: 3, clean: 78, nGains: 2, gains: 90 });
  });

  it('counts the same barcode as a food and as a supplement as two products', () => {
    const p = progress([scan('a', '2026-12-07'), scan('a', '2026-12-08', 'supplement')]);
    expect(p.weeks[0].products).toHaveLength(2);
  });

  it('leaves out a product the phone has no label for, rather than counting it as zero', () => {
    const p = progress([scan('a', '2026-12-07'), scan('unknown', '2026-12-08')]);
    expect(p.weeks[0].average).toMatchObject({ n: 1, clean: 90 });
  });
});

describe('a swapped-away product counts as its swap', () => {
  it('replaces the product with the one it was swapped for, that week', () => {
    const p = progress([scan('a', '2026-12-07'), scan('b', '2026-12-08'), scan('c', '2026-12-08')], {
      swaps: [swap('c', 'swapTo', '2026-12-08')],
    });
    const week = p.weeks[0];
    expect(week.products.map((x) => x.code)).toEqual(['a', 'b', 'swapTo']);
    expect(week.products[2].swappedFrom).toEqual({ code: 'c', mode: 'food' });
    // (90 + 70 + 90) / 3 = 83.3
    expect(week.average.clean).toBe(83);
  });

  it('does not reach back: a swap made the next week leaves the earlier week as it was', () => {
    const p = progress([scan('c', '2026-12-03'), scan('a', '2026-12-07')], { swaps: [swap('c', 'swapTo', '2026-12-07')] });
    expect(p.weeks[0].products.map((x) => x.code)).toEqual(['c']);
    expect(p.weeks[1].products.map((x) => x.code)).toEqual(['a']);
  });

  it('counts a product once when it was swapped to and also scanned', () => {
    const products = countWeek([scan('c', '2026-12-07'), scan('swapTo', '2026-12-08')], [swap('c', 'swapTo', '2026-12-08')], SCORES);
    expect(products.map((x) => x.code)).toEqual(['swapTo']);
  });

  it('ignores a swap from a label without a barcode, and a swap to a product it cannot score', () => {
    const products = countWeek(
      [scan('c', '2026-12-07')],
      [{ from: null, to: { code: 'swapTo', mode: 'food' }, at: noon('2026-12-07', 30), offset: NY }, swap('c', 'nowhere', '2026-12-07')],
      SCORES,
    );
    expect(products.map((x) => x.code)).toEqual(['c']);
  });
});

describe('thin and empty weeks', () => {
  it('draws a week under 3 products hollow and never compares it', () => {
    const p = progress([
      scan('a', '2026-11-30'),
      scan('b', '2026-12-01'),
      scan('c', '2026-12-02'),
      scan('a', '2026-12-07'),
      scan('c', '2026-12-08'),
    ]);
    const [last, now] = p.weeks;
    expect(isFull(last.average, 'clean')).toBe(true);
    expect(isFull(now.average, 'clean')).toBe(false);
    expect(weekChange(p, 'clean')).toBeNull();
  });

  it('says how much this week moved when both weeks are full', () => {
    const p = progress([
      scan('a', '2026-11-30'),
      scan('b', '2026-12-01'),
      scan('c', '2026-12-02'), // 69
      scan('a', '2026-12-07'),
      scan('b', '2026-12-08'),
      scan('e', '2026-12-09'), // 73
    ]);
    expect(weekChange(p, 'clean')).toBe(4);
  });

  it('judges a Gains week by the products with Gains', () => {
    const p = progress([scan('a', '2026-12-07'), scan('d', '2026-12-08', 'supplement'), scan('e', '2026-12-09')]);
    expect(isFull(p.weeks[0].average, 'clean')).toBe(true);
    expect(isFull(p.weeks[0].average, 'gains')).toBe(false);
  });

  it('leaves a week with no scans as a gap, never a zero', () => {
    const p = progress([scan('a', '2026-11-16'), scan('b', '2026-12-07')]);
    expect(p.weeks.map((w) => w.start)).toEqual(['2026-11-15', '2026-11-22', '2026-11-29', '2026-12-06']);
    expect(p.weeks[1].average).toEqual({ n: 0, clean: null, nGains: 0, gains: null });
    expect(p.weeks[2].products).toEqual([]);
  });

  it('has just this week, empty, before anything is scanned', () => {
    const p = progress([]);
    expect(p.weeks).toHaveLength(1);
    expect(p.weeks[0]).toMatchObject({ start: '2026-12-06', current: true, products: [] });
  });

  it('starts at the install week when the app was opened before the first scan', () => {
    const p = buildProgress({
      scans: [scan('a', '2026-12-07')],
      swaps: [],
      stackEvents: [],
      scoreOf: SCORES,
      installed: { at: noon('2026-11-24'), offset: NY },
      now: NOW,
      nowOffset: NY,
    });
    expect(p.weeks.map((w) => w.start)).toEqual(['2026-11-22', '2026-11-29', '2026-12-06']);
  });
});

describe('the stack score over time', () => {
  it('is the stack as it stood at the end of each week, rebuilt from add and remove events', () => {
    const p = progress([scan('a', '2026-11-23')], {
      stack: [
        stackEvent('a', '2026-11-23'),
        stackEvent('c', '2026-11-24'),
        stackEvent('b', '2026-12-01'),
        stackEvent('c', '2026-12-08', 'remove'),
      ],
    });
    expect(p.weeks.map((w) => [w.start, w.stack.n, w.stack.clean])).toEqual([
      ['2026-11-22', 2, 69], // a 90, c 47 -> 68.5
      ['2026-11-29', 3, 69], // a, c, b -> 69
      ['2026-12-06', 2, 80], // a, b -> 80
    ]);
  });

  it('counts an event made late on Saturday in the week it was made', () => {
    // Saturday Nov 28, 11:30 PM in New York is Sunday in UTC.
    const late: StackEvent = { id: nextId++, code: 'a', mode: 'food', action: 'add', at: Date.UTC(2026, 10, 29, 4, 30), offset: NY };
    const p = progress([scan('b', '2026-11-23')], { stack: [late] });
    expect(p.weeks[0]).toMatchObject({ start: '2026-11-22', stack: { n: 1, clean: 90 } });
  });
});

describe('method ticks', () => {
  const v12: MethodChange = { version: '1.2.0', at: noon('2026-12-07'), offset: NY, scores: ['gains'] };
  const v11: MethodChange = { version: '1.1.0', at: noon('2026-11-25'), offset: NY, scores: [] };

  it('marks a rules change that moved a score, on that score only, at the day this phone took it', () => {
    const p = progress([scan('a', '2026-11-23'), scan('b', '2026-12-08')], { changes: [v11, v12] });
    expect(p.ticks).toEqual([{ version: '1.2.0', day: '2026-12-07', week: '2026-12-06', scores: ['gains'] }]);
    const { weeks } = chartWeeks(p, 'recent');
    expect(ticksFor(p, weeks, 'gains')).toHaveLength(1);
    expect(ticksFor(p, weeks, 'clean')).toHaveLength(0);
  });

  it('marks nothing when the version was already in use at the first scan: nothing was redone', () => {
    const p = progress([scan('a', '2026-12-08')], { changes: [v12] });
    expect(p.ticks).toEqual([]);
  });
});

describe('the rules versions this phone went through', () => {
  const at = (day: string) => ({ at: noon(day), offset: NY });
  const changes = RULES.changes;

  it('names each newer version with the scores it moved, the first version none', () => {
    const seen = [
      { version: '1.0.0', ...at('2026-12-01') },
      { version: '1.1.0', ...at('2026-12-02') },
      { version: '1.2.0', ...at('2026-12-07') },
    ];
    expect(methodChanges(seen, changes)).toEqual([
      { version: '1.1.0', at: noon('2026-12-02'), offset: NY, scores: [] },
      { version: '1.2.0', at: noon('2026-12-07'), offset: NY, scores: ['gains'] },
    ]);
  });

  it('carries the changes of a version the phone skipped', () => {
    const seen = [
      { version: '1.0.0', ...at('2026-12-01') },
      { version: '1.2.0', ...at('2026-12-07') },
    ];
    expect(methodChanges(seen, [...changes, { version: '1.1.5', date: '2026-12-06', summary: 'x', scores: ['clean'] }])).toEqual([
      { version: '1.2.0', at: noon('2026-12-07'), offset: NY, scores: ['clean', 'gains'] },
    ]);
  });

  it('ignores going back to an older version', () => {
    const seen = [
      { version: '1.2.0', ...at('2026-12-01') },
      { version: '1.1.0', ...at('2026-12-02') },
    ];
    expect(methodChanges(seen, changes)).toEqual([]);
  });
});

describe('the chart', () => {
  it('is at least 4 weeks wide and shows the last 12 weeks or all of them', () => {
    const one = progress([scan('a', '2026-12-07')]);
    expect(chartWeeks(one, 'recent')).toMatchObject({ slots: 4 });
    const twenty = progress([scan('a', '2026-07-27'), scan('b', '2026-12-07')]);
    expect(twenty.weeks).toHaveLength(20);
    expect(chartWeeks(twenty, 'recent').weeks).toHaveLength(12);
    expect(chartWeeks(twenty, 'recent').weeks[0].start).toBe('2026-09-20');
    expect(chartWeeks(twenty, 'all')).toMatchObject({ slots: 20 });
  });
});

describe('recalculated under the rules and avoid list in use now', () => {
  const catalog = parseCatalog(catalogJson);
  if (!catalog.ok) throw new Error('catalog/catalog.json is invalid');
  const bars = catalog.catalog.products.filter((e): e is FoodEntry => e.category === 'bar').slice(0, 4);
  const labels = new Map(bars.map((e) => [productKey({ code: e.code, mode: 'food' }), catalogProduct(e)]));
  const scoreUnder =
    (rules: Rules, avoid: AvoidList): ScoreOf =>
    (ref: ProductRef) => {
      const label = labels.get(productKey(ref));
      return label ? scoreLogged(ref.mode, label, rules, avoid) : null;
    };
  const scans = bars.map((e, i) => scan(e.code, `2026-12-0${7 + i}`));
  const weekly = (rules: Rules, avoid: AvoidList) => progress(scans, { scoreOf: scoreUnder(rules, avoid) }).weeks[0].average;

  it('scores the stored labels with the shared engine', () => {
    const avg = weekly(RULES, EMPTY_AVOID_LIST);
    expect(avg.n).toBe(4);
    const expected = Math.round(
      bars.map((e) => scoreLogged('food', catalogProduct(e), RULES, EMPTY_AVOID_LIST)!.clean!).reduce((a, b) => a + b, 0) / 4,
    );
    expect(avg.clean).toBe(expected);
  });

  it('redraws past weeks after a rules change', () => {
    // A stricter added-sugar rule: every point it takes off is taken off again.
    const strict: Rules = {
      ...RULES,
      clean: { ...RULES.clean, floor: 0, start: RULES.clean.start - 20 },
    };
    const before = weekly(RULES, EMPTY_AVOID_LIST).clean!;
    const after = weekly(strict, EMPTY_AVOID_LIST).clean!;
    expect(after).toBeLessThan(before);
  });

  it('redraws past weeks after an avoid-list change', () => {
    const before = weekly(RULES, EMPTY_AVOID_LIST);
    const avoidAll: AvoidList = {
      picked: RULES.clean.rules.filter((r) => r.applies === 'opt-in').map((r) => r.id),
      switchedOff: [],
    };
    const after = weekly(RULES, avoidAll);
    expect(after.clean!).toBeLessThan(before.clean!);
    // Gains does not read the avoid list.
    expect(after.gains).toBe(before.gains);
  });
});

describe('labels read from photos without a barcode', () => {
  const table = fixed({ 'photo-x1': { clean: 40 }, 'photo-x2': { clean: 80 } });
  it('each counts once under its own id, and a swap away from one replaces only it', () => {
    const scans = [scan('photo-x1', '2026-12-07', 'supplement'), scan('photo-x2', '2026-12-08', 'supplement')];
    expect(countWeek(scans, [], table).map((x) => x.code)).toEqual(['photo-x1', 'photo-x2']);
    const swapped = countWeek(scans, [swap('photo-x1', 'swapTo', '2026-12-09')], SCORES2(table));
    expect(swapped.map((x) => x.code)).toEqual(['photo-x2', 'swapTo']);
  });
});

function SCORES2(table: ScoreOf): ScoreOf {
  return (ref) => table(ref) ?? SCORES(ref);
}

describe('the week by day', () => {
  it('puts a swap on the day of the product it replaced, so the days agree with the week', () => {
    const scans = [scan('c', '2026-12-07'), scan('a', '2026-12-09')];
    const swaps = [swap('c', 'swapTo', '2026-12-08')];
    const byDay = countWeekByDay(scans, swaps, SCORES);
    expect([...byDay.entries()].sort(([x], [y]) => (x < y ? -1 : 1)).map(([day, ps]) => [day, ps.map((x) => x.code)])).toEqual([
      ['2026-12-07', ['swapTo']],
      ['2026-12-09', ['a']],
    ]);
    const week = progress(scans, { swaps }).weeks[0];
    expect([...byDay.values()].flat().map((x) => x.code).sort()).toEqual(week.products.map((x) => x.code).sort());
  });
});
