/**
 * The type scale's caps, measured: with each kind at the largest size its cap lets it reach, the
 * big numbers and headline words still fit the narrowest place they are set in on the smallest
 * phone, the iPhone SE (375 pt wide, 335 between the side margins). Widths come from the fonts'
 * own advance widths (src/ui/__testutils__/fontMetrics.ts), as iOS lays a line out before kerning.
 */
import { join } from 'path';

import { lineWidth, loadFont } from '../__testutils__/fontMetrics';
import { layout, MANROPE_NATURAL, maxFontScale, PILL_SLACK, pillBox, UNBOUNDED_NATURAL } from '../theme';

const unbounded = loadFont(require.resolve('@expo-google-fonts/unbounded/600SemiBold/Unbounded_600SemiBold.ttf'));
const manrope800 = loadFont(join(__dirname, '../../../assets/fonts/Manrope_800ExtraBold.ttf'));
const manrope600 = loadFont(join(__dirname, '../../../assets/fonts/Manrope_600SemiBold.ttf'));

const SE_CONTENT = 375 - layout.side * 2;

/** An Unbounded line at a style's size and letter spacing, grown by `scale`. */
const unboundedWidth = (text: string, size: number, spacing: number, scale: number) => lineWidth(unbounded, text, size * scale, spacing * scale);

describe('fontMetrics', () => {
  it('measures a known width: the result score "100" (Unbounded 600, 84 pt, -3.36 spacing) is 186.6 pt wide', () => {
    expect(lineWidth(unbounded, '100', 84, -3.36)).toBeCloseTo(186.6, 1);
  });
});

describe('a score never splits its digits', () => {
  // [where, size, letter spacing, the column it sits in on the iPhone SE]
  const places: [string, number, number, number][] = [
    ['Result and supplement result, centred', 84, -3.36, SE_CONTENT],
    // The card's 18 padding each side, and 84 kept clear of the mascot.
    ['Home stack score card', 60, -2.4, SE_CONTENT - 36 - 84],
    // The card's 18 padding each side, less the Gains column at its largest (about 120).
    ['Stack tab score card', 52, -2.08, SE_CONTENT - 36 - 120],
    ['Onboarding scan example', 52, -2.08, SE_CONTENT - 36],
    // Two head cards across, 10 apart, each with 14 padding.
    ['Progress head card', 40, -1.6, (SE_CONTENT - 10) / 2 - 28],
    ['History week average', 44, -1.76, SE_CONTENT - 28],
    // The check-in card's 16 padding each side; at the accessibility sizes its change chip wraps under.
    ['Progress check-in card', 40, -1.6, SE_CONTENT - 32],
  ];
  it.each(places)('%s: "100" at the score cap fits', (_where, size, spacing, column) => {
    expect(unboundedWidth('100', size, spacing, maxFontScale.score)).toBeLessThanOrEqual(column);
  });
});

describe('a headline word never breaks', () => {
  // The longest words set in Unbounded headlines, each with its style's size and spacing.
  const words: [string, number, number, 'display' | 'title'][] = [
    ['everything?', 24, -0.48, 'title'], // Delete everything?
    ['disclosures', 24, -0.48, 'title'], // Privacy, terms and disclosures
    ['Subscription', 24, -0.48, 'title'],
    ['problem', 24, -0.48, 'title'], // Report a problem
    ['product', 24, -0.48, 'title'], // Add a product
    ['labels.', 28, -0.56, 'display'], // I read labels. You lift.
  ];
  it.each(words)('"%s" at %i pt fits the iPhone SE at its cap', (word, size, spacing, kind) => {
    expect(unboundedWidth(word, size, spacing, maxFontScale[kind])).toBeLessThanOrEqual(SE_CONTENT);
  });
});

describe('the check-in card title keeps its two lines', () => {
  // "Your stack," then "a month on." in Unbounded 22: at the accessibility sizes the mascot sits above
  // the title, which takes the card's whole width inside its 16 padding.
  it.each(['Your stack,', 'a month on.'])('"%s" fits one line at the title cap', (line) => {
    expect(unboundedWidth(line, 22, -0.44, maxFontScale.title)).toBeLessThanOrEqual(SE_CONTENT - 32);
  });
});

describe('a tab label stays whole', () => {
  // Three tabs share the 266 pt bar: each is (266 - 2 * 6 - 2 * 4) / 3 wide.
  const tab = (266 - 12 - 8) / 3;
  it.each(['Home', 'Stack', 'Swaps'])('"%s" fits its tab at the tab cap', (label) => {
    expect(lineWidth(manrope800, label, 11 * maxFontScale.tab)).toBeLessThanOrEqual(tab);
  });
});

describe('natural line heights', () => {
  it('match the font files', () => {
    expect(manrope800.naturalLine).toBeCloseTo(MANROPE_NATURAL, 3);
    expect(manrope600.naturalLine).toBeCloseTo(MANROPE_NATURAL, 3);
    expect(unbounded.naturalLine).toBeCloseTo(UNBOUNDED_NATURAL, 3);
  });
});

describe('pillBox: a pill grows with large text but keeps its height at the default size', () => {
  const cases: [number, number, number][] = [];
  for (const height of [20, 22, 24, 28, 30, 32, 34, 36]) {
    for (const fontSize of [11, 12, 13, 14, 15]) {
      for (const border of [0, 1, 1.5]) cases.push([height, fontSize, border]);
    }
  }
  it.each(cases)('%i tall, %i pt text, %f border: the line, padding and border fit with room to spare, with the most padding that does', (height, fontSize, border) => {
    // The room the line may take: the height, less the slack for iOS rounding text up to whole pixels.
    const room = height - PILL_SLACK;
    const line = fontSize * MANROPE_NATURAL;
    const box = pillBox(height, { fontSize }, border);
    expect(box.minHeight).toBe(height);
    if (line + 2 * border > room) {
      expect(box.paddingVertical).toBe(0);
      return;
    }
    expect(line + 2 * box.paddingVertical + 2 * border).toBeLessThanOrEqual(room);
    expect(line + 2 * (box.paddingVertical + 1) + 2 * border).toBeGreaterThan(room);
  });

  it('uses the style\'s lineHeight when it sets one', () => {
    expect(pillBox(36, { fontSize: 14, lineHeight: 18 }).paddingVertical).toBe(8);
  });

  it('keeps the outlined Search pill 30 tall: its 1.5 border leaves room for 4 of padding, not 5', () => {
    expect(pillBox(30, { fontSize: 13 }, 1.5).paddingVertical).toBe(4);
  });
});
