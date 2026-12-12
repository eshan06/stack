/**
 * The share card (handoff BuddyDark-Share): the mascot in shades over a tilted card with the
 * stack score, up to four products with their Clean scores, and "Can you beat it?". The card
 * says what the number averages; no handle, as an account, when there is one, has no name.
 */
import type { ComponentRef, Ref } from 'react';
import { StyleSheet, View } from 'react-native';

import type { Average } from '../../core/stack';
import { Mascot } from '../../ui/Mascot';
import { colors, fonts, type, unbounded } from '../../ui/theme';
import type { StackEntry } from '../../data/logView';
import { scoreColor } from '../stack/parts';
import { products } from '../stack/stackCopy';
import { Text } from '../../ui/Text';

export const CARD_WIDTH = 326;
export const CARD_HEIGHT = 410;
/** The captured image: the card and the mascot over it, with room for the tilt. */
export const SHOT_WIDTH = 360;
export const SHOT_HEIGHT = 520;
const MASCOT_TOP = 0;
const CARD_TOP = 82;

/**
 * Up to four tiles: the highest Clean scores first; past four, the last tile counts the rest.
 * A tile names the brand, short enough to read on a story. Two from one brand add the flavor,
 * the part of the name after its last comma; a product with no brand shows its name.
 */
export function cardTiles(stack: readonly StackEntry[]): { label: string; score: number | null }[] {
  const sorted = [...stack].sort((a, b) => (b.scores?.clean ?? -1) - (a.scores?.clean ?? -1));
  const shown = sorted.length <= 4 ? sorted : sorted.slice(0, 3);
  const brandOf = (e: StackEntry) => e.row.brand?.trim() || null;
  const tiles = shown.map((e) => {
    const name = e.row.name || e.title;
    const brand = brandOf(e);
    if (brand === null) return { label: name, score: e.scores?.clean ?? null };
    const shared = shown.filter((o) => brandOf(o) === brand).length > 1;
    const comma = name.lastIndexOf(', ');
    const flavor = shared && comma > 0 ? name.slice(comma + 2) : null;
    return { label: flavor ? `${brand} ${flavor}` : brand, score: e.scores?.clean ?? null };
  });
  return sorted.length <= 4 ? tiles : [...tiles, { label: `${sorted.length - 3} more`, score: null }];
}

export type CardHandle = ComponentRef<typeof View>;

export function ShareCard({ average, stack, ref }: { average: Average; stack: readonly StackEntry[]; ref?: Ref<CardHandle> }) {
  const tiles = cardTiles(stack);
  return (
    <View ref={ref} collapsable={false} style={styles.shot} testID="share-card">
      <View style={styles.tilt}>
        <View style={[styles.card, { top: CARD_TOP }]}>
          <Text kind="fixed" style={type.label}>MY STACK SCORED</Text>
          <Text kind="fixed" style={styles.score}>{average.clean}</Text>
          <View style={styles.grid}>
            {tiles.map((t, i) => (
              <View key={i} style={styles.tile}>
                <Text kind="fixed" style={styles.tileLabel} numberOfLines={1}>
                  {t.label}
                </Text>
                {t.score !== null ? <Text kind="fixed" style={[styles.tileScore, { color: scoreColor(t.score) }]}>{t.score}</Text> : null}
              </View>
            ))}
          </View>
          <Text kind="fixed" style={styles.beat}>Can you beat it?</Text>
          <View style={styles.foot}>
            <Text kind="fixed" style={styles.footText}>Clean · {products(average.n)}</Text>
            <Text kind="fixed" style={styles.wordmark}>stack</Text>
          </View>
        </View>
        <View style={[styles.mascot, { top: MASCOT_TOP }]}>
          <Mascot width={120} face="shades" />
        </View>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  shot: { width: SHOT_WIDTH, height: SHOT_HEIGHT, alignItems: 'center' },
  tilt: { width: CARD_WIDTH, height: SHOT_HEIGHT, transform: [{ rotate: '-3deg' }] },
  mascot: { position: 'absolute', left: 0, right: 0, alignItems: 'center' },
  card: {
    position: 'absolute',
    left: 0,
    width: CARD_WIDTH,
    height: CARD_HEIGHT,
    borderRadius: 28,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.line,
    paddingTop: 86,
    paddingHorizontal: 22,
    paddingBottom: 22,
    alignItems: 'center',
    shadowColor: '#000',
    shadowOpacity: 0.45,
    shadowRadius: 30,
    shadowOffset: { width: 0, height: 30 },
  },
  score: { ...unbounded(92, 96, -4.6), color: colors.text, fontVariant: ['tabular-nums'] },
  grid: { marginTop: 14, alignSelf: 'stretch', flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  tile: {
    width: (CARD_WIDTH - 44 - 2 - 8) / 2,
    height: 40,
    borderRadius: 12,
    backgroundColor: colors.surface2,
    paddingHorizontal: 10,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 6,
  },
  tileLabel: { flex: 1, fontFamily: fonts.manrope700, fontSize: 13, color: colors.text },
  tileScore: { fontFamily: fonts.manrope800, fontSize: 14, fontVariant: ['tabular-nums'] },
  beat: { ...unbounded(16, 20), marginTop: 16, color: colors.text },
  foot: { marginTop: 'auto', alignSelf: 'stretch', flexDirection: 'row', justifyContent: 'space-between', alignItems: 'baseline' },
  footText: { fontFamily: fonts.manrope700, fontSize: 12, color: colors.muted, fontVariant: ['tabular-nums'] },
  wordmark: { ...unbounded(12, 16), color: colors.text },
});
