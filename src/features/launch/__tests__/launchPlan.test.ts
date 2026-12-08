import fs from 'node:fs';
import path from 'node:path';
import { Children, Fragment, isValidElement, type ReactNode } from 'react';

import { MascotBody, MascotFaceArt, MascotLid, MascotShadow } from '../../../ui/Mascot';
import { colors } from '../../../ui/theme';
import {
  BOARD_CYCLE_MS,
  HANDOVER_MS,
  INTRO_MS,
  LID_LIFT,
  LID_TURN,
  MASCOT_WIDTH,
  SHAKE,
  SPLASH_SIZE,
  SPLASH_VIEWBOX,
  STILL_MS,
  STILL_WORD_MS,
  WORD_FADE,
  WORD_GAP,
  WORD_RISE,
  boardMs,
  handoverAt,
  launchMode,
  splashLayout,
  timeline,
  toSplashPoint,
  trackEndMs,
  type Track,
} from '../launchPlan';

const ROOT = path.resolve(__dirname, '../../../..');
// eslint-disable-next-line @typescript-eslint/no-require-imports
const script = require(path.join(ROOT, 'scripts/make-splash-icon.js')) as {
  MASCOT: string[];
  SPLASH_SIZE: number;
  MASCOT_WIDTH: number;
  viewBox: () => string;
};

describe('launchMode', () => {
  it('plays the intro once per cold launch, still with Reduce Motion, and never again', () => {
    expect(launchMode(false, false)).toBe('intro');
    expect(launchMode(false, true)).toBe('still');
    expect(launchMode(true, false)).toBe('skip');
    expect(launchMode(true, true)).toBe('skip');
  });
});

describe('the intro timing', () => {
  it('plays the board cycle at 50 ms a percent, so its motion runs 1.5 s', () => {
    expect(BOARD_CYCLE_MS).toBe(5000);
    expect(boardMs(1)).toBe(50);
    expect(INTRO_MS).toBe(1500);
  });

  it('pops the lid from 150 to 700 ms', () => {
    expect(timeline(LID_LIFT)).toEqual({
      from: 0,
      delay: 150,
      steps: [
        { to: -18, ms: 250 },
        { to: 2, ms: 200 },
        { to: 0, ms: 100 },
      ],
    });
    expect(timeline(LID_TURN).steps.map((s) => s.to)).toEqual([-8, 0, 0]);
    expect(timeline(LID_TURN).steps.map((s) => s.ms)).toEqual(timeline(LID_LIFT).steps.map((s) => s.ms));
  });

  it('shakes the body once, after the lid lands, from 700 to 1250 ms', () => {
    expect(timeline(SHAKE)).toEqual({
      from: 0,
      delay: 700,
      steps: [
        { to: -8, ms: 150 },
        { to: 7, ms: 150 },
        { to: -3, ms: 150 },
        { to: 0, ms: 100 },
      ],
    });
    expect(boardMs(SHAKE.keys[0].at)).toBe(trackEndMs(LID_LIFT));
  });

  it('slides the wordmark up 16 pt as it fades in, from 1200 to 1500 ms', () => {
    expect(timeline(WORD_RISE)).toEqual({ from: 16, delay: 1200, steps: [{ to: 0, ms: 300 }] });
    expect(timeline(WORD_FADE)).toEqual({ from: 0, delay: 1200, steps: [{ to: 1, ms: 300 }] });
  });

  it('starts every track at rest or hidden, ends it at rest, and runs it inside the intro', () => {
    const tracks: Track[] = [LID_LIFT, LID_TURN, SHAKE, WORD_RISE, WORD_FADE];
    for (const track of tracks) {
      const { delay, steps } = timeline(track);
      expect(delay + steps.reduce((sum, s) => sum + s.ms, 0)).toBe(trackEndMs(track));
      expect(steps.every((s) => s.ms > 0)).toBe(true);
      expect(trackEndMs(track)).toBeLessThanOrEqual(INTRO_MS);
    }
    expect(timeline(LID_LIFT).steps.at(-1)?.to).toBe(0);
    expect(timeline(SHAKE).steps.at(-1)?.to).toBe(0);
    expect(timeline(WORD_FADE).steps.at(-1)?.to).toBe(1);
  });

  it('hands over after the intro, sooner with Reduce Motion, at once when it has played', () => {
    expect(handoverAt('intro')).toBe(1500);
    expect(handoverAt('still')).toBe(STILL_MS);
    expect(STILL_WORD_MS).toBeLessThan(STILL_MS);
    expect(STILL_MS).toBeLessThan(INTRO_MS);
    expect(handoverAt('skip')).toBe(0);
    expect(HANDOVER_MS).toBeLessThanOrEqual(200);
  });
});

