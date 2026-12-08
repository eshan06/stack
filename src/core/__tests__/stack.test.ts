import { averageOf, inStack, mean, stackAt, swapGain, type StackEvent } from '../stack';

let id = 1;
const at = (minute: number) => Date.UTC(2026, 11, 7, 12, minute);
const ev = (code: string, minute: number, action: 'add' | 'remove' = 'add', mode: 'food' | 'supplement' = 'food'): StackEvent => ({
  id: id++,
  code,
  mode,
  action,
  at: at(minute),
  offset: -300,
});

describe('the saved stack', () => {
  it('is rebuilt from add and remove events, in the order products were added', () => {
    const events = [ev('a', 1), ev('b', 2), ev('c', 3), ev('b', 4, 'remove'), ev('b', 5)];
    expect(stackAt(events).map((i) => i.code)).toEqual(['a', 'c', 'b']);
  });

  it('ignores adding a product already in it and removing one that is not', () => {
    const events = [ev('a', 1), ev('a', 2), ev('z', 3, 'remove')];
    expect(stackAt(events).map((i) => i.code)).toEqual(['a']);
    expect(stackAt(events)[0].addedAt).toBe(at(1));
  });

  it('can be read as it stood at any moment', () => {
    const events = [ev('a', 1), ev('b', 2), ev('a', 3, 'remove')];
    expect(stackAt(events, at(2)).map((i) => i.code)).toEqual(['a', 'b']);
    expect(stackAt(events).map((i) => i.code)).toEqual(['b']);
  });

  it('keeps a food and a supplement with the same barcode apart', () => {
    const events = [ev('a', 1), ev('a', 2, 'add', 'supplement'), ev('a', 3, 'remove')];
    expect(stackAt(events)).toEqual([{ code: 'a', mode: 'supplement', addedAt: at(2) }]);
    expect(inStack(events, { code: 'a', mode: 'supplement' })).toBe(true);
    expect(inStack(events, { code: 'a', mode: 'food' })).toBe(false);
  });

  it('replays events made in the same millisecond in the order they were written', () => {
    const t = at(9);
    const events: StackEvent[] = [
      { id: 101, code: 'a', mode: 'food', action: 'remove', at: t, offset: 0 },
      { id: 100, code: 'a', mode: 'food', action: 'add', at: t, offset: 0 },
    ];
    expect(stackAt(events)).toEqual([]);
  });
});

describe('the stack score', () => {
  it('averages Clean over the products with a Clean score and Gains over those with Gains', () => {
    // The approved sample stack: Gold Standard 95/98, Creatine HMB 95, Bucked Up 85, Quest 77/89, ON Whipped 37/71.
    const stack = [
      { clean: 95, gains: 98 },
      { clean: 95, gains: null },
      { clean: 85, gains: null },
      { clean: 77, gains: 89 },
      { clean: 37, gains: 71 },
    ];
    expect(averageOf(stack)).toEqual({ n: 5, clean: 78, nGains: 3, gains: 86 });
  });

  it('leaves out a product with no Clean score instead of counting it as zero', () => {
    expect(averageOf([{ clean: 80, gains: null }, { clean: null, gains: null }])).toEqual({ n: 1, clean: 80, nGains: 0, gains: null });
  });

  it('rounds half up', () => {
    expect(mean([77, 78])).toBe(78);
    expect(mean([])).toBeNull();
  });

  it('says what a swap does to it, in whole points as shown', () => {
    const stack = [
      { clean: 95, gains: 98 },
      { clean: 95, gains: null },
      { clean: 85, gains: null },
      { clean: 77, gains: 89 },
      { clean: 37, gains: 71 },
    ];
    // ON Whipped 37 for Pure Protein Chocolate Deluxe 90: (95+95+85+77+90)/5 = 88.4, so 78 to 88.
    expect(swapGain(stack, 4, { clean: 90, gains: 98 })).toBe(10);
    // Quest 77 for the same: (95+95+85+90+37)/5 = 80.4, so 78 to 80.
    expect(swapGain(stack, 3, { clean: 90, gains: 98 })).toBe(2);
  });
});
