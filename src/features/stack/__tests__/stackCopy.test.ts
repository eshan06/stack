import { labelSlots, shortVersion } from '../../progress/ProgressChart';
import { cardTiles } from '../../share/ShareCard';
import type { StackEntry } from '../../../data/logView';
import { averageLine, dayHeading, products, ringKind, savedDetail, stackLine, stackScoreAside, weekEmptyLine, whenLine } from '../stackCopy';

const NY = -300;

function entry(name: string, clean: number | null, gain = 0, brand = 'Brand'): StackEntry {
  return {
    code: name,
    mode: 'food',
    key: `food:${name}`,
    title: `Brand ${name}`,
    addedAt: 0,
    row: { code: name, mode: 'food', name, brand, source: 'usda', data: {}, sourceInfo: null, savedAt: 0 },
    scores: { clean, gains: null, safety: null },
    swap: gain > 0 ? ({ gain } as StackEntry['swap']) : null,
  };
}

describe('the stack score aside', () => {
  it('names the score, and says nothing when no product has a Clean score', () => {
    expect(stackScoreAside({ clean: 93 })).toBe('Stack score 93');
    expect(stackScoreAside({ clean: null })).toBeUndefined();
  });
});

describe('stack words', () => {
  it('counts products', () => {
    expect(products(1)).toBe('1 product');
    expect(products(5)).toBe('5 products');
  });

  it('says one swap from great only when one swap gets there', () => {
    expect(stackLine(78, [entry('a', 37, 10)])).toBe('One swap from great.');
    expect(stackLine(60, [entry('a', 37, 5)])).toBe('A few swaps from great.');
    expect(stackLine(88, [entry('a', 90)])).toBe('Clean enough to keep.');
    expect(stackLine(60, [entry('a', 60)])).toBe('Room to get cleaner.');
    expect(stackLine(40, [entry('a', 40)])).toBe('Not your daily stack.');
  });

  it('dates a scan as a row says it', () => {
    const today = '2026-12-12';
    expect(whenLine(Date.UTC(2026, 11, 12, 13, 15), NY, today)).toBe('8:15 AM');
    expect(whenLine(Date.UTC(2026, 11, 11, 23, 14), NY, today)).toBe('Yesterday');
    expect(whenLine(Date.UTC(2026, 11, 9, 18, 0), NY, today)).toBe('Dec 9');
  });

  it('heads each day of Scan history', () => {
    expect(dayHeading('2026-12-12', '2026-12-12')).toBe('TODAY');
    expect(dayHeading('2026-12-11', '2026-12-12')).toBe('YESTERDAY');
    expect(dayHeading('2026-12-09', '2026-12-12')).toBe('WEDNESDAY, DEC 9');
  });
});

describe('Progress chart labels', () => {
  it('dates every slot of a short chart', () => {
    expect(labelSlots(4)).toEqual([0, 1, 2, 3]);
    expect(labelSlots(5)).toEqual([0, 1, 2, 3, 4]);
  });

  it('dates four slots of a long one, as the boards do', () => {
    expect(labelSlots(12)).toEqual([0, 4, 8, 11]);
    expect(labelSlots(20)).toEqual([0, 7, 14, 19]);
    expect(labelSlots(7)).toEqual([0, 2, 4, 6]);
  });

  it('shows a rules version as major.minor', () => {
    expect(shortVersion('1.2.0')).toBe('1.2');
  });
});

describe('share card tiles', () => {
  it('shows up to four products by brand, highest Clean first', () => {
    const tiles = cardTiles([entry('Low', 37, 0, 'Quest'), entry('High', 95, 0, 'Ghost'), entry('Mid', 77, 0, 'ON')]);
    expect(tiles).toEqual([
      { label: 'Ghost', score: 95 },
      { label: 'ON', score: 77 },
      { label: 'Quest', score: 37 },
    ]);
  });

  it('adds the flavor when two products share a brand', () => {
    const tiles = cardTiles([entry('High Protein Bar, Lemon Delight', 92, 0, 'think!'), entry('High Protein Bar, White Chocolate', 91, 0, 'think!'), entry('Whey', 95, 0, 'Ghost')]);
    expect(tiles.map((t) => t.label)).toEqual(['Ghost', 'think! Lemon Delight', 'think! White Chocolate']);
  });

  it('names a product with no brand by its name', () => {
    expect(cardTiles([entry('Creatine HMB', 95, 0, '')])).toEqual([{ label: 'Creatine HMB', score: 95 }]);
  });

  it('counts the rest on the fourth tile past four', () => {
    const tiles = cardTiles(['a', 'b', 'c', 'd', 'e'].map((n, i) => entry(n, 90 - i)));
    expect(tiles).toHaveLength(4);
    expect(tiles[3]).toEqual({ label: '2 more', score: null });
  });
});

describe('saving a product to the stack', () => {
  it('names the score and how many products it averages, as the Stack tab does', () => {
    expect(savedDetail({ n: 4, clean: 88, nGains: 4, gains: 70 }, true)).toBe('Stack score 88 · Average of 4 products');
    expect(savedDetail({ n: 1, clean: 70, nGains: 0, gains: null }, true)).toBe('Stack score 70 · Average of 1 product');
  });

  it('says so when the product just saved has no Clean score and so is not in the average', () => {
    expect(savedDetail({ n: 3, clean: 88, nGains: 3, gains: 90 }, false)).toBe('No Clean score · Average of 3 products');
    expect(savedDetail({ n: 0, clean: null, nGains: 1, gains: 70 }, false)).toBe('No Clean score yet');
  });

  it('uses the same words as the Stack tab for the count', () => {
    expect(averageLine({ n: 3 })).toBe('Average of 3 products');
  });
});

describe('Home with products that have no Clean score', () => {
  it('only says "No scans yet" when nothing was scanned', () => {
    expect(weekEmptyLine(false)).toBe('No scans yet');
    expect(weekEmptyLine(true)).toBe('No Clean score yet');
  });

  it('draws a day with scans but no Clean score unlike a day with no scans', () => {
    expect(ringKind(null, false)).toBe('empty');
    expect(ringKind(null, true)).toBe('unscored');
    expect(ringKind({ clean: null }, true)).toBe('unscored');
    expect(ringKind({ clean: 80 }, true)).toBe('scored');
  });
});
