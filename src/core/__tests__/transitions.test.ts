import { redirectSystemPath } from '../../app/+native-intent';
import { resetDrawnGate, setDrawnGate } from '../../ui/drawnGate';
import { resetTransitions, settleAfterNavigation, transitionEnded, transitionStarted, waitForActiveWith, whenIdle, END_TAIL_MS, SETTLE_MS, TRANSITION_TIMEOUT_MS } from '../transitions';

afterEach(() => {
  resetTransitions();
  resetDrawnGate();
  jest.useRealTimers();
});

const flush = async () => {
  for (let i = 0; i < 20; i++) await Promise.resolve();
};

describe('navigation during a screen transition', () => {
  it('runs at once when nothing is animating', async () => {
    const run = jest.fn(() => 'ok');
    await expect(whenIdle(run)).resolves.toBe('ok');
    expect(run).toHaveBeenCalledTimes(1);
  });

  it('runs after the transition ends, exactly once', async () => {
    transitionStarted('a');
    const run = jest.fn();
    const done = whenIdle(run);
    await flush();
    expect(run).not.toHaveBeenCalled();
    transitionEnded('a');
    await done;
    expect(run).toHaveBeenCalledTimes(1);
  });

  it('runs two quick requests in order', async () => {
    transitionStarted('a');
    const order: string[] = [];
    const first = whenIdle(() => order.push('first'));
    const second = whenIdle(() => order.push('second'));
    await flush();
    expect(order).toEqual([]);
    transitionEnded('a');
    await Promise.all([first, second]);
    expect(order).toEqual(['first', 'second']);
  });

  it('waits for every overlapping transition', async () => {
    jest.useFakeTimers();
    transitionStarted('a');
    transitionStarted('b');
    const run = jest.fn();
    void whenIdle(run);
    transitionEnded('a');
    jest.advanceTimersByTime(END_TAIL_MS);
    await flush();
    expect(run).not.toHaveBeenCalled();
    transitionEnded('b');
    jest.advanceTimersByTime(END_TAIL_MS);
    await flush();
    expect(run).toHaveBeenCalledTimes(1);
  });

  it('waits END_TAIL_MS after the last end, for the progress update iOS sends after it', async () => {
    jest.useFakeTimers();
    transitionStarted('closing');
    transitionStarted('opening');
    const run = jest.fn();
    void whenIdle(run);
    transitionEnded('closing');
    jest.advanceTimersByTime(END_TAIL_MS - 10);
    transitionEnded('opening');
    jest.advanceTimersByTime(END_TAIL_MS - 1);
    await flush();
    expect(run).not.toHaveBeenCalled();
    jest.advanceTimersByTime(1);
    await flush();
    expect(run).toHaveBeenCalledTimes(1);
  });

  it('does not count one screen twice, and a transition that never ends cannot hold navigation', async () => {
    jest.useFakeTimers();
    transitionStarted('gone');
    transitionStarted('gone');
    const run = jest.fn();
    void whenIdle(run);
    jest.advanceTimersByTime(TRANSITION_TIMEOUT_MS - 1);
    await flush();
    expect(run).not.toHaveBeenCalled();
    jest.advanceTimersByTime(1 + END_TAIL_MS);
    await flush();
    expect(run).toHaveBeenCalledTimes(1);
    // The stuck count is gone: the next request waits only for the first one to settle.
    const next = jest.fn();
    void whenIdle(next);
    jest.advanceTimersByTime(SETTLE_MS);
    await flush();
    expect(next).toHaveBeenCalledTimes(1);
  });

  it('holds the next request until the transition the last one started has ended', async () => {
    jest.useFakeTimers();
    const order: string[] = [];
    // Replacing the paywall with the reminder, then opening the gate (src/app/paywall.tsx).
    void whenIdle(() => order.push('replace'));
    const gate = whenIdle(() => order.push('gate'));
    await flush();
    expect(order).toEqual(['replace']);
    // The native stack reports the fade a moment later; the gate waits for its end, not a timer.
    jest.advanceTimersByTime(SETTLE_MS - 1);
    transitionStarted('reminder');
    jest.advanceTimersByTime(SETTLE_MS);
    await flush();
    expect(order).toEqual(['replace']);
    transitionEnded('reminder');
    jest.advanceTimersByTime(END_TAIL_MS);
    await gate;
    expect(order).toEqual(['replace', 'gate']);
  });

  it('runs the next request after a short wait when the last one started no transition', async () => {
    jest.useFakeTimers();
    const next = jest.fn();
    void whenIdle(() => undefined);
    void whenIdle(next);
    await flush();
    jest.advanceTimersByTime(SETTLE_MS - 1);
    await flush();
    expect(next).not.toHaveBeenCalled();
    jest.advanceTimersByTime(1);
    await flush();
    expect(next).toHaveBeenCalledTimes(1);
  });

  it('waits for the app to be active again, as when the purchase sheet is closing', async () => {
    let becomeActive = () => {};
    waitForActiveWith(() => new Promise<void>((resolve) => (becomeActive = resolve)));
    const run = jest.fn();
    const done = whenIdle(run);
    await flush();
    expect(run).not.toHaveBeenCalled();
    becomeActive();
    await done;
    expect(run).toHaveBeenCalledTimes(1);
  });

  it('keeps a failing action from blocking the ones after it', async () => {
    await expect(whenIdle(() => { throw new Error('boom'); })).rejects.toThrow('boom');
    await expect(whenIdle(() => 1)).resolves.toBe(1);
  });
});

