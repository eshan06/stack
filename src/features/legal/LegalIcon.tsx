/**
 * The legal boards' own icons (approved M6 boards 13a to 13e), drawn from the boards' paths so
 * they match pixel for pixel; several (phone, send, eye-off, scale) are not in the shared set.
 * Rects and ellipses are written as paths.
 */
import { View } from 'react-native';
import Svg, { Path } from 'react-native-svg';

import type { LegalIcon as LegalIconName, LegalTone } from '../../core/legal';
import { colors, tint } from '../../ui/theme';

export type LegalGlyph = LegalIconName | 'shield' | 'doc' | 'book' | 'x';

const PATHS: Record<LegalGlyph, string[]> = {
  phone: ['M9 2h6a3 3 0 0 1 3 3v14a3 3 0 0 1-3 3H9a3 3 0 0 1-3-3V5a3 3 0 0 1 3-3z', 'M11 18h2'],
  send: ['m22 2-7 20-4-9-9-4z', 'M22 2 11 13'],
  'eye-off': [
    'M10.6 5.1A10 10 0 0 1 12 5c6 0 10 7 10 7a17 17 0 0 1-2.2 3',
    'M6.6 6.6A17 17 0 0 0 2 12s4 7 10 7a9.7 9.7 0 0 0 5.4-1.6',
    'm2 2 20 20',
    'M9.9 9.9a3 3 0 0 0 4.2 4.2',
  ],
  scale: ['M12 3v18M5 21h14M7 7h10M7 7l-3 7a3 3 0 0 0 6 0zM17 7l-3 7a3 3 0 0 0 6 0z'],
  card: ['M4 5h16a2 2 0 0 1 2 2v10a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V7a2 2 0 0 1 2-2z', 'M2 10h20'],
  database: ['M3 5a9 3 0 1 0 18 0a9 3 0 1 0-18 0z', 'M3 5v14a9 3 0 0 0 18 0V5', 'M3 12a9 3 0 0 0 18 0'],
  heart: ['M19 14c1.5-1.5 3-3.2 3-5.5A5.5 5.5 0 0 0 16.5 3c-1.8 0-3 .5-4.5 2-1.5-1.5-2.7-2-4.5-2A5.5 5.5 0 0 0 2 8.5c0 2.3 1.5 4 3 5.5l7 7z'],
  link: ['M10 13a5 5 0 0 0 7.5.5l3-3a5 5 0 0 0-7-7l-1.7 1.7', 'M14 11a5 5 0 0 0-7.5-.5l-3 3a5 5 0 0 0 7 7l1.7-1.7'],
  shield: ['M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z'],
  doc: ['M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z', 'M14 2v6h6', 'M8 13h8M8 17h5'],
  book: ['M4 19.5v-15A2.5 2.5 0 0 1 6.5 2H20v20H6.5a2.5 2.5 0 0 1 0-5H20'],
  x: ['M16 8 8 16M8 8l8 8'],
};

export const TONES: Record<LegalTone, string> = {
  sage: colors.good,
  sand: colors.caution,
  terra: colors.bad,
  muted: colors.muted,
};

/** A round tinted badge holding a legal icon. */
export function LegalTint({
  glyph,
  color,
  alpha,
  size,
  iconSize,
  strokeWidth,
}: {
  glyph: LegalGlyph;
  color: string;
  alpha: number;
  size: number;
  iconSize: number;
  strokeWidth: number;
}) {
  return (
    <View style={{ width: size, height: size, borderRadius: 999, backgroundColor: tint(color, alpha), alignItems: 'center', justifyContent: 'center' }}>
      <Svg
        width={iconSize}
        height={iconSize}
        viewBox="0 0 24 24"
        fill="none"
        stroke={color}
        strokeWidth={strokeWidth}
        strokeLinecap="round"
        strokeLinejoin="round"
        accessibilityElementsHidden
        importantForAccessibility="no-hide-descendants"
      >
        {PATHS[glyph].map((d) => (
          <Path key={d} d={d} />
        ))}
      </Svg>
    </View>
  );
}
