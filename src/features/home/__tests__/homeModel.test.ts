import type { Progress, WeekPoint } from '../../../core/progress';
import { averageOf, EMPTY_AVERAGE } from '../../../core/stack';
import { colors } from '../../../ui/theme';
import { countLabel, moodFor, SCORE_FADE, sparkEndsThisWeek, sparkPoints, sparkValues, stackCardSpoken, START_FADE, weekDelta, weekDeltaSpoken, weekTarget } from '../homeModel';

/** A week whose products all score `clean`, `n` of them; n 0 is a week with no scans. */
function week(clean: number, n: number, i: number): WeekPoint {
  const average = n === 0 ? EMPTY_AVERAGE : averageOf(Array.from({ length: n }, () => ({ clean, gains: null })));
  return { start: `2026-10-${String(i + 1).padStart(2, '0')}`, current: false, products: [], average, stack: EMPTY_AVERAGE };
}

function progress(...weeks: [clean: number, n: number][]): Progress {
  return { weeks: weeks.map(([c, n], i) => week(c, n, i)), ticks: [] };
}

describe('moodFor', () => {
  it('answers each band with its own face and one word', () => {
    expect(moodFor(null)).toEqual({ face: 'down', pose: 'lean', word: 'Waiting.' });
    expect(moodFor(78)).toEqual({ face: 'skeptical', pose: 'tilt', word: 'Almost.' });
    expect(moodFor(50).word).toBe('Almost.');
    expect(moodFor(80)).toEqual({ face: 'huh', pose: 'lean', word: 'Fine.' });
    expect(moodFor(49)).toEqual({ face: 'flat', pose: 'none', word: 'Nope.' });
  });

  it('never smiles: every word is one word and a full stop', () => {
    for (const s of [null, 0, 49, 50, 79, 80, 100]) expect(moodFor(s).word).toMatch(/^[A-Z][a-z]+\.$/);
  });
});

describe('weekDelta', () => {
  it('says the change when both weeks are full', () => {
    expect(weekDelta(progress([74, 5], [77, 8]))).toEqual({ text: '+3 on last week', tone: 'up' });
    expect(weekDelta(progress([80, 3], [76, 4]))).toEqual({ text: '−4 on last week', tone: 'down' });
    expect(weekDelta(progress([80, 3], [80, 3]))).toEqual({ text: 'Level with last week', tone: 'muted' });
  });

  it('says why there is no change, never a drop from a thin week', () => {
    expect(weekDelta(progress([84, 4]))).toEqual({ text: 'First week', tone: 'muted' });
    expect(weekDelta(progress([90, 5], [0, 0], [84, 4]))).toEqual({ text: 'No scans last week', tone: 'muted' });
    expect(weekDelta(progress([90, 2], [60, 4]))).toEqual({ text: 'Too few to compare', tone: 'muted' });
    expect(weekDelta(progress([90, 5], [60, 2]))).toEqual({ text: 'Too few to compare', tone: 'muted' });
  });

  it('speaks the change for the week card, or nothing', () => {
    expect(weekDeltaSpoken(progress([74, 5], [77, 8]))).toBe(', up 3 on last week');
    expect(weekDeltaSpoken(progress([80, 3], [76, 4]))).toBe(', down 4 on last week');
    expect(weekDeltaSpoken(progress([80, 3], [80, 3]))).toBe(', level with last week');
    expect(weekDeltaSpoken(progress([84, 4]))).toBe('');
  });
});

