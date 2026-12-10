import { act } from 'react';
import { createRoot } from 'test-renderer';

import { END_TAIL_MS, SETTLE_MS, resetTransitions, transitionEnded, transitionStarted } from '../../core/transitions';
import { nav, Redirect } from '../nav';

// Public behavior: every way the app changes screens (nav and Redirect) leaves the stack alone
// while a screen transition runs, then acts once, in the order asked. Oracle: react-native-screens
// warns "Sending `onAnimatedValueUpdate` with no listeners registered" when the stack changes mid-
// fade, and the warning's banner took the next tap in the end-to-end runs. Rejects: any router call
// made before the running transition has ended, and expo-router's Redirect, which replaces at once.

const mockCalls: string[] = [];
let mockCanGoBack = true;
const mockRouter = {
  push: jest.fn((href: unknown) => mockCalls.push(`push ${JSON.stringify(href)}`)),
  navigate: jest.fn((href: unknown) => mockCalls.push(`navigate ${JSON.stringify(href)}`)),
  replace: jest.fn((href: unknown) => mockCalls.push(`replace ${JSON.stringify(href)}`)),
  dismissTo: jest.fn((href: unknown) => mockCalls.push(`dismissTo ${JSON.stringify(href)}`)),
  back: jest.fn(() => mockCalls.push('back')),
  canGoBack: jest.fn(() => mockCanGoBack),
};
// The focus effect runs as a mount effect: these screens are in focus as soon as they render.
jest.mock('expo-router', () => {
  const { useEffect } = jest.requireActual('react');
  return {
    get router() {
      return mockRouter;
    },
    useFocusEffect: (effect: () => void) => useEffect(effect, [effect]),
  };
});

const flush = () =>
  act(async () => {
    for (let i = 0; i < 20; i++) await Promise.resolve();
  });
const pass = (ms: number) =>
  act(async () => {
    jest.advanceTimersByTime(ms);
  });

beforeEach(() => {
  jest.useFakeTimers();
  mockCalls.length = 0;
  mockCanGoBack = true;
});
afterEach(() => {
  resetTransitions();
  jest.useRealTimers();
});

describe('nav', () => {
  it('acts at once when nothing is moving', async () => {
    void nav.push('/profile');
    await flush();
    expect(mockCalls).toEqual(['push "/profile"']);
  });

  it.each([
    ['push', () => nav.push('/legal'), 'push "/legal"'],
    ['navigate', () => nav.navigate('/stack'), 'navigate "/stack"'],
    ['replace', () => nav.replace('/'), 'replace "/"'],
    ['dismissTo', () => nav.dismissTo('/scan'), 'dismissTo "/scan"'],
    ['back', () => nav.back(), 'back'],
  ])('%s waits for the running fade to end', async (_name, go, call) => {
    transitionStarted('paywall');
    void go();
    await flush();
    expect(mockCalls).toEqual([]);
    transitionEnded('paywall');
    await flush();
    // iOS sends the fade's last progress update just after its end: still hands off.
    expect(mockCalls).toEqual([]);
    await pass(END_TAIL_MS);
    await flush();
    expect(mockCalls).toEqual([call]);
  });

  it('runs quick taps in order, each after the fade the one before it started', async () => {
    void nav.push('/profile');
    void nav.push('/legal');
    void nav.back();
    await flush();
    expect(mockCalls).toEqual(['push "/profile"']);
    // The push's fade is reported, runs and ends; only then the next push.
    transitionStarted('profile');
    await pass(SETTLE_MS);
    expect(mockCalls).toEqual(['push "/profile"']);
    transitionEnded('profile');
    await pass(END_TAIL_MS);
    await flush();
    expect(mockCalls).toEqual(['push "/profile"', 'push "/legal"']);
    transitionStarted('legal');
    transitionEnded('legal');
    await pass(END_TAIL_MS);
    await flush();
    expect(mockCalls).toEqual(['push "/profile"', 'push "/legal"', 'back']);
  });

  it('back with a fallback goes there when, by the time it runs, there is nothing to go back to', async () => {
    transitionStarted('scan');
    void nav.back('/');
    mockCanGoBack = false;
    transitionEnded('scan');
    await pass(END_TAIL_MS);
    await flush();
    expect(mockCalls).toEqual(['replace "/"']);

    await pass(SETTLE_MS);
    mockCanGoBack = true;
    void nav.back('/');
    await flush();
    expect(mockCalls).toEqual(['replace "/"', 'back']);
  });
});

describe('Redirect', () => {
  it('replaces once, after the fade that brought its screen in has ended', async () => {
    transitionStarted('result');
    const root = createRoot();
    await act(async () => {
      root.render(<Redirect href="/" />);
    });
    await flush();
    expect(mockCalls).toEqual([]);
    // A redraw while it waits does not ask twice.
    await act(async () => {
      root.render(<Redirect href="/" />);
    });
    transitionEnded('result');
    await pass(END_TAIL_MS);
    await flush();
    expect(mockCalls).toEqual(['replace "/"']);
    await pass(SETTLE_MS);
    expect(mockCalls).toEqual(['replace "/"']);
  });
});
