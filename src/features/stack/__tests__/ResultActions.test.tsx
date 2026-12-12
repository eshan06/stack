import { act } from 'react';
import { createRoot, type TestInstance } from 'test-renderer';

import { nav } from '../../../ui/nav';
import { fadeStop, RESULT_ACTIONS_HEIGHT, RESULT_FADE, ResultActions } from '../AddToStack';
import { takeStackNotice } from '../stackNotice';

// Public behavior: a result's main button adds the product to the stack, and finding a better
// alternative is the quieter second button under it. Once saved, the main button says so and
// takes the product out again; with no stack to save to, the other action is the only button.
// A save opens the Stack tab, where its Undo is (the owner's ask: no Back through the camera).

type Entry = { code: string; mode: 'food' | 'supplement'; scores: { clean: number | null; gains: number | null } };

const mockLog = {
  available: true,
  stack: [] as Entry[],
  saved: false,
  isInStack: () => mockLog.saved,
  changeStack: jest.fn(async () => 7),
  undoStackChange: jest.fn(async () => {}),
};
jest.mock('../../../data/LogState', () => ({ useLog: () => mockLog }));
jest.mock('../../../ui/nav', () => ({ nav: { dismissTo: jest.fn(async () => {}), push: jest.fn(), back: jest.fn() } }));

const product = { code: '0888849005956', mode: 'food' as const };
const scores = { clean: 77, gains: 89 };

/** The host views a test can see, in screen order. */
const hosts = (c: TestInstance) => c.queryAll((n: TestInstance) => typeof n.type === 'string' && n.props.testID !== undefined);
const byId = (c: TestInstance, id: string) => hosts(c).find((n) => n.props.testID === id);
const textOf = (n: TestInstance | undefined): string =>
  n === undefined ? '' : n.children.map((ch) => (typeof ch === 'string' ? ch : textOf(ch))).join('');

async function render(other = { label: 'Find a better alternative', onPress: jest.fn(), testID: 'find-swap' }) {
  const onToast = jest.fn();
  const root = createRoot();
  await act(async () => {
    root.render(<ResultActions product={product} name="Quest Cookies & Cream" scores={scores} onToast={onToast} other={other} onLayout={() => {}} />);
  });
  return { c: root.container, onToast, other };
}

async function press(n: TestInstance | undefined) {
  await act(async () => {
    n?.props.onClick({ nativeEvent: {}, persist: () => {} });
  });
}

beforeEach(() => {
  mockLog.available = true;
  mockLog.saved = false;
  mockLog.stack = [];
  jest.clearAllMocks();
});

describe('a result’s actions', () => {
  it('leads with Add to stack, with Find a better alternative under it', async () => {
    const { c } = await render();
    const ids = hosts(c).map((n) => n.props.testID);
    expect(ids.indexOf('add-to-stack')).toBeGreaterThanOrEqual(0);
    expect(ids.indexOf('add-to-stack')).toBeLessThan(ids.indexOf('find-swap'));
    expect(textOf(byId(c, 'add-to-stack'))).toBe('Add to stack');
    expect(textOf(byId(c, 'find-swap'))).toBe('Find a better alternative');
  });

  it('saves the product and opens the Stack tab, which names it with the new stack score and its Undo', async () => {
    mockLog.stack = [{ code: '1', mode: 'food', scores: { clean: 85, gains: 0 } }];
    const { c, onToast } = await render();
    await press(byId(c, 'add-to-stack'));
    expect(mockLog.changeStack).toHaveBeenCalledWith(product, 'add');
    expect(nav.dismissTo).toHaveBeenCalledWith('/stack');
    expect(onToast).not.toHaveBeenCalled();
    expect(takeStackNotice()).toEqual({
      kind: 'saved',
      title: 'Saved to your stack',
      detail: 'Quest Cookies & Cream. Stack score 81 · 2 products',
      undo: { stackEvents: [7], swap: null },
      reopen: product,
    });
    // Shown once.
    expect(takeStackNotice()).toBeNull();
  });

  it('opens the swaps from the second button', async () => {
    const { c, other } = await render();
    await press(byId(c, 'find-swap'));
    expect(other.onPress).toHaveBeenCalled();
    expect(mockLog.changeStack).not.toHaveBeenCalled();
  });

  it('shows a saved product as in the stack, and takes it out when tapped', async () => {
    mockLog.saved = true;
    mockLog.stack = [{ ...product, scores }];
    const { c, onToast } = await render();
    expect(byId(c, 'add-to-stack')).toBeUndefined();
    const inStack = byId(c, 'in-stack');
    expect(textOf(inStack)).toBe('In your stack');
    expect(inStack?.props.accessibilityLabel).toBe('In your stack. Remove it');
    expect(inStack?.props.accessibilityState).toEqual({ disabled: false, selected: true });
    expect(byId(c, 'find-swap')).toBeDefined();
    await press(inStack);
    expect(mockLog.changeStack).toHaveBeenCalledWith(product, 'remove');
    expect(onToast).toHaveBeenCalledWith(expect.objectContaining({ title: 'Removed from your stack', detail: 'Your stack is empty' }));
  });

  it('keeps the other action as the only button when there is no stack to save to', async () => {
    mockLog.available = false;
    const { c } = await render({ label: 'Scan another', onPress: jest.fn(), testID: 'scan-another' });
    expect(byId(c, 'add-to-stack')).toBeUndefined();
    expect(textOf(byId(c, 'scan-another'))).toBe('Scan another');
  });
});

describe('a result footer’s fade', () => {
  it('turns solid as far down as it did over one pill', () => {
    const bottomPad = 30;
    expect(fadeStop(0.42, 56, bottomPad)).toBeCloseTo(0.42);
    const twoPills = RESULT_FADE + RESULT_ACTIONS_HEIGHT + bottomPad;
    expect(fadeStop(0.42, RESULT_ACTIONS_HEIGHT, bottomPad) * twoPills).toBeCloseTo(0.42 * (RESULT_FADE + 56 + bottomPad));
  });
});
