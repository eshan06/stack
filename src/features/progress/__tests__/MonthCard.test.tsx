/**
 * The month card's three kinds of month (approved M7 boards 3a and 3b): a stack that moved, a
 * quiet month with no scans, and scans with no stack yet. The quiet month cannot be reached on a
 * simulator, whose clock cannot be moved 4 weeks on, so it is checked here.
 */
import { act, type ReactNode } from 'react';
import { createRoot, type TestInstance } from 'test-renderer';

import type { CheckinMonth } from '../../../core/checkin';
import type { Average } from '../../../core/stack';
import type { LogView } from '../../../data/logView';
import { MonthCard } from '../MonthCard';

jest.mock('react-native-svg', () => ({ __esModule: true, default: 'Svg', Path: 'Path', Rect: 'Rect', Circle: 'Circle', G: 'G' }));
jest.mock('expo-linear-gradient', () => ({ LinearGradient: 'LinearGradient' }));
jest.mock('../../../ui/Mascot', () => ({ Mascot: (props: { face: string }) => jest.requireActual('react').createElement('Mascot', props) }));

async function render(node: ReactNode) {
  const root = createRoot();
  await act(async () => {
    root.render(node as never);
  });
  return root.container;
}

const byId = (c: TestInstance, id: string) => c.queryAll((n) => n.props.testID === id && typeof n.type === 'string')[0];
const textOf = (n: TestInstance | undefined): string =>
  n === undefined ? '' : n.children.map((k) => (typeof k === 'string' ? k : textOf(k))).join('');
const avg = (clean: number | null, n: number): Average => ({ n, clean, nGains: n, gains: clean === null ? null : 60 });

const LOG = { products: new Map(), titleFor: () => 'Summit Crunch Protein Bar, Frosted Brownie', scoreOf: () => ({ clean: 32 }) } as unknown as LogView;
const month = (m: Partial<CheckinMonth>): CheckinMonth => ({
  day: '2026-11-15',
  start: '2026-10-18',
  end: '2026-11-14',
  before: avg(58, 6),
  after: avg(69, 5),
  size: 5,
  scans: 30,
  moved: [],
  ...m,
});
const card = (m: CheckinMonth) => render(<MonthCard month={m} log={LOG} onScan={jest.fn()} onPick={jest.fn()} />);

describe('MonthCard', () => {
  it('shows a stack that moved: then and now, the change, and what moved it', async () => {
    const c = await card(month({ moved: [{ code: '2000000001173', mode: 'food', action: 'remove', day: '2026-10-20' }] }));
    expect(byId(c, 'month-score').props.accessibilityLabel).toBe('Stack score 58 to 69, up 11');
    expect(textOf(byId(c, 'month-chip'))).toBe('+11');
    expect(textOf(byId(c, 'month-range'))).toBe('Oct 18 to Nov 14');
    expect(byId(c, 'moved-2000000001173').props.accessibilityLabel).toBe('Summit Crunch Protein Bar, Frosted Brownie. Out of your stack, Oct 20. Clean 32');
    expect(c.queryAll((n) => n.type === 'Mascot')[0].props.face).toBe('skeptical');
    expect(byId(c, 'month-scan')).toBeUndefined();
    expect(byId(c, 'month-pick')).toBeUndefined();
  });

  it('says a quiet month plainly, the stack held, and offers a scan', async () => {
    const c = await card(month({ before: avg(69, 5), after: avg(69, 5), scans: 0 }));
    expect(byId(c, 'month-score').props.accessibilityLabel).toBe('Stack score held at 69');
    expect(textOf(byId(c, 'month-chip'))).toBe('Held');
    expect(textOf(byId(c, 'month-line'))).toContain('Nothing scanned in these 4 weeks');
    expect(byId(c, 'month-scan')).toBeDefined();
    expect(c.queryAll((n) => n.type === 'Mascot')[0].props.face).toBe('flat');
  });

  it('marks a stack started this month as new, with no arrow from nothing', async () => {
    const c = await card(month({ before: avg(null, 0), after: avg(75, 2), scans: 3 }));
    expect(byId(c, 'month-score').props.accessibilityLabel).toBe('Stack score 75, new this month');
    expect(textOf(byId(c, 'month-chip'))).toBe('New');
  });

  it('offers to pick from the scans when there is no stack yet', async () => {
    const c = await card(month({ before: avg(null, 0), after: avg(null, 0), size: 0, scans: 4 }));
    expect(byId(c, 'month-score')).toBeUndefined();
    expect(byId(c, 'month-pick')).toBeDefined();
    expect(byId(c, 'month-scan')).toBeUndefined();
    expect(c.queryAll((n) => n.type === 'Mascot')[0].props.face).toBe('flat');
  });
});
