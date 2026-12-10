/**
 * An abstract package for a product, in the handoff's style, never a logo or real artwork: a
 * two-tone wrapper with one stripe for a bar, a tub with a lid and a band for a powder or a
 * supplement, a can for a shake. The colours come from the brand's name, so one brand always
 * looks the same and two brands rarely look alike.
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
  /** Home, the stack, Swaps and Scan history (milestone 5): a 40 px tile. */
  small: { box: 40, radius: 12, w: 34, h: 14 },
  /** The monthly check-in's "what moved it" rows (milestone 7): a 36 px tile. */
  mini: { box: 36, radius: 12, w: 34, h: 14 },
  /** The swap card: a 64 px tall tile holding a 76 by 28 wrapper. */
  card: { box: 64, radius: 14, w: 76, h: 28 },
} as const;

export type SwatchForm = 'wrapper' | 'tub' | 'can';

export function Swatch({
  seed,
  size = 'row',
  fill,
  form = 'wrapper',
}: {
  seed: string;
  size?: keyof typeof SIZES;
  fill?: boolean;
  form?: SwatchForm;
}) {
  const s = SIZES[size];
  const [a, b, c] = swatchColors(seed);
  const across = { start: { x: 0, y: 0.5 }, end: { x: 1, y: 0.5 } } as const;
  return (
    <View
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
      style={[styles.tile, { height: s.box, borderRadius: s.radius }, fill ? styles.fill : { width: s.box }]}
    >
      {form === 'tub' ? (
        <View style={styles.center}>
          <View style={[styles.tubLid, { backgroundColor: c }]} />
          <LinearGradient colors={[a, b, a]} locations={[0, 0.5, 1]} {...across} style={styles.tubBody}>
            <View style={[styles.band, styles.tubBand, { backgroundColor: c }]} />
          </LinearGradient>
        </View>
      ) : form === 'can' ? (
        <View style={styles.center}>
          <View style={styles.canTop} />
          <LinearGradient colors={[a, b, a]} locations={[0, 0.5, 1]} {...across} style={styles.canBody}>
            <View style={[styles.band, styles.canBand, { backgroundColor: c }]} />
          </LinearGradient>
        </View>
      ) : (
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
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  tile: { backgroundColor: colors.surface2, alignItems: 'center', justifyContent: 'center', flexShrink: 0 },
  fill: { alignSelf: 'stretch' },
  wrapper: { borderRadius: 3, borderWidth: 1, borderColor: 'rgba(255,255,255,0.12)' },
  stripe: { position: 'absolute', borderRadius: 1 },
  // The tub and the can, as the milestone 5 boards draw supplements, powders and shakes.
  center: { alignItems: 'center' },
  tubLid: { width: 22, height: 5, borderTopLeftRadius: 2, borderTopRightRadius: 2, borderBottomLeftRadius: 1, borderBottomRightRadius: 1 },
  tubBody: { width: 20, height: 22, borderTopLeftRadius: 1, borderTopRightRadius: 1, borderBottomLeftRadius: 5, borderBottomRightRadius: 5, justifyContent: 'center', overflow: 'hidden' },
  canTop: { width: 14, height: 3, borderTopLeftRadius: 2, borderTopRightRadius: 2, backgroundColor: '#B9BBC0' },
  canBody: { width: 16, height: 26, borderRadius: 3, borderWidth: 1, borderColor: 'rgba(255,255,255,0.12)', justifyContent: 'center', overflow: 'hidden' },
  band: { width: '100%' },
  tubBand: { height: 8 },
  canBand: { height: 7 },
});