describe('the splash frame', () => {
  it('centres the splash square in the window, as the launch storyboard does', () => {
    // iPhone 17: 402 by 874.
    expect(splashLayout({ width: 402, height: 874 })).toEqual({ left: 128, top: 364, size: 146, wordTop: 536 });
    // iPhone SE: 375 by 667.
    expect(splashLayout({ width: 375, height: 667 })).toEqual({ left: 114.5, top: 260.5, size: 146, wordTop: 432.5 });
    expect(WORD_GAP).toBe(26);
  });

  it('draws the mascot 120 pt wide, centred in the square', () => {
    expect(MASCOT_WIDTH).toBe(120);
    const topLeft = toSplashPoint(0, 0);
    const bottomRight = toSplashPoint(140, 170);
    expect(bottomRight.x - topLeft.x).toBeCloseTo(120, 10);
    expect(bottomRight.y - topLeft.y).toBeCloseTo((120 * 170) / 140, 10);
    expect(toSplashPoint(70, 85).x).toBeCloseTo(SPLASH_SIZE / 2, 10);
    expect(toSplashPoint(70, 85).y).toBeCloseTo(SPLASH_SIZE / 2, 10);
    expect(SPLASH_VIEWBOX.side * (MASCOT_WIDTH / 140)).toBeCloseTo(SPLASH_SIZE, 10);
  });

  it('matches the splash config and image', () => {
    const app = JSON.parse(fs.readFileSync(path.join(ROOT, 'app.json'), 'utf8'));
    const splash = app.expo.plugins.find((p: unknown) => Array.isArray(p) && p[0] === 'expo-splash-screen')[1];
    expect(splash).toMatchObject({ image: './assets/splash-icon.png', imageWidth: SPLASH_SIZE, backgroundColor: colors.background });

    // A PNG's width and height sit at bytes 16 to 23. Drawn at 3x, so 3x phones need no resampling.
    const png = fs.readFileSync(path.join(ROOT, 'assets/splash-icon.png'));
    expect([png.readUInt32BE(16), png.readUInt32BE(20)]).toEqual([SPLASH_SIZE * 3, SPLASH_SIZE * 3]);

    expect(script.SPLASH_SIZE).toBe(SPLASH_SIZE);
    expect(script.MASCOT_WIDTH).toBe(MASCOT_WIDTH);
    expect(script.viewBox().split(' ').map(Number)).toEqual([SPLASH_VIEWBOX.x, SPLASH_VIEWBOX.y, SPLASH_VIEWBOX.side, SPLASH_VIEWBOX.side]);
  });

  it('draws the splash from the same shapes and colors as the mascot', () => {
    // The mascot's parts are plain function components, so calling them gives what they draw.
    const drawn = [MascotShadow(), MascotLid({ color: colors.good }), MascotBody(), MascotFaceArt({ face: 'default' })].flatMap(shapesOf);
    expect(drawn).toHaveLength(script.MASCOT.length);
    script.MASCOT.forEach((tag, i) => {
      const [, name, attrs] = /^<(\w+) (.*?)\/>$/.exec(tag) ?? [];
      expect(drawn[i].name.toLowerCase()).toBe(name);
      for (const [, key, value] of attrs.matchAll(/([\w-]+)="([^"]*)"/g)) {
        const prop = key.replace(/-(\w)/g, (_, c: string) => c.toUpperCase());
        expect(String(drawn[i].props[prop])).toBe(value);
      }
    });
  });
});

type Shape = { name: string; props: Record<string, unknown> };

/** The drawn shapes in a React element tree, in order, looking through fragments. */
function shapesOf(node: ReactNode): Shape[] {
  if (!isValidElement(node)) return [];
  const { children, ...props } = node.props as { children?: ReactNode } & Record<string, unknown>;
  if (node.type === Fragment) return Children.toArray(children).flatMap(shapesOf);
  const type = node.type as { displayName?: string; name?: string; prototype?: { isReactComponent?: unknown } };
  // A plain function component (the face art) is not a shape itself; what it returns is.
  if (typeof node.type === 'function' && !type.prototype?.isReactComponent) {
    return shapesOf((node.type as (p: unknown) => ReactNode)(node.props));
  }
  return [{ name: type.displayName ?? type.name ?? '', props }];
}
