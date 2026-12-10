import { colors, tintOver, type, unboundedFigures, UNBOUNDED_NATURAL } from '../theme';

// Public behavior: a big score's figures are never cut off at the top, and its layout keeps the
// size the design gives it; a tinted fill over scrolling content is solid.

describe('big figures', () => {
  it('give the glyphs the font’s whole height, so the tops of round figures are not cut', () => {
    const s = unboundedFigures(52, 52, -2.08);
    expect(s.lineHeight).toBeGreaterThanOrEqual(52 * UNBOUNDED_NATURAL);
  });

  it('keep the box the design sizes: the extra height comes back off as negative margins', () => {
    for (const [size, line] of [
      [52, 52],
      [56, 56],
      [84, 84],
    ]) {
      const s = unboundedFigures(size, line, 0);
      const box = (s.lineHeight as number) + (s.marginTop as number) + (s.marginBottom as number);
      expect(box).toBeCloseTo(line, 1);
      // Centred, as CSS centres the glyphs in the line.
      expect(s.marginTop).toBeCloseTo(s.marginBottom as number, 5);
    }
  });

  it('adds the design’s own space above and below', () => {
    const s = unboundedFigures(56, 56, -2.24, { above: 23, below: 4 });
    const plain = unboundedFigures(56, 56, -2.24);
    expect((s.marginTop as number) - (plain.marginTop as number)).toBeCloseTo(23);
    expect((s.marginBottom as number) - (plain.marginBottom as number)).toBeCloseTo(4);
  });

  it('sets the result screens’ score 4 below its label, at the design’s 84 line', () => {
    const box = (type.score.lineHeight as number) + (type.score.marginTop as number) + (type.score.marginBottom as number);
    expect(box).toBeCloseTo(84 + 4, 1);
    expect(type.score.lineHeight).toBeGreaterThanOrEqual(84 * UNBOUNDED_NATURAL);
  });

  it('leaves a line already taller than the font as it is', () => {
    const s = unboundedFigures(20, 40, 0);
    expect(s.lineHeight).toBe(40);
    expect(s.marginTop).toBe(0);
    expect(s.marginBottom).toBe(0);
  });
});

describe('tintOver', () => {
  it('is the solid colour a tint shows over what is under it', () => {
    expect(tintOver('#FFFFFF', 0.5, '#000000')).toBe('#808080');
    expect(tintOver(colors.good, 1, colors.background)).toBe(colors.good.toUpperCase());
    expect(tintOver(colors.good, 0, colors.background)).toBe(colors.background.toUpperCase());
    expect(tintOver(colors.good, 0.2, colors.background)).toMatch(/^#[0-9A-F]{6}$/);
  });
});
