import catalogJson from '../../../catalog/catalog.json';
import { RULES } from '../__fixtures__/rules';
import { parseCatalog, type Catalog, type FoodEntry } from '../catalog';
import type { AvoidList } from '../clean';
import { buildEstimate, estimateDates, estimateFacts, estimatePath, joinWords, swapsBy, typicalSwaps, type TypicalSwap } from '../estimate';
import { shortDate } from '../plans';

function load(): Catalog {
  const parsed = parseCatalog(catalogJson);
  if (!parsed.ok) throw new Error('catalog/catalog.json is invalid');
  return parsed.catalog;
}

const CATALOG = load();
// Monday, Dec 14, 2026: the boards' today.
const TODAY = new Date(2026, 11, 14);
const AVOID: AvoidList = { picked: ['C10', 'C8'], switchedOff: [] };
const BOARD = ['bar', 'powder', 'preworkout'] as const;

const name = (e: { brand: string; name: string }) => `${e.brand} ${e.name}`;

describe('the onboarding estimate, on the bundled catalog and rules', () => {
  const pairs = typicalSwaps([...BOARD], CATALOG, RULES, TODAY, AVOID);

  it("picks board 5's typical products and their top swaps", () => {
    expect(
      pairs.map((p) => ({ kind: p.kind, typical: name(p.typical), clean: p.clean, swap: name(p.swap.entry), swapClean: p.swap.clean.yourScore })),
    ).toEqual([
      { kind: 'powder', typical: 'Allmax Classic AllWhey 100% Whey Protein, Strawberry', clean: 87, swap: 'Allmax Casein-FX Micellar Casein, Vanilla', swapClean: 90 },
      { kind: 'bar', typical: 'Pure Protein Chocolate Peanut Butter Protein Bar', clean: 82, swap: 'Pure Protein Chocolate Deluxe Protein Bar', swapClean: 90 },
      { kind: 'preworkout', typical: 'RAW Thuper Thavage Pre-Workout, White Cherry', clean: 92, swap: 'Gorilla Mind Gorilla Mode Base, Blue Raspberry', swapClean: 95 },
    ]);
  });

  it('draws the path biggest gain first, a week apart from today', () => {
    expect(estimatePath(pairs)).toEqual([87, 90, 91, 92]);
    const dates = estimateDates(TODAY, 4);
    expect(dates.map(shortDate)).toEqual(['Dec 14', 'Dec 21', 'Dec 28', 'Jan 4']);
    expect(swapsBy({ path: [87, 90, 91, 92], dates }, shortDate)).toBe('Three swaps by Jan 4.');
  });

  it("shows board 5's facts for Look leaner and More energy, then the avoid list", () => {
    const e = buildEstimate({ kinds: [...BOARD], goals: ['lean', 'energy'], avoid: AVOID, catalog: CATALOG, rules: RULES, today: TODAY });
    expect(e?.facts).toEqual([
      { goal: 'lean', title: '80 fewer calories a day', detail: 'A typical bar and scoop: 390 becomes 310, with more protein per calorie.' },
      { goal: 'energy', title: 'Caffeine back in range', detail: 'A typical pre-workout has 400 mg. Its swap has 200 mg, every dose listed.' },
      { goal: 'avoid', title: 'Seed oils gone', detail: "On your avoid list. A typical bar has them. Its swap doesn't." },
    ]);
    expect(e?.chip).toBe('An estimate: 80 fewer calories a day');
    expect(e?.path).toEqual([87, 90, 91, 92]);
  });

  it('never shows falling protein as a gain', () => {
    const facts = estimateFacts(pairs, ['muscle'], RULES, AVOID);
    expect(facts.some((f) => f.goal === 'muscle')).toBe(false);
    // Total protein falls from 50 g to 46 g with these swaps.
    const food = pairs.filter((p) => p.kind !== 'preworkout');
    expect(food.reduce((n, p) => n + (p.typical as FoodEntry).label.proteinG, 0)).toBe(50);
    expect(food.reduce((n, p) => n + (p.swap.entry as FoodEntry).label.proteinG, 0)).toBe(46);
  });

  it('with no goal, shows the biggest improvements', () => {
    const facts = estimateFacts(pairs, [], RULES, AVOID);
    expect(facts.map((f) => f.goal)).toEqual(['avoid', 'energy', 'lean']);
  });

  it('puts the avoid list after the goals and leaves it out when nothing is avoided', () => {
    const none: AvoidList = { picked: [], switchedOff: [] };
    const plain = typicalSwaps([...BOARD], CATALOG, RULES, TODAY, none);
    expect(estimateFacts(plain, ['energy'], RULES, none).some((f) => f.goal === 'avoid')).toBe(false);
    expect(estimateFacts(pairs, ['energy'], RULES, AVOID).map((f) => f.goal)).toEqual(['energy', 'avoid', 'lean']);
  });

  it('words every fact about a typical product, never yours, and never money', () => {
    for (const goals of [[], ['feel'], ['lean'], ['energy'], ['muscle'], ['feel', 'lean', 'energy', 'muscle']] as const) {
      const e = buildEstimate({ kinds: ['powder', 'bar', 'shake', 'preworkout'], goals: [...goals], avoid: AVOID, catalog: CATALOG, rules: RULES, today: TODAY });
      for (const f of e?.facts ?? []) {
        expect(`${f.title} ${f.detail}`).not.toMatch(/\byour (bar|powder|shake|pre-workout|scoop)\b|\$|weight|body/i);
      }
      expect(e?.facts.length).toBeLessThanOrEqual(3);
    }
  });

  it('has nothing to estimate for no kinds or only other supplements', () => {
    expect(buildEstimate({ kinds: [], goals: [], avoid: AVOID, catalog: CATALOG, rules: RULES, today: TODAY })).toBeNull();
    expect(buildEstimate({ kinds: ['other'], goals: ['feel'], avoid: AVOID, catalog: CATALOG, rules: RULES, today: TODAY })).toBeNull();
    // Every price dropped: no swap anywhere.
    expect(buildEstimate({ kinds: [...BOARD], goals: [], avoid: AVOID, catalog: CATALOG, rules: RULES, today: new Date(2028, 0, 1) })).toBeNull();
  });

  it('reads naturally for one or two swaps', () => {
    const one = buildEstimate({ kinds: ['preworkout'], goals: ['energy'], avoid: AVOID, catalog: CATALOG, rules: RULES, today: TODAY })!;
    expect(one.path).toEqual([92, 95]);
    expect(swapsBy(one, shortDate)).toBe('One swap by Dec 21.');
    expect(one.facts[0].title).toBe('Caffeine back in range');
    const two = buildEstimate({ kinds: ['bar', 'other'], goals: [], avoid: AVOID, catalog: CATALOG, rules: RULES, today: TODAY })!;
    expect(two.path).toEqual([82, 90]);
  });

  it('joins words as a sentence does', () => {
    expect(joinWords(['bar'])).toBe('bar');
    expect(joinWords(['bar', 'scoop'])).toBe('bar and scoop');
    expect(joinWords(['bar', 'scoop', 'shake'])).toBe('bar, scoop and shake');
  });

  it('orders ties in question order', () => {
    const swapped: TypicalSwap[] = [...pairs].reverse();
    expect(estimatePath(swapped)).toEqual([87, 90, 91, 92]);
  });
});
