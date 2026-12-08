/**
 * The one place programmatic navigation waits for the native stack.
 * react-native-screens reports a transition's progress through native-driven animated values;
 * navigating in the middle of one leaves those values without listeners (iOS logs
 * "Sending `onAnimatedValueUpdate` with no listeners registered") and can swallow the next tap.
 * So deep links, the scanner's push after a lookup and anything else that navigates from an effect
 * or callback goes through whenIdle(), which runs it once, after the running transitions end,
 * in the order it was asked.
 */

/** A transition that never reports its end (its screen was removed) is forgotten after this long. */
export const TRANSITION_TIMEOUT_MS = 1500;

const running = new Map<string, ReturnType<typeof setTimeout>>();
let waiters: (() => void)[] = [];
let tail: Promise<unknown> = Promise.resolve();

function release(): void {
  if (running.size > 0) return;
  const ready = waiters;
  waiters = [];
  for (const resolve of ready) resolve();
}

/** `key` is the screen's route key, so a repeated start for one screen is never counted twice. */
export function transitionStarted(key: string = 'unknown'): void {
  const old = running.get(key);
  if (old) clearTimeout(old);
  running.set(
    key,
    setTimeout(() => transitionEnded(key), TRANSITION_TIMEOUT_MS),
  );
}

export function transitionEnded(key: string = 'unknown'): void {
  const timer = running.get(key);
  if (timer) clearTimeout(timer);
  running.delete(key);
  release();
}

function idle(): Promise<void> {
  if (running.size === 0) return Promise.resolve();
  return new Promise((resolve) => waiters.push(resolve));
}

/** Runs `action` once no transition is running. Requests run one after another, in order. */
export function whenIdle<T>(action: () => T): Promise<T> {
  const run = tail.then(idle).then(action);
  tail = run.catch(() => {});
  return run;
}

/** For tests: forget every running transition and waiter. */
export function resetTransitions(): void {
  for (const timer of running.values()) clearTimeout(timer);
  running.clear();
  waiters = [];
  tail = Promise.resolve();
}
