import { act } from 'react';
import { createRoot } from 'test-renderer';

import { END_TAIL_MS, resetTransitions, transitionEnded, transitionStarted } from '../../core/transitions';
import { drawnGate, resetDrawnGate } from '../drawnGate';
import { RootStack } from '../RootStack';

// Public behavior: the root native stack redraws only when the settled gate moves. Oracle: a redraw
// of the stack during a screen's fade drops and re-adds every screen's transition-progress
// listeners, and iOS then warns "Sending `onAnimatedValueUpdate` with no listeners registered"; on
// device a purchase committed during the reminder ask's fade did exactly that and the warning's
// banner took the next tap. Rejects: a stack that reads the Access state directly, and a gate
// change applied before the running fade has ended.

const mockStackRenders: string[] = [];
/** The screens the last draw made routable: those inside an open guard, or in none. */
const mockScreens: string[] = [];
jest.mock('expo-router', () => {
  const Stack = function Stack({ children }: { children: unknown }) {
    return children;
  };
  Stack.Protected = function Protected({ guard, children }: { guard: boolean; children: unknown }) {
    mockStackRenders.push(`guard ${guard}`);
    return guard ? children : null;
  };
  Stack.Screen = function Screen({ name }: { name: string }) {
    mockScreens.push(name);
    return null;
  };
  return { Stack };
});

let mockAccess: { gate: string; plans: string } = { gate: 'paywall', plans: 'ready' };
jest.mock('../../data/Access', () => ({ useAccess: () => mockAccess }));

/** How many times the stack drew its first group (the app, open once a plan is active). */
const draws = () => mockStackRenders.filter((r, i) => i % 3 === 0).length;
const openGuard = () => mockStackRenders[mockStackRenders.length - 3];

async function show(root: ReturnType<typeof createRoot>) {
  await act(async () => {
    root.render(<RootStack />);
  });
}
const flush = () =>
  act(async () => {
    for (let i = 0; i < 20; i++) await Promise.resolve();
  });

beforeEach(() => {
  mockStackRenders.length = 0;
  mockScreens.length = 0;
  mockAccess = { gate: 'paywall', plans: 'ready' };
});
afterEach(() => {
  resetTransitions();
  resetDrawnGate();
  jest.useRealTimers();
});

describe('RootStack', () => {
  // Oracle: Apple's guideline 5.1.1(v): someone who made an account must be able to delete it in
  // the app, plan or no plan. Rejects: Account, Sign out, Delete account or Delete my data
  // reachable only once a plan is active.
  it('keeps Account, Sign out, Delete account and Delete my data open on the paywall', async () => {
    await show(createRoot());
    for (const name of ['paywall', 'account', 'sign-out', 'delete-account', 'delete-data', 'legal/privacy']) expect(mockScreens).toContain(name);
    // The app itself stays behind the paywall.
    for (const name of ['profile', '(tabs)', 'subscription']) expect(mockScreens).not.toContain(name);
  });

  it('does not redraw for an Access change that leaves the gate alone', async () => {
    const root = createRoot();
    await show(root);
    expect(draws()).toBe(1);
    mockAccess = { gate: 'paywall', plans: 'loading' };
    await show(root);
    mockAccess = { gate: 'paywall', plans: 'ready' };
    await show(root);
    expect(draws()).toBe(1);
  });

  it('opens the gate only after the running fade ends, with one redraw', async () => {
    jest.useFakeTimers();
    const root = createRoot();
    await show(root);
    // The reminder ask is fading in over the paywall when the purchase is committed.
    transitionStarted('reminder');
    mockAccess = { gate: 'open', plans: 'loading' };
    await show(root);
    await flush();
    expect(draws()).toBe(1);
    expect(openGuard()).toBe('guard false');
    // Links still see the paywall: the stack is drawn for it.
    expect(drawnGate()).toBe('paywall');

    transitionEnded('reminder');
    await flush();
    // iOS sends the fade's last progress update just after its end: not yet.
    expect(draws()).toBe(1);
    await act(async () => {
      jest.advanceTimersByTime(END_TAIL_MS);
    });
    await flush();
    expect(draws()).toBe(2);
    expect(openGuard()).toBe('guard true');
    expect(drawnGate()).toBe('open');
  });
});
