/**
 * Building your stack's timing (onboarding board 12): one progress value runs from 0 to 1 over
 * BUILD_MS, and every row's circle, the bar and the percentage are read from it, so the circles
 * fill one after another in step with the bar and the last one is full exactly at 100%.
 *
 * The circles and the bar are drawn on the UI thread straight from the value, so they move at
 * the display's frame rate even while JavaScript is busy; the percentage and the rows' ticks and
 * words follow it on the JavaScript thread.
 */

/** How long the bar takes to fill. */
export const BUILD_MS = 3000;
/**
 * When the build starts if the screen reports no end to its fade in: a little longer than the
 * stack's fade, so the first circle still fills where it can be seen.
 */
export const START_FALLBACK_MS = 600;
/** How long the full bar stays before the plan shows: long enough to see every row ticked. */
export const HOLD_MS = 600;
/** With Reduce Motion everything is full at once; this long to read it before the plan shows. */
export const STILL_MS = 1400;

export type RowState = 'done' | 'now' | 'later';

/** The whole percentage shown for a progress value: 100 only once the bar is full. */
export function percentOf(progress: number): number {
  'worklet';
  return Math.min(100, Math.max(0, Math.floor(progress * 100 + 1e-9)));
}

/** How full row `i` of `n`'s circle is: each row fills its own share of the progress, in order. */
export function rowFill(i: number, n: number, progress: number): number {
  'worklet';
  return Math.min(1, Math.max(0, progress * n - i));
}

/**
 * Row `i` of `n` at a percentage: ticked once its circle is full, being worked on from when its
 * circle starts, and up next before that. Read from the whole percentage on screen, which never
 * runs ahead of the progress, so a row never ticks before its circle has filled.
 */
export function rowState(i: number, n: number, pct: number): RowState {
  if ((pct / 100) * n >= i + 1 - 1e-9) return 'done';
  // The whole percentage lags the progress by under 1%, so the row is worked on from the whole
  // percent its circle starts in: its circle is never filling while the row still says up next.
  return pct >= Math.floor((i * 100) / n + 1e-9) ? 'now' : 'later';
}
