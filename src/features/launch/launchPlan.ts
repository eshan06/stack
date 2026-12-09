/**
 * The launch intro's plan (approved M6 boards 14b and 14c): what plays, when, and where, kept free
 * of React Native so it can be tested on its own.
 *
 * Board 14b loops a 5 s cycle and all of its motion sits in the first 30 % of it (the lid pops,
 * the body gives one shake, the wordmark slides up); the rest of the cycle holds still. In the app
 * that motion plays once, so 1 % of the board's cycle is 50 ms and the intro runs 1.5 s.
 */

/** What the launch shows: the intro, the Reduce Motion still (14c), or nothing (it has played). */
export type LaunchMode = 'intro' | 'still' | 'skip';

/** Once per cold launch; with Reduce Motion on, nothing moves. */
export function launchMode(played: boolean, reduceMotion: boolean): LaunchMode {
  if (played) return 'skip';
  return reduceMotion ? 'still' : 'intro';
}

/** ms, the board's 5 s cycle. */
export const BOARD_CYCLE_MS = 5000;

/** ms from the start for a point on the board's cycle, in percent. */
export const boardMs = (percent: number) => (percent * BOARD_CYCLE_MS) / 100;

/** A keyframe as the board's CSS writes it: where on the cycle, in percent, and the value there. */
export type Keyframe = { at: number; value: number };

/** CSS cubic-bezier control points. */
export type Bezier = readonly [number, number, number, number];

export type Track = { keys: readonly Keyframe[]; easing: Bezier };

// The board's keyframes (design-src/m6_screens.py, LAUNCH_MOTION). Lengths are SVG units for the
// mascot (CSS lengths on SVG elements are user units) and pt for the wordmark; angles are degrees.
// Each track starts at rest and runs until its last keyframe, then holds.
const LID_EASE: Bezier = [0.3, 1.5, 0.5, 1];
/** CSS ease-in-out. */
const SHAKE_EASE: Bezier = [0.42, 0, 0.58, 1];
const WORD_EASE: Bezier = [0.2, 0.7, 0.2, 1];

/** The lid pops: up and tipped back, a small drop past rest, then rest. */
export const LID_LIFT: Track = {
  keys: [
    { at: 3, value: 0 },
    { at: 8, value: -18 },
    { at: 12, value: 2 },
    { at: 14, value: 0 },
  ],
  easing: LID_EASE,
};
export const LID_TURN: Track = {
  keys: [
    { at: 3, value: 0 },
    { at: 8, value: -8 },
    { at: 12, value: 0 },
    { at: 14, value: 0 },
  ],
  easing: LID_EASE,
};
/** One shake of the body, on the middle of its base. */
export const SHAKE: Track = {
  keys: [
    { at: 14, value: 0 },
    { at: 17, value: -8 },
    { at: 20, value: 7 },
    { at: 23, value: -3 },
    { at: 25, value: 0 },
  ],
  easing: SHAKE_EASE,
};
/** The wordmark slides up 16 pt as it fades in. */
export const WORD_RISE: Track = {
  keys: [
    { at: 24, value: 16 },
    { at: 30, value: 0 },
  ],
  easing: WORD_EASE,
};
export const WORD_FADE: Track = {
  keys: [
    { at: 24, value: 0 },
    { at: 30, value: 1 },
  ],
  easing: WORD_EASE,
};

/** A track as an animation runs it: start at `from`, wait `delay` ms, then each step in turn. */
export type Timeline = { from: number; delay: number; steps: { to: number; ms: number }[] };

export function timeline(track: Track): Timeline {
  const [first, ...rest] = track.keys;
  let at = first.at;
  const steps = rest.map((key) => {
    const ms = boardMs(key.at) - boardMs(at);
    at = key.at;
    return { to: key.value, ms };
  });
  return { from: first.value, delay: boardMs(first.at), steps };
}

/** ms when a track comes to rest. */
export function trackEndMs(track: Track): number {
  return boardMs(track.keys[track.keys.length - 1].at);
}

/** ms, the intro: the last track (the wordmark) comes to rest at 30 % of the board's cycle. */
export const INTRO_MS = Math.max(...[LID_LIFT, LID_TURN, SHAKE, WORD_RISE, WORD_FADE].map(trackEndMs));
/** ms, Reduce Motion: the still frame holds, then the wordmark appears, no fade, no slide. */
export const STILL_WORD_MS = 400;
export const STILL_MS = 1000;
/** ms, the overlay's fade into the screen under it; it takes no touches while it fades. */
export const HANDOVER_MS = 200;

/** ms when the overlay starts to hand over to the screen under it. */
export function handoverAt(mode: LaunchMode): number {
  if (mode === 'intro') return INTRO_MS;
  if (mode === 'still') return STILL_MS;
  return 0;
}

/**
 * Where the native splash draws the mascot, so the intro starts on that very frame.
 *
 * expo-splash-screen's launch storyboard pins the image view to the middle of the screen with
 * only centerX and centerY constraints, so the view takes the image's own size: an `imageWidth`
 * square (app.json). assets/splash-icon.png (scripts/make-splash-icon.js) is that square with the
 * mascot drawn 120 pt wide (the board's width) and centred in it, on the square view box below.
 */
/** pt, the splash image square; app.json's expo-splash-screen imageWidth. */
export const SPLASH_SIZE = 146;
/** pt, the mascot's width on board 14b. */
export const MASCOT_WIDTH = 120;
/** pt per SVG unit (the mascot is 140 by 170 units). */
export const UNIT = MASCOT_WIDTH / 140;
const SIDE_UNITS = SPLASH_SIZE / UNIT;
/** The splash square in the mascot's SVG units, centred on its 140 by 170 view box. */
export const SPLASH_VIEWBOX = { x: 70 - SIDE_UNITS / 2, y: 85 - SIDE_UNITS / 2, side: SIDE_UNITS } as const;
/** pt, from the bottom of the mascot's 146 pt box (as the board draws it) to the wordmark's line. */
export const WORD_GAP = 26;

/** A point in the mascot's SVG units, in pt inside the splash square. */
export function toSplashPoint(x: number, y: number): { x: number; y: number } {
  return { x: (x - SPLASH_VIEWBOX.x) * UNIT, y: (y - SPLASH_VIEWBOX.y) * UNIT };
}

/** The splash square and the wordmark's top, in window pt. */
export function splashLayout(window: { width: number; height: number }) {
  const left = (window.width - SPLASH_SIZE) / 2;
  const top = (window.height - SPLASH_SIZE) / 2;
  return { left, top, size: SPLASH_SIZE, wordTop: top + SPLASH_SIZE + WORD_GAP };
}
