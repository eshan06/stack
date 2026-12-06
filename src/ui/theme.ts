/** Buddy Dark design tokens, exactly as the design handoff defines them. */
import type { ScoreBand } from '../core/gains';

export const colors = {
  background: '#1C1D20',
  surface: '#26272B',
  surface2: '#303136',
  line: '#37393E',
  text: '#F2F1EE',
  muted: '#A7A8AD',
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

/** Font family names, as registered with expo-font in the root layout. */
export const fonts = {
  unbounded600: 'Unbounded_600SemiBold',
  manrope600: 'Manrope_600SemiBold',
  manrope700: 'Manrope_700Bold',
  manrope800: 'Manrope_800ExtraBold',
} as const;

export const type = {
  wordmark: { fontFamily: fonts.unbounded600, fontSize: 18, letterSpacing: -0.36, color: colors.text },
  score: { fontFamily: fonts.unbounded600, fontSize: 84, lineHeight: 84, letterSpacing: -3.36 },
  screenTitle: { fontFamily: fonts.unbounded600, fontSize: 24, lineHeight: 29, letterSpacing: -0.48, color: colors.text },
  verdict: { fontFamily: fonts.unbounded600, fontSize: 19, lineHeight: 24, letterSpacing: -0.19, color: colors.text },
  rowTitle: { fontFamily: fonts.manrope800, fontSize: 15, lineHeight: 20, color: colors.text },
  secondary: { fontFamily: fonts.manrope600, fontSize: 13, lineHeight: 18, color: colors.muted },
  body: { fontFamily: fonts.manrope600, fontSize: 15, lineHeight: 22, color: colors.muted },
  label: { fontFamily: fonts.manrope800, fontSize: 12, lineHeight: 16, letterSpacing: 1.68, color: colors.muted },
  button: { fontFamily: fonts.manrope800, fontSize: 16, color: colors.ink },
} as const;

/** Layout constants from the handoff (390 by 844 frames). */
export const layout = {
  side: 20,
  cardRadius: 18,
  iconButton: 44,
  pillHeight: 56,
  /** The scanner frame: 326 by 210, 150 from the top of an 844 frame. */
  bracketBox: { width: 326, height: 210, top: 150 },
} as const;
