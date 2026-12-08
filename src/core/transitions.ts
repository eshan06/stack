/**
 * Tracks the native stack's running screen transitions, so an incoming link can wait for them.
 * react-native-screens reports a transition's progress through native-driven animated values;
 * a link that navigates in the middle of one leaves those values without listeners (iOS logs
 * "Sending `onAnimatedValueUpdate` with no listeners registered") and can swallow the next tap.
 */

/** A transition that never reports its end must not hold a link forever. */
export const TRANSITION_TIMEOUT_MS = 1500;

let running = 0;
let waiters: (() => void)[] = [];

export function transitionStarted(): void {
  running += 1;
}

export function transitionEnded(): void {
  running = Math.max(0, running - 1);
  if (running > 0) return;
  const ready = waiters;
  waiters = [];
  for (const resolve of ready) resolve();
}

/** Resolves at once when no transition is running, else when the last one ends (or after the timeout). */
export function whenTransitionsEnd(timeoutMs: number = TRANSITION_TIMEOUT_MS): Promise<void> {
  if (running === 0) return Promise.resolve();
  return new Promise((resolve) => {
    const done = () => {
      clearTimeout(timer);
      waiters = waiters.filter((w) => w !== done);
      resolve();
    };
    const timer = setTimeout(done, timeoutMs);
    waiters.push(done);
  });
}

/** For tests: forget every running transition and waiter. */
export function resetTransitions(): void {
  running = 0;
  waiters = [];
}
