/** Buddy Dark design tokens, exactly as the design handoff defines them. */
import { Platform, type TextStyle } from 'react-native';

import type { ScoreBand } from '../core/gains';

export const colors = {
  background: '#1C1D20',
  surface: '#26272B',
  surface2: '#303136',
  line: '#37393E',
  text: '#F2F1EE',
  muted: '#A7A8AD',
  /** Text a step softer than text and brighter than muted: a chart's claim, a chip, a preview's body. */
  soft: '#D9D8D4',
  good: '#84C2A0',
  caution: '#D8B46A',
  bad: '#E0805F',
  ink: '#1C1D20',
  /** Behind the camera, and the darkest edge of the camera-off glow. */
  cameraBase: '#121315',
  chevron: '#6E7076',
} as const;

export const bandColor: Record<ScoreBand, string> = {
  good: colors.good,
  caution: colors.caution,
  bad: colors.bad,
};

/** rgba() for a #RRGGBB token at the given opacity. */
export function tint(hex: string, alpha: number): string {
  const r = parseInt(hex.slice(1, 3), 16);
  const g = parseInt(hex.slice(3, 5), 16);
  const b = parseInt(hex.slice(5, 7), 16);
  return `rgba(${r},${g},${b},${alpha})`;
}

/**
 * The opaque #RRGGBB that `tint(hex, alpha)` shows over `under`: for a fill that sits over
 * scrolling content, which a see-through tint would let show through.
 */
export function tintOver(hex: string, alpha: number, under: string): string {
  const channel = (c: string, at: number) => {
    const top = parseInt(c.slice(at, at + 2), 16);
    const bottom = parseInt(under.slice(at, at + 2), 16);
    return Math.round(top * alpha + bottom * (1 - alpha))
      .toString(16)
      .padStart(2, '0');
  };
  return `#${channel(hex, 1)}${channel(hex, 3)}${channel(hex, 5)}`.toUpperCase();
}

/** Font family names, as registered with expo-font in the root layout. */
export const fonts = {
  unbounded600: 'Unbounded_600SemiBold',
  manrope600: 'Manrope_600SemiBold',
  manrope700: 'Manrope_700Bold',
  manrope800: 'Manrope_800ExtraBold',
} as const;

/** Unbounded's natural line height, ascent 995 plus descent 245 per 1,000 units of font size. */
export const UNBOUNDED_NATURAL = 1.24;
/** Manrope's line height on iOS when a style sets none: its ascender plus its descender, in ems. */
export const MANROPE_NATURAL = 1.366;

/**
 * An Unbounded text style that puts the glyphs where the designs (CSS) put them.
 *
 * CSS centres the glyphs in the line box: half the difference between the line height and the
 * font's natural height goes above, half below, and that holds when the line is tighter than the
 * font, as the big score is (84 on 84, against a natural 104). React Native on iOS centres them
 * only when the line is taller. When it is tighter, iOS keeps the baseline one descent above the
 * bottom of the line, which draws the glyphs half the difference higher than CSS: 10 pt for the
 * score. Here that half is moved back down. The shift is visual only, so the box and the layout
 * around it stay as the design sizes them. Android already centres the glyphs either way.
 */
export function unbounded(fontSize: number, lineHeight?: number, letterSpacing?: number): TextStyle {
  const style: TextStyle = {
    fontFamily: fonts.unbounded600,
    fontSize,
    ...(lineHeight !== undefined && { lineHeight }),
    ...(letterSpacing !== undefined && { letterSpacing }),
  };
  if (lineHeight === undefined || Platform.OS !== 'ios') return style;
  const shift = (fontSize * UNBOUNDED_NATURAL - lineHeight) / 2;
  return shift > 0 ? { ...style, transform: [{ translateY: Math.round(shift * 100) / 100 }] } : style;
}

/**
 * One line of big Unbounded figures, such as a score, in a line as tight as the font size.
 *
 * iOS draws a text's glyphs inside the text's own box. In a line that tight, the tops of the round
 * figures (0, 3, 6, 8, 9) reach above the box and were cut flat, as the Stack tab's score was. So
 * the line keeps the font's natural height, and negative margins take the extra back off: the
 * layout around it stays as the design sizes it, and the glyphs sit where CSS centres them, as
 * `unbounded` puts them. One line only, since a second would sit at the natural spacing.
 * `space` is the design's own margin above and below, which the negative margins are added to.
 */
export function unboundedFigures(
  fontSize: number,
  lineHeight: number,
  letterSpacing: number,
  space: { above?: number; below?: number } = {},
): TextStyle {
  const natural = Math.round(fontSize * UNBOUNDED_NATURAL * 100) / 100;
  const inset = Math.max(0, Math.round(((natural - lineHeight) / 2) * 100) / 100);
  return {
    fontFamily: fonts.unbounded600,
    fontSize,
    letterSpacing,
    lineHeight: Math.max(natural, lineHeight),
    marginTop: (space.above ?? 0) - inset,
    marginBottom: (space.below ?? 0) - inset,
  };
}

