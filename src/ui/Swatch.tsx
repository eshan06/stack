/**
 * An abstract wrapper for a product, in the handoff's style: a small two-tone bar with one
 * stripe, never a logo or real artwork. The colours come from the brand's name, so one brand
 * always looks the same and two brands rarely look alike.
 */
import { LinearGradient } from 'expo-linear-gradient';
import { StyleSheet, View } from 'react-native';

import { colors } from './theme';

/** Wrapper, highlight and stripe colours, from the approved swap designs. */
const PALETTE: readonly (readonly [string, string, string])[] = [
  ['#E9E4F0', '#FFFFFF', '#6B3FA0'],
  ['#2A2D33', '#3B3F47', '#F2F1EE'],
  ['#C9A27A', '#E2C29E', '#3A2617'],
  ['#F3EEE6', '#FFFFFF', '#D0457A'],
  ['#1F2A44', '#2E3D63', '#E6B54A'],
  ['#2F4A3A', '#3F6150', '#E8D9B0'],
  ['#7A1F2B', '#9A2E3B', '#F2E3C6'],
  ['#E8E1D3', '#F7F2E8', '#2F6E8F'],
];

export function swatchColors(seed: string): readonly [string, string, string] {
  let hash = 0;
  for (let i = 0; i < seed.length; i++) hash = (hash * 31 + seed.toLowerCase().charCodeAt(i)) >>> 0;
  return PALETTE[hash % PALETTE.length];
}

const SIZES = {
  /** List rows: a 48 px tile holding a 34 by 14 wrapper. */
  row: { box: 48, radius: 12, w: 34, h: 14 },
  /** The swap card: a 64 px tall tile holding a 76 by 28 wrapper. */
  card: { box: 64, radius: 14, w: 76, h: 28 },
} as const;

export function Swatch({ seed, size = 'row', fill }: { seed: string; size?: keyof typeof SIZES; fill?: boolean }) {
  const s = SIZES[size];
  const [a, b, c] = swatchColors(seed);
  return (
    <View
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
      style={[styles.tile, { height: s.box, borderRadius: s.radius }, fill ? styles.fill : { width: s.box }]}
    >
      <LinearGradient
        colors={[a, b, a]}
        locations={[0, 0.5, 1]}
        start={{ x: 0, y: 0.41 }}
        end={{ x: 1, y: 0.59 }}
        style={[styles.wrapper, { width: s.w, height: s.h }]}
      >
        <View
          style={[
            styles.stripe,
            {
              left: Math.round(s.w * 0.12),
              top: Math.round(s.h * 0.29),
              width: Math.round(s.w * 0.38),
              height: Math.round(s.h * 0.36),
              backgroundColor: c,
            },
          ]}
        />
      </LinearGradient>
    </View>
  );
}

const styles = StyleSheet.create({
  tile: { backgroundColor: colors.surface2, alignItems: 'center', justifyContent: 'center', flexShrink: 0 },
  fill: { alignSelf: 'stretch' },
  wrapper: { borderRadius: 3, borderWidth: 1, borderColor: 'rgba(255,255,255,0.12)' },
  stripe: { position: 'absolute', borderRadius: 1 },
});
