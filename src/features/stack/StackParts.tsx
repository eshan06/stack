/**
 * The Stack tab's pieces (approved boards 5a to 5c): the score card with its Gains column, a
 * product row that swipes left to show Remove, and the "Add a product" row.
 */
import { useEffect, useRef } from 'react';
import { Pressable, ScrollView, StyleSheet, View, useWindowDimensions, type ScrollViewInstance } from 'react-native';

import { Icon } from '../../ui/Icon';
import { Chevron } from '../../ui/parts';
import { Swatch } from '../../ui/Swatch';
import { colors, fonts, layout, type, unbounded, unboundedFigures } from '../../ui/theme';
import type { StackEntry } from '../../data/logView';
import { Score } from './parts';
import { averageLine, formOf, products } from './stackCopy';
import type { Average } from '../../core/stack';
import { Text } from '../../ui/Text';

/** Width of the terracotta Remove area a row swipes open. */
export const REMOVE_WIDTH = 92;

export function StackScoreCard({ average }: { average: Average }) {
  return (
    <View style={styles.scoreCard} testID="stack-score-card">
      <View style={styles.flex}>
        <Text kind="label" style={type.label}>STACK SCORE</Text>
        {average.clean === null ? (
          <Text kind="body" style={[type.secondary, styles.under]} testID="stack-no-score">
            No Clean score yet
          </Text>
        ) : (
          <>
            <View style={styles.scoreLine}>
              <Text kind="score" style={styles.bigScore} testID="stack-score">
                {average.clean}
              </Text>
              <Text kind="body" style={styles.outOf}>/ 100</Text>
            </View>
            <Text kind="body" style={[type.secondary, styles.under]}>{averageLine(average)}</Text>
          </>
        )}
      </View>
      {average.gains !== null ? (
        <View style={styles.gains}>
          <Text kind="label" style={type.label}>GAINS</Text>
          <Text kind="display" style={styles.gainsScore} testID="stack-gains">
            {average.gains}
          </Text>
          <Text kind="body" style={[type.secondary, styles.under]}>{products(average.nGains)}</Text>
        </View>
      ) : null}
    </View>
  );
}

/** The row's second line: its best swap, or what the product is. */
function detailOf(entry: StackEntry): { text: string; swap: boolean } {
  if (entry.swap && entry.swap.gain > 0) return { text: `Swap it: +${entry.swap.gain} to your stack`, swap: true };
  if (entry.mode === 'supplement') {
    const safety = entry.scores?.safety;
    return { text: safety ? `Supplement · ${safety.passed} of ${safety.total} checks passed` : 'Supplement', swap: false };
  }
  const gains = entry.scores?.gains ?? null;
  return { text: gains === null ? 'Food' : `Food · Gains ${gains}`, swap: false };
}

/**
 * One saved product. Swiping left (or Edit) shows Remove; tapping the row opens its result.
 * A horizontal scroll that snaps to two places does the swipe, so it feels native without a
 * gesture library.
 */