export const type = {
  wordmark: { ...unbounded(18, undefined, -0.36), color: colors.text },
  /** The result screens' score; it sits 4 below the CLEAN SCORE label. */
  score: { ...unboundedFigures(84, 84, -3.36, { above: 4 }), fontVariant: ['tabular-nums'] },
  screenTitle: { ...unbounded(24, 29, -0.48), color: colors.text },
  verdict: { ...unbounded(19, 24, -0.19), color: colors.text },
  rowTitle: { fontFamily: fonts.manrope800, fontSize: 15, lineHeight: 20, color: colors.text },
  secondary: { fontFamily: fonts.manrope600, fontSize: 13, lineHeight: 18, color: colors.muted },
  body: { fontFamily: fonts.manrope600, fontSize: 15, lineHeight: 22, color: colors.muted },
  label: { fontFamily: fonts.manrope800, fontSize: 12, lineHeight: 16, letterSpacing: 1.68, color: colors.muted },
  button: { fontFamily: fonts.manrope800, fontSize: 16, color: colors.ink },
} as const;

/**
 * The kinds of text, by how far each may grow with the system text size (Dynamic Type on iOS,
 * font size on Android). Every Text names its kind (src/ui/Text.tsx).
 *   score    a big number in Unbounded, 40 pt and up: the Clean score, a stats figure
 *   display  an Unbounded headline over 24 pt: onboarding's and the paywall's statements
 *   title    Unbounded from 15 to 24 pt, and Manrope over 16 pt: screen titles, verdicts, card heads
 *   body     Manrope reading text: row titles, second lines, paragraphs, chips, links, fields
 *   label    the small capitals over a section, and small print in a fixed-size badge or chart key
 *   button   a pill's label
 *   chart    a tick label on a drawn chart or meter, or a number in a drawn mark (a step's
 *            circle, a day's ring): the drawing keeps its size, so its text grows only a little
 *   tab      a tab bar or segmented switch label: it keeps its size, and a long press shows it
 *            large (TabBar.tsx, ModeSwitch.tsx)
 *   fixed    text inside a drawn picture that keeps its size, as an image does: the share card
 */
export type TextKind = 'score' | 'display' | 'title' | 'body' | 'label' | 'button' | 'chart' | 'tab' | 'fixed';

/**
 * The most each kind of text grows, as a multiple of its size here. Reading text grows to the
 * first accessibility size and a little past; type that is already large grows least, as in
 * Apple's own text styles, so a headline word never breaks and a score never splits its digits on
 * the smallest phone (the iPhone SE's 335 pt between the side margins). Smaller system
 * sizes shrink every kind but `fixed`.
 */
export const maxFontScale: Record<Exclude<TextKind, 'fixed'>, number> = {
  score: 1.15,
  display: 1.3,
  title: 1.5,
  body: 2,
  label: 2,
  button: 2,
  chart: 1.35,
  tab: 1,
};

/**
 * The font scale where the accessibility text sizes start. React Native on iOS reports 1.353 for
 * the largest standard size (xxxL) and 1.786 for the first accessibility size (AX1); this sits
 * between them, so it catches AX1 to AX5 and nothing smaller.
 */
export const ACCESSIBILITY_FONT_SCALE = 1.5;

/** The Text props that apply a kind's cap. */
export function fontScaleProps(kind: TextKind): { allowFontScaling: false } | { maxFontSizeMultiplier: number } {
  return kind === 'fixed' ? { allowFontScaling: false } : { maxFontSizeMultiplier: maxFontScale[kind] };
}

/** Layout constants from the handoff (390 by 844 frames). */
export const layout = {
  side: 20,
  cardRadius: 18,
  iconButton: 44,
  pillHeight: 56,
  /** The scanner frame: 326 by 210, 150 from the top of an 844 frame. */
  bracketBox: { width: 326, height: 210, top: 150 },
} as const;

/** The room `pillBox` leaves for iOS rounding a text's height up to whole pixels. */
export const PILL_SLACK = 1;

/**
 * The box of a pill or chip that grows with large text but is exactly `height` tall at the default
 * size: a minimum height, and the most vertical padding that keeps the text's line (its
 * `lineHeight`, or Manrope's natural line), the padding and the border inside that height, with
 * `PILL_SLACK` to spare for iOS rounding the text's height up to whole pixels. A fixed height would
 * cut large text; padding that overflows the height would grow the pill at every size.
 */
export function pillBox(height: number, text: { fontSize: number; lineHeight?: number }, border = 0): { minHeight: number; paddingVertical: number } {
  const line = text.lineHeight ?? text.fontSize * MANROPE_NATURAL;
  return { minHeight: height, paddingVertical: Math.max(0, Math.floor((height - PILL_SLACK - line - 2 * border) / 2)) };
}
