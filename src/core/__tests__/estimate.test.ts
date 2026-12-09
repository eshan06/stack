import catalogJson from '../../../catalog/catalog.json';
import { RULES } from '../__fixtures__/rules';
import { parseCatalog, pricePerServing, type Catalog } from '../catalog';
import type { AvoidList } from '../clean';
import {
  buildEstimate,
  estimateDates,
  estimatePath,
  estimateSwaps,
  joinWords,
  numberWord,
  savingPerServing,
  swapsBy,
  typicalSwapFor,
  typicalSwaps,
  type TypicalSwap,
} from '../estimate';
import { shortDate } from '../plans';

function load(): Catalog {
  const parsed = parseCatalog(catalogJson);
  if (!parsed.ok) throw new Error('catalog/catalog.json is invalid');
  return parsed.catalog;
}

const CATALOG = load();
// Monday, Dec 14, 2026: the boards' today.
const TODAY = new Date(2026, 11, 14);
const NONE: AvoidList = { picked: [], switchedOff: [] };
const BOARD = ['bar', 'powder', 'preworkout'] as const;

const name = (e: { brand: string; name: string }) => `${e.brand} ${e.name}`;

describe('the onboarding estimate, on the bundled catalog and rules', () => {
  const pairs = typicalSwaps([...BOARD], CATALOG, RULES, TODAY, NONE);

  it("picks onboarding v2's typical products and their top swaps", () => {
    expect(
      pairs.map((p) => ({ kind: p.kind, typical: name(p.typical), clean: p.clean, swap: name(p.swap.entry), swapClean: p.swap.clean.yourScore })),
    ).toEqual([
      { kind: 'powder', typical: 'Orgain Simple Plant Protein Powder, Creamy Chocolate', clean: 87, swap: 'Julian Bakery Vegan Thin Pea Protein, Vanilla', swapClean: 92 },
      { kind: 'bar', typical: 'Aloha Chocolate Fudge Brownie Protein Bar', clean: 80, swap: "No Cow Cookies 'N Cream Protein Bar", swapClean: 87 },
      { kind: 'preworkout', typical: 'RAW Thuper Thavage Pre-Workout, White Cherry', clean: 92, swap: 'Gorilla Mind Gorilla Mode Base, Blue Raspberry', swapClean: 95 },
    ]);
  });

  it('works each kind out on its own, so a kind can be found ahead of the others', () => {
    for (const p of pairs) {
      const alone = typicalSwapFor(p.kind, CATALOG, RULES, TODAY, NONE);
      expect(alone && name(alone.typical)).toBe(name(p.typical));
      expect(alone && name(alone.swap.entry)).toBe(name(p.swap.entry));
    }
    expect(typicalSwapFor('shake', CATALOG, RULES, TODAY, NONE)).not.toBeNull();
  });

  it('draws the path biggest gain first, a week apart from today', () => {
    expect(estimatePath(pairs)).toEqual([86, 89, 90, 91]);
    const dates = estimateDates(TODAY, 4);
    expect(dates.map(shortDate)).toEqual(['Dec 14', 'Dec 21', 'Dec 28', 'Jan 4']);
    expect(swapsBy({ path: [86, 89, 91, 91], dates }, shortDate)).toBe('Three swaps by Jan 4.');
  });

  it('lists the swaps in the order the path makes them, with what each saves', () => {
    expect(estimateSwaps(pairs)).toEqual([
      { kind: 'bar', from: 80, to: 87, saving: 0.17 },
      { kind: 'powder', from: 87, to: 92, saving: 0.87 },
      { kind: 'preworkout', from: 92, to: 95, saving: 2.27 },
    ]);
  });

  it("saves board 12's $3.30 at one serving of each, from the catalog's prices", () => {
    expect(savingPerServing(pairs)).toBe(3.3);
    const exact = pairs.reduce((n, p) => n + pricePerServing(p.typical.price) - p.swap.perServing, 0);
    expect(Math.abs(exact - 3.3)).toBeLessThan(0.005);
    const e = buildEstimate({ kinds: [...BOARD], avoid: NONE, catalog: CATALOG, rules: RULES, today: TODAY });
    expect(e).toMatchObject({ path: [86, 89, 90, 91], saving: 3.3 });
    expect(e?.dates).toHaveLength(4);
  });

  it('follows the avoid list from Profile when there is one', () => {
    const avoid: AvoidList = { picked: ['C10', 'C8'], switchedOff: [] };
    const withAvoid = typicalSwaps([...BOARD], CATALOG, RULES, TODAY, avoid);
    expect(estimatePath(withAvoid)).toEqual([87, 90, 91, 92]);
    expect(name(withAvoid.find((p) => p.kind === 'bar')!.typical)).toBe('Pure Protein Chocolate Peanut Butter Protein Bar');
  });

  it('has nothing to estimate for no kinds or only other supplements', () => {
    expect(buildEstimate({ kinds: [], avoid: NONE, catalog: CATALOG, rules: RULES, today: TODAY })).toBeNull();
    expect(buildEstimate({ kinds: ['other'], avoid: NONE, catalog: CATALOG, rules: RULES, today: TODAY })).toBeNull();
    // Every price dropped: no swap anywhere.
    expect(buildEstimate({ kinds: [...BOARD], avoid: NONE, catalog: CATALOG, rules: RULES, today: new Date(2028, 0, 1) })).toBeNull();
  });

  it('reads naturally for one or two swaps', () => {
    const one = buildEstimate({ kinds: ['preworkout'], avoid: NONE, catalog: CATALOG, rules: RULES, today: TODAY })!;
    expect(one.path).toEqual([92, 95]);
    expect(swapsBy(one, shortDate)).toBe('One swap by Dec 21.');
    const two = buildEstimate({ kinds: ['bar', 'other'], avoid: NONE, catalog: CATALOG, rules: RULES, today: TODAY })!;
    expect(two.path).toEqual([80, 87]);
    expect(two.swaps).toHaveLength(1);
  });

  it('joins words as a sentence does, and says small counts in words', () => {
    expect(joinWords(['bar'])).toBe('bar');
    expect(joinWords(['bar', 'scoop'])).toBe('bar and scoop');
    expect(joinWords(['bar', 'scoop', 'shake'])).toBe('bar, scoop and shake');
    expect([0, 1, 3, 12].map(numberWord)).toEqual(['No', 'One', 'Three', '12']);
  });

  it('orders ties in question order', () => {
    const swapped: TypicalSwap[] = [...pairs].reverse();
    expect(estimatePath(swapped)).toEqual([86, 89, 90, 91]);
  });
});
