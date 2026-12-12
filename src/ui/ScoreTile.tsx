/**
 * A product's Clean score where its picture goes: the number in its band's colour, on a tint of
 * that colour (good 80 and up, caution 50 to 79, bad under 50). With no Clean score it shows a
 * dash on the plain tile, as the result screen does, and never makes a number up; a kind nobody
 * has scanned yet shows "?", as the stack score does before there is one. The tile keeps
 * its size at every text size, as the picture it replaces did, so its number does too; it reads
 * out as "Clean 37" or "No Clean score".
 */
import { StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';

import { bandFor } from '../core/gains';
import { bandColor, colors, fonts, tint, unbounded } from './theme';
import { Text } from './Text';

/** The tile's fill: a 14% tint of the band's colour. */
const FILL = 0.14;

function look(clean: number | null, muted?: boolean, unscanned?: boolean) {
  if (unscanned) return { fill: colors.surface2, ink: colors.muted, text: '?', spoken: 'Not scanned yet' };
  if (clean === null) return { fill: colors.surface2, ink: colors.muted, text: '–', spoken: 'No Clean score' };
  const color = muted ? colors.muted : bandColor[bandFor(clean)];
  return { fill: tint(color, FILL), ink: color, text: String(clean), spoken: `Clean ${clean}` };
}

const SIZES = {
  /** Swap list rows and No swap: 48 px. */
  row: { box: 48, radius: 12, font: 18, spacing: -0.4 },
  /** Home, the stack, Swaps, Scan history and the paywall's phone: 40 px. */
  small: { box: 40, radius: 12, font: 16, spacing: -0.4 },
  /** The monthly check-in's "what moved it" rows: 36 px. */
  mini: { box: 36, radius: 12, font: 14, spacing: -0.3 },
} as const;

export type ScoreTileSize = keyof typeof SIZES;

/**
 * A square tile for a list row. `muted` greys the number, for a score that does not count;
 * `unscanned` is for a kind of product with nothing scanned yet.
 */
export function ScoreTile({
  clean,
  size = 'row',
  muted,
  unscanned,
}: {
  clean: number | null;
  size?: ScoreTileSize;
  muted?: boolean;
  unscanned?: boolean;
}) {
  const s = SIZES[size];
  const l = look(clean, muted, unscanned);
  return (
    <View style={[styles.tile, { width: s.box, height: s.box, borderRadius: s.radius, backgroundColor: l.fill }]}>
      <Text
        kind="fixed"
        accessibilityLabel={l.spoken}
        numberOfLines={1}
        adjustsFontSizeToFit
        minimumFontScale={0.7}
        style={[unbounded(s.font), styles.number, { letterSpacing: s.spacing, color: l.ink }]}
      >
        {l.text}
      </Text>
    </View>
  );
}

/** The swap card's tile: 64 px tall and as wide as its side, "CLEAN" over the number. */
export function CleanTile({ clean, style, testID }: { clean: number | null; style?: StyleProp<ViewStyle>; testID?: string }) {
  const l = look(clean);
  return (
    <View
      style={[styles.card, { backgroundColor: l.fill }, style]}
      accessible
      accessibilityLabel={l.spoken}
      testID={testID}
    >
      <Text kind="fixed" style={[styles.cardLabel, { color: l.ink }]}>CLEAN</Text>
      <Text kind="fixed" numberOfLines={1} style={[unbounded(28, 30, -0.8), styles.figures, { color: l.ink }]}>
        {l.text}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  tile: { alignItems: 'center', justifyContent: 'center', flexShrink: 0, paddingHorizontal: 3 },
  number: { fontVariant: ['tabular-nums'], textAlign: 'center' },
  figures: { fontVariant: ['tabular-nums'] },
  card: { height: 64, borderRadius: 14, paddingHorizontal: 12, justifyContent: 'center', alignItems: 'flex-start', alignSelf: 'stretch' },
  cardLabel: { fontFamily: fonts.manrope800, fontSize: 10, lineHeight: 13, letterSpacing: 1.4, opacity: 0.85 },
});