describe('the sparkline', () => {
  it('takes the last eight weeks that have a Clean score, skipping empty weeks', () => {
    const p = progress([60, 3], [61, 3], [0, 0], [62, 3], [63, 3], [64, 3], [65, 3], [66, 3], [67, 3], [68, 3], [0, 0]);
    expect(sparkValues(p)).toEqual([61, 62, 63, 64, 65, 66, 67, 68]);
  });

  it('highlights the last point only when this week has a Clean score', () => {
    expect(sparkEndsThisWeek(progress([60, 3], [62, 3]))).toBe(true);
    expect(sparkEndsThisWeek(progress([60, 3], [62, 3], [0, 0]))).toBe(false);
    expect(sparkEndsThisWeek(progress())).toBe(false);
  });

  it('places points as the board does: 4 px in, 2 points of headroom', () => {
    const pts = sparkPoints([70, 74, 72], 96, 34);
    expect(pts).toEqual([
      { x: 4, y: 23.5 },
      { x: 48, y: 10.5 },
      { x: 92, y: 17 },
    ]);
  });

  it('keeps a flat run in the middle and draws nothing for one week', () => {
    expect(sparkPoints([80, 80], 96, 34).map((p) => p.y)).toEqual([17, 17]);
    expect(sparkPoints([80], 96, 34)).toEqual([]);
    expect(sparkPoints([], 96, 34)).toEqual([]);
  });
});

describe('the score card fade', () => {
  // WCAG relative luminance and contrast.
  const channel = (v: number) => {
    const c = v / 255;
    return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  };
  const rgb = (hex: string) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));
  const lum = ([r, g, b]: number[]) => 0.2126 * channel(r) + 0.7152 * channel(g) + 0.0722 * channel(b);
  const over = (top: string, alpha: number, base: string) => rgb(top).map((t, i) => t * alpha + rgb(base)[i] * (1 - alpha));
  const contrast = (a: number[], b: number[]) => {
    const [hi, lo] = [lum(a), lum(b)].sort((x, y) => y - x);
    return (hi + 0.05) / (lo + 0.05);
  };

  it('keeps the muted STACK SCORE label at 4.5:1 on every band', () => {
    // The label's line starts at the card's 18 px padding, where the fade is strongest under it.
    for (const band of [colors.good, colors.caution, colors.bad]) {
      const alpha = SCORE_FADE.alpha * (1 - 18 / SCORE_FADE.height);
      expect(contrast(rgb(colors.muted), over(band, alpha, colors.surface))).toBeGreaterThanOrEqual(4.5);
    }
    const startAlpha = START_FADE.alpha * (1 - 18 / (START_FADE.stop * 240));
    expect(contrast(rgb(colors.muted), over(colors.good, startAlpha, colors.surface))).toBeGreaterThanOrEqual(4.5);
  });
});

describe('countLabel', () => {
  it('is singular for one', () => {
    expect(countLabel(1, 'Week')).toBe('Week');
    expect(countLabel(0, 'Swap')).toBe('Swaps');
    expect(countLabel(116, 'Scan')).toBe('Scans');
  });
});

describe('weekTarget', () => {
  it('counts the labels read this week against the weekly target, and marks it met', () => {
    expect(weekTarget(0, 5)).toEqual({ count: '0 of 5', rest: 'labels', spoken: '0 of 5 labels read', reached: false });
    expect(weekTarget(5, 5)?.reached).toBe(true);
    expect(weekTarget(12, 10)).toMatchObject({ count: '12 of 10', reached: true });
  });

  it('counts alone for every label, and says nothing when no target was asked', () => {
    expect(weekTarget(0, 'all')).toEqual({ count: '0', rest: 'labels read', spoken: '0 labels read', reached: false });
    expect(weekTarget(1, 'all')).toMatchObject({ count: '1', rest: 'label read' });
    expect(weekTarget(3, null)).toBeNull();
  });
});

describe('stackCardSpoken', () => {
  it('says the score out of 100, the count and the line', () => {
    expect(stackCardSpoken(71, '6 products', 'One swap from great.')).toBe('Stack score 71 out of 100, 6 products. One swap from great.');
    expect(stackCardSpoken(90, 'average of 3 products', null)).toBe('Stack score 90 out of 100, average of 3 products.');
  });

  it('says plainly when nothing has a Clean score', () => {
    expect(stackCardSpoken(null, '2 products', null)).toBe('No Clean score yet, 2 products.');
  });
});