describe('links during a screen transition', () => {
  it('rewrites a seed link at once when nothing is animating', async () => {
    await expect(redirectSystemPath({ path: 'stack://seed/3-weeks', initial: false })).resolves.toMatch(/^\/\?seed=3-weeks&at=\d+$/);
  });

  it('holds a lookup link until the transition ends, then applies it once', async () => {
    transitionStarted('a');
    const settled = jest.fn();
    const link = redirectSystemPath({ path: 'stack://lookup/0748927055726', initial: false }).then(settled);
    await flush();
    expect(settled).not.toHaveBeenCalled();
    transitionEnded('a');
    await link;
    expect(settled).toHaveBeenCalledTimes(1);
    expect(settled.mock.calls[0][0]).toMatch(/^\/scan\?code=0748927055726&at=\d+$/);
  });

  // A link must not ask for a screen the drawn gate hides: the router would open it and the gate
  // would swap it out mid-fade (on device, stack://dev/fresh over Welcome pushed Home, which the
  // gate replaced with a second Welcome, and iOS warned).
  it.each([
    ['welcome', 'stack://dev/fresh', '/welcome'],
    ['paywall', 'stack://dev/ended', '/paywall'],
    ['open', 'stack://dev/cancel', '/'],
    ['welcome', 'stack://seed/3-weeks', '/welcome'],
    ['paywall', 'stack://lookup/0748927055726', '/paywall'],
  ] as const)('with the stack drawn for %s, sends %s to %s', async (gate, link, to) => {
    setDrawnGate(gate);
    await expect(redirectSystemPath({ path: link, initial: false })).resolves.toBe(to);
  });

  it('picks the screen from the gate drawn when the link runs, not when it arrives', async () => {
    setDrawnGate('open');
    transitionStarted('a');
    const link = redirectSystemPath({ path: 'stack://dev/fresh', initial: false });
    await flush();
    setDrawnGate('welcome');
    transitionEnded('a');
    await expect(link).resolves.toBe('/welcome');
  });

  it('leaves other links alone without waiting', async () => {
    transitionStarted('a');
    await expect(redirectSystemPath({ path: '/profile', initial: false })).resolves.toBe('/profile');
  });
});

describe('settling after a navigation', () => {
  const track = () => {
    const done = jest.fn();
    void settleAfterNavigation().then(done);
    return done;
  };

  it('resolves after SETTLE_MS when no transition is reported', async () => {
    jest.useFakeTimers();
    const done = track();
    jest.advanceTimersByTime(SETTLE_MS - 1);
    await flush();
    expect(done).not.toHaveBeenCalled();
    jest.advanceTimersByTime(1);
    await flush();
    expect(done).toHaveBeenCalledTimes(1);
  });

  it('stays pending until a transition reported within SETTLE_MS has ended', async () => {
    jest.useFakeTimers();
    const done = track();
    jest.advanceTimersByTime(SETTLE_MS - 1);
    transitionStarted('next');
    jest.advanceTimersByTime(SETTLE_MS);
    await flush();
    expect(done).not.toHaveBeenCalled();
    transitionEnded('next');
    jest.advanceTimersByTime(END_TAIL_MS);
    await flush();
    expect(done).toHaveBeenCalledTimes(1);
  });

  it('does not resolve while another transition runs', async () => {
    jest.useFakeTimers();
    transitionStarted('other');
    const done = track();
    jest.advanceTimersByTime(SETTLE_MS);
    await flush();
    expect(done).not.toHaveBeenCalled();
    transitionEnded('other');
    jest.advanceTimersByTime(END_TAIL_MS);
    await flush();
    expect(done).toHaveBeenCalledTimes(1);
  });

  it('restarts the settle window when a second one starts inside the first', async () => {
    jest.useFakeTimers();
    const probe = jest.fn();
    await whenIdle(() => {});
    jest.advanceTimersByTime(300);
    void settleAfterNavigation();
    void whenIdle(probe);
    jest.advanceTimersByTime(SETTLE_MS - 1);
    await flush();
    expect(probe).not.toHaveBeenCalled();
    jest.advanceTimersByTime(1);
    await flush();
    expect(probe).toHaveBeenCalledTimes(1);
  });
});