export function StackRow({
  entry,
  first,
  open,
  onOpen,
  onRemove,
  onPress,
  index,
}: {
  entry: StackEntry;
  first: boolean;
  /** Edit mode: the row is held open. */
  open: boolean;
  onOpen: (key: string | null) => void;
  onRemove: () => void;
  onPress: () => void;
  index: number;
}) {
  const scroll = useRef<ScrollViewInstance>(null);
  const { width: screen } = useWindowDimensions();
  const rowWidth = screen - layout.side * 2;
  const detail = detailOf(entry);
  const clean = entry.scores?.clean ?? null;

  useEffect(() => {
    scroll.current?.scrollTo({ x: open ? REMOVE_WIDTH : 0, animated: true });
  }, [open]);

  return (
    <ScrollView
      ref={scroll}
      horizontal
      showsHorizontalScrollIndicator={false}
      snapToOffsets={[0, REMOVE_WIDTH]}
      decelerationRate="fast"
      bounces={false}
      disableIntervalMomentum
      onMomentumScrollEnd={(e) => onOpen(e.nativeEvent.contentOffset.x > REMOVE_WIDTH / 2 ? entry.key : null)}
      onScrollEndDrag={(e) => {
        if (e.nativeEvent.velocity?.x === 0) onOpen(e.nativeEvent.contentOffset.x > REMOVE_WIDTH / 2 ? entry.key : null);
      }}
      style={[styles.swipe, { width: rowWidth }]}
      testID={`stack-row-${index}`}
    >
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`${entry.title}, Clean ${clean ?? 'not scored'}. ${detail.text}`}
        accessibilityActions={[{ name: 'remove', label: 'Remove from your stack' }]}
        onAccessibilityAction={(e) => e.nativeEvent.actionName === 'remove' && onRemove()}
        onPress={open ? () => onOpen(null) : onPress}
        style={({ pressed }) => [styles.rowPress, { width: rowWidth }, pressed && { opacity: 0.6 }]}
      >
        <View style={[styles.row, !first && styles.divider]}>
          <Swatch seed={entry.row.brand ?? entry.code} size="small" form={formOf(entry)} />
          <View style={styles.flex}>
            <Text kind="body" style={type.rowTitle} lines={1}>
              {entry.title}
            </Text>
            <Text kind="body" style={[styles.detail, detail.swap && styles.swapDetail]} lines={1}>
              {detail.text}
            </Text>
          </View>
          <View style={styles.right}>
            <Text kind="label" style={styles.cleanLabel}>CLEAN</Text>
            {clean === null ? <Text kind="body" style={styles.none}>None</Text> : <Score value={clean} size={18} />}
          </View>
        </View>
      </Pressable>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`Remove ${entry.title} from your stack`}
        onPress={onRemove}
        testID={`remove-${index}`}
        style={({ pressed }) => [styles.remove, pressed && { opacity: 0.85 }]}
      >
        <Icon name="trash" size={20} color={colors.ink} strokeWidth={2.4} />
        <Text kind="button" style={styles.removeText} numberOfLines={1} adjustsFontSizeToFit>
          Remove
        </Text>
      </Pressable>
    </ScrollView>
  );
}

export function AddRow({ onPress, first }: { onPress: () => void; first: boolean }) {
  return (
    <Pressable
      accessibilityRole="button"
      onPress={onPress}
      testID="add-product"
      style={({ pressed }) => [styles.row, styles.addRow, !first && styles.divider, pressed && { opacity: 0.6 }]}
    >
      <View style={styles.plus}>
        <Icon name="plus" size={18} color={colors.text} strokeWidth={2.4} />
      </View>
      <View style={styles.flex}>
        <Text kind="body" style={type.rowTitle}>Add a product</Text>
        <Text kind="body" style={styles.detail} lines={1}>
          Scan it, or pick one from your scans
        </Text>
      </View>
      <Chevron />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1, minWidth: 0 },
  scoreCard: { padding: 18, borderRadius: 24, backgroundColor: colors.surface, flexDirection: 'row', alignItems: 'center' },
  scoreLine: { marginTop: 6, flexDirection: 'row', alignItems: 'baseline', gap: 6 },
  bigScore: { ...unboundedFigures(52, 52, -2.08), color: colors.text, fontVariant: ['tabular-nums'] },
  outOf: { fontFamily: fonts.manrope700, fontSize: 13, color: colors.muted },
  under: { marginTop: 6 },
  gains: { alignSelf: 'stretch', justifyContent: 'center', paddingLeft: 16, borderLeftWidth: 1, borderLeftColor: colors.line },
  gainsScore: { ...unbounded(26, 32, -0.52), marginTop: 4, color: colors.text, fontVariant: ['tabular-nums'] },
  swipe: { flexGrow: 0, marginHorizontal: -14 },
  rowPress: { paddingHorizontal: 14 },
  row: { minHeight: 65, flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 12 },
  addRow: { minHeight: 68 },
  divider: { borderTopWidth: 1, borderTopColor: colors.line },
  detail: { fontFamily: fonts.manrope600, fontSize: 13, lineHeight: 18, color: colors.muted, fontVariant: ['tabular-nums'] },
  swapDetail: { fontFamily: fonts.manrope700, color: colors.good },
  right: { alignItems: 'flex-end' },
  cleanLabel: { fontFamily: fonts.manrope800, fontSize: 10, lineHeight: 13, letterSpacing: 0.4, color: colors.muted },
  none: { fontFamily: fonts.manrope700, fontSize: 13, lineHeight: 22, color: colors.muted },
  remove: { width: REMOVE_WIDTH, backgroundColor: colors.bad, alignItems: 'center', justifyContent: 'center', gap: 4 },
  removeText: { fontFamily: fonts.manrope800, fontSize: 13, color: colors.ink },
  plus: { width: 40, height: 40, borderRadius: 999, backgroundColor: colors.surface2, alignItems: 'center', justifyContent: 'center' },
});
