import { ACTIVE_TIMEOUT_MS, untilAppActive } from '../appActive';

type Listener = (state: string) => void;

const mockApp = { state: 'active', listeners: new Set<Listener>() };

jest.mock('react-native', () => ({
  AppState: {
    get currentState() {
      return mockApp.state;
    },
    addEventListener: (_type: string, listener: Listener) => {
      mockApp.listeners.add(listener);
      return { remove: () => mockApp.listeners.delete(listener) };
    },
  },
}));

/** What iOS does as a system sheet over the app comes and goes. */
function setState(state: string) {
  mockApp.state = state;
  for (const l of [...mockApp.listeners]) l(state);
}

const settled = async (p: Promise<void>) => {
  let done = false;
  void p.then(() => (done = true));
  for (let i = 0; i < 6; i++) await Promise.resolve();
  return done;
};

afterEach(() => {
  mockApp.state = 'active';
  mockApp.listeners.clear();
  jest.useRealTimers();
});

describe('waiting for the app to be active before navigating', () => {
  it('goes at once when the app is active', async () => {
    expect(await settled(untilAppActive())).toBe(true);
  });

  it('waits while the purchase sheet covers the app, and stops listening once it is gone', async () => {
    setState('inactive');
    const wait = untilAppActive();
    expect(await settled(wait)).toBe(false);
    // Moving to the background is not coming back.
    setState('background');
    expect(await settled(wait)).toBe(false);
    setState('active');
    expect(await settled(wait)).toBe(true);
    expect(mockApp.listeners.size).toBe(0);
  });

  it('gives up after ACTIVE_TIMEOUT_MS, so a state that never returns cannot hold navigation', async () => {
    jest.useFakeTimers();
    setState('inactive');
    const wait = untilAppActive();
    jest.advanceTimersByTime(ACTIVE_TIMEOUT_MS - 1);
    expect(await settled(wait)).toBe(false);
    jest.advanceTimersByTime(1);
    expect(await settled(wait)).toBe(true);
    expect(mockApp.listeners.size).toBe(0);
  });
});
