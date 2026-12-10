import { BUILD_MS, percentOf, rowFill, rowState } from '../building';

// Public behavior: on Building your stack, each row's circle fills all the way round in turn,
// in step with the bar, and a row ticks only once its circle is full; 100% shows only at the end.

const FRAME_MS = 1000 / 60;

/** Progress at every 60 fps frame of the build, then exactly the end. */
function frames(): number[] {
  const out: number[] = [];
  for (let t = 0; t < BUILD_MS; t += FRAME_MS) out.push(t / BUILD_MS);
  out.push(1);
  return out;
}

describe('Building your stack', () => {
  it.each([2, 4, 6])('fills each of %i circles from empty to full, one after another', (n) => {
    for (let i = 0; i < n; i++) {
      expect(rowFill(i, n, i / n)).toBe(0);
      expect(rowFill(i, n, (i + 0.25) / n)).toBeCloseTo(0.25);
      expect(rowFill(i, n, (i + 0.5) / n)).toBeCloseTo(0.5);
      expect(rowFill(i, n, (i + 1) / n)).toBeCloseTo(1);
      // The next circle has not started while this one fills.
      if (i + 1 < n) expect(rowFill(i + 1, n, (i + 0.99) / n)).toBe(0);
    }
  });

  it('moves every circle in small, steady steps at 60 fps, never jumping', () => {
    const n = 6;
    const most = (FRAME_MS / BUILD_MS) * n + 1e-9;
    const all = frames();
    for (let i = 0; i < n; i++) {
      for (let f = 1; f < all.length; f++) {
        const step = rowFill(i, n, all[f]) - rowFill(i, n, all[f - 1]);
        expect(step).toBeGreaterThanOrEqual(0);
        expect(step).toBeLessThanOrEqual(most);
      }
    }
  });

  it('ticks a row only once its circle is full, and works on it while it fills', () => {
    const n = 6;
    for (const p of frames()) {
      const pct = percentOf(p);
      for (let i = 0; i < n; i++) {
        const state = rowState(i, n, pct);
        if (state === 'done') expect(rowFill(i, n, p)).toBeCloseTo(1, 9);
        if (rowFill(i, n, p) > 0 && rowFill(i, n, p) < 1) expect(state).not.toBe('later');
      }
    }
    expect(rowState(0, n, 0)).toBe('now');
    expect(rowState(1, n, 0)).toBe('later');
  });

  it('shows 100% and ticks the last row only when the bar is full', () => {
    expect(percentOf(0)).toBe(0);
    expect(percentOf(0.999)).toBe(99);
    expect(percentOf(1)).toBe(100);
    expect(rowState(5, 6, 99)).toBe('now');
    expect(rowState(5, 6, 100)).toBe('done');
    expect([0, 1, 2, 3, 4, 5].map((i) => rowState(i, 6, 100))).toEqual(Array(6).fill('done'));
  });
});
