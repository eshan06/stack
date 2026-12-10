/**
 * The one place navigation waits for the native stack.
 * react-native-screens reports a transition's progress through native-driven animated values,
 * and iOS logs "Sending `onAnimatedValueUpdate` with no listeners registered" (in a development
 * build its banner takes the next tap) when one arrives after its listeners are gone. Two things
 * remove them mid-fade:
 * - A screen removed while its fade runs. So every navigation (src/ui/nav.tsx), every gate change
 *   (src/ui/RootStack.tsx) and every deep link goes through whenIdle(), which runs it once, after
 *   the running transitions end (and END_TAIL_MS more), in the order it was asked.
 * - A screen re-rendered while its fade runs, which rebuilds its animated props and refs. The
 *   patches in patches/ (react-native-screens, expo-router) keep those identical across renders.
 */

/** A transition that never reports its end (its screen was removed) is forgotten after this long. */
export const TRANSITION_TIMEOUT_MS = 1500;
/**
 * The native stack reports a transition a frame or more after the navigation that starts it. So
 * after each action the next one waits this long for that report, and once it comes, for the
 * transition's end: a purchase that opens the reminder ask and then opens the gate must not change
 * the stack in the middle of the fade it just started.
 */
export const SETTLE_MS = 500;
const SETTLING = '(settling)';
/**
 * iOS reports a fade's end before its last progress update: react-native-screens' viewDidAppear
 * sends the appear event (`transitionEnd`) and then progress 1.0. A redraw run on `transitionEnd`
 * itself can race that update and warn, so the app stays busy this long after a transition ends.
 */
export const END_TAIL_MS = 150;
const ENDING = '(ending)';

const running = new Map<string, ReturnType<typeof setTimeout>>();
let waiters: (() => void)[] = [];
let tail: Promise<unknown> = Promise.resolve();

function release(): void {
  if (running.size > 0) return;
  const ready = waiters;
  waiters = [];
  for (const resolve of ready) resolve();
}

/** Starts the settle window, replacing a pending one so its older timer cannot end the new window early. */
function startSettling(): void {
  const old = running.get(SETTLING);
  if (old) clearTimeout(old);
  running.set(
    SETTLING,
    setTimeout(() => transitionEnded(SETTLING), SETTLE_MS),
  );
}

/** `key` is the screen's route key, so a repeated start for one screen is never counted twice. */
export function transitionStarted(key: string = 'unknown'): void {
  const settling = running.get(SETTLING);
  if (settling) {
    clearTimeout(settling);
    running.delete(SETTLING);
  }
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
  if (key !== SETTLING && key !== ENDING) startEnding();
  release();
}

/** Starts the tail after a transition's end, replacing a pending one so the last end counts. */
function startEnding(): void {
  const old = running.get(ENDING);
  if (old) clearTimeout(old);
  running.set(
    ENDING,
    setTimeout(() => transitionEnded(ENDING), END_TAIL_MS),
  );
}

/**
 * Resolves once the app is active, so nothing navigates under a system sheet such as the App
 * Store's purchase confirmation: a transition started there can be cut short as the sheet goes,
 * which also swallows the next tap. The app installs the real wait (src/data/appActive.ts); core
 * stays free of React Native.
 */
let untilActive: () => Promise<void> = () => Promise.resolve();

export function waitForActiveWith(wait: () => Promise<void>): void {
  untilActive = wait;
}

function idle(): Promise<void> {
  if (running.size === 0) return Promise.resolve();
  return new Promise((resolve) => waiters.push(resolve));
}

/**
 * Runs `action` once the app is active and no transition is running. Requests run one after another, in order, each
 * after the transition the one before it started (or SETTLE_MS, if it started none).
 */
export function whenIdle<T>(action: () => T): Promise<T> {
  const run = tail
    .then(() => untilActive())
    .then(idle)
    .then(action)
    .finally(() => {
      startSettling();
    });
  tail = run.catch(() => {});
  return run;
}

/**
 * Resolves once the navigation that just happened has settled: a transition reported within
 * SETTLE_MS has ended, or SETTLE_MS has passed with none reported. For the dev-only ready probe
 * (src/ui/ReadyProbe.tsx), which tells the end-to-end flows when a screen takes touches.
 */
export function settleAfterNavigation(): Promise<void> {
  startSettling();
  return idle();
}

/** For tests: forget every running transition and waiter. */
export function resetTransitions(): void {
  for (const timer of running.values()) clearTimeout(timer);
  running.clear();
  waiters = [];
  tail = Promise.resolve();
  untilActive = () => Promise.resolve();
}
