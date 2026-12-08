import { redirectSystemPath } from '../../app/+native-intent';
import { resetTransitions, transitionEnded, transitionStarted, whenTransitionsEnd } from '../transitions';

afterEach(() => {
  resetTransitions();
  jest.useRealTimers();
});

describe('links during a screen transition', () => {
  it('applies a link at once when nothing is animating', async () => {
    await expect(redirectSystemPath({ path: 'stack://seed/3-weeks', initial: false })).resolves.toMatch(/^\/\?seed=3-weeks&at=\d+$/);
  });

  it('holds a lookup link until the transition ends, then applies it exactly once', async () => {
    transitionStarted();
    const settled = jest.fn();
    const link = redirectSystemPath({ path: 'stack://lookup/0748927055726', initial: false }).then(settled);
    await Promise.resolve();
    await Promise.resolve();
    expect(settled).not.toHaveBeenCalled();
    transitionEnded();
    await link;
    expect(settled).toHaveBeenCalledTimes(1);
    expect(settled.mock.calls[0][0]).toMatch(/^\/scan\?code=0748927055726&at=\d+$/);
  });

  it('waits for every overlapping transition', async () => {
    transitionStarted();
    transitionStarted();
    const done = jest.fn();
    void whenTransitionsEnd().then(done);
    transitionEnded();
    await Promise.resolve();
    expect(done).not.toHaveBeenCalled();
    transitionEnded();
    await Promise.resolve();
    expect(done).toHaveBeenCalledTimes(1);
  });

  it('does not hold a link forever when a transition never ends', async () => {
    jest.useFakeTimers();
    transitionStarted();
    const done = jest.fn();
    void whenTransitionsEnd(500).then(done);
    jest.advanceTimersByTime(499);
    await Promise.resolve();
    expect(done).not.toHaveBeenCalled();
    jest.advanceTimersByTime(1);
    await Promise.resolve();
    expect(done).toHaveBeenCalledTimes(1);
  });

  it('leaves other links alone without waiting', async () => {
    transitionStarted();
    await expect(redirectSystemPath({ path: '/profile', initial: false })).resolves.toBe('/profile');
  });
});
