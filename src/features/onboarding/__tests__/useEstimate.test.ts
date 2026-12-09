import catalogJson from '../../../../catalog/catalog.json';
import { RULES } from '../../../core/__fixtures__/rules';
import { parseCatalog, type Catalog } from '../../../core/catalog';
import type { AvoidList } from '../../../core/clean';
import * as estimate from '../../../core/estimate';
import { forgetTypicalPairs, typicalPairs, warmNextKind } from '../useEstimate';

jest.mock('../../../data/Access', () => ({ useAccess: () => ({}) }));
jest.mock('../../../data/AppState', () => ({ useAppState: () => ({}) }));

// Public behavior: by the time "Your stack has great potential" shows, its estimate is ready,
// because each question before it worked out one kind of product while it was read. Oracle:
// finding a kind's typical product scores that kind's whole catalog, so it is done once per
// kind for the same catalog, rules, avoid list and day. Rejects: working every kind out on the
// screen that shows the chart, which stalls its fade in on a phone.

const parsed = parseCatalog(catalogJson);
if (!parsed.ok) throw new Error('catalog/catalog.json is invalid');
const CATALOG: Catalog = parsed.catalog;
const TODAY = new Date(2026, 11, 14);
const NONE: AvoidList = { picked: [], switchedOff: [] };

beforeEach(() => {
  forgetTypicalPairs();
  jest.restoreAllMocks();
});

describe('the estimate, worked out ahead', () => {
  it('works out one kind per question, then stops', () => {
    const spy = jest.spyOn(estimate, 'typicalSwapFor');
    const warmed: boolean[] = [];
    for (let i = 0; i < 5; i++) warmed.push(warmNextKind(NONE, CATALOG, RULES, TODAY));
    expect(warmed).toEqual([true, true, true, true, false]);
    expect(spy.mock.calls.map((c) => c[0])).toEqual(['powder', 'bar', 'shake', 'preworkout']);
  });

  it('answers from what was worked out ahead, without scoring a kind twice', () => {
    for (let i = 0; i < 4; i++) warmNextKind(NONE, CATALOG, RULES, TODAY);
    const spy = jest.spyOn(estimate, 'typicalSwapFor');
    const pairs = typicalPairs(['bar', 'powder', 'preworkout'], NONE, CATALOG, RULES, TODAY);
    expect(spy).not.toHaveBeenCalled();
    expect(estimate.estimatePath(pairs)).toEqual([86, 89, 90, 91]);
  });

  it('starts afresh for another avoid list or another day', () => {
    for (let i = 0; i < 4; i++) warmNextKind(NONE, CATALOG, RULES, TODAY);
    const spy = jest.spyOn(estimate, 'typicalSwapFor');
    typicalPairs(['bar'], { picked: ['C10'], switchedOff: [] }, CATALOG, RULES, TODAY);
    typicalPairs(['bar'], NONE, CATALOG, RULES, new Date(2026, 11, 15));
    expect(spy).toHaveBeenCalledTimes(2);
  });
});
