/**
 * No better swap yet (approved board 6): nothing in the catalog or the label database beats
 * this product on both scores, so it says so and shows what a swap has to beat, with how many
 * products clear each test. When the label database could not be reached, it says that instead
 * of claiming nothing qualifies, and offers to try again.
 */
import { StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Card, PillButton } from '../../ui/components';
import { Mascot } from '../../ui/Mascot';
import { Dot } from '../../ui/parts';
import { Swatch } from '../../ui/Swatch';
import { colors, fonts, layout, type } from '../../ui/theme';
import { beatRows, checkedLine, doCount } from './swapCopy';
import { scoreColor, SwapTopBar, swapStyles, useBarBottom } from './SwapParts';
import type { SwapsView } from './useSwaps';
import { nav } from '../../ui/nav';
import { Text } from '../../ui/Text';

export function NoSwap({ view, title, offline, onRetry }: { view: SwapsView; title: string; offline?: boolean; onRetry?: () => void }) {
  const insets = useSafeAreaInsets();
  const barBottom = useBarBottom();
  const { swaps } = view;
  const counts =
    view.noPrice.status === 'ready'
      ? view.noPrice.counts
      : { checked: swaps.checked, passClean: swaps.passClean, passSecond: swaps.passSecond };
  const yourClean = swaps.yours.clean?.yourScore ?? null;
  const color = yourClean === null ? colors.muted : scoreColor(yourClean);
  const second = swaps.kind === 'food' ? `Gains ${swaps.yours.gains?.score ?? 0}` : `${swaps.yours.safety?.passed ?? 0} checks passed`;
  const rows = beatRows(swaps, counts);

  return (
    <View style={swapStyles.screen} testID="no-swap">
      <View style={[styles.body, { paddingTop: barBottom + 16 }]}>
        <View style={styles.mascot}>
          <Mascot width={112} lid={color} />
        </View>
        <Text kind="title" style={[type.screenTitle, styles.title]} accessibilityRole="header">
          No better swap yet.
        </Text>
        <Text kind="body" style={[type.body, styles.lead]}>
          {offline
            ? 'Nothing I track with a price beats this. I couldn’t check the label database just now.'
            : 'Nothing I know of beats this on both scores, priced or not. I won’t push a worse one.'}
        </Text>

        <Card style={styles.product}>
          <View style={styles.productRow}>
            <Swatch seed={swaps.yours.entry?.brand ?? view.yourName} />
            <View style={styles.text}>
              <Text kind="body" style={styles.name} lines={2}>
                {view.yourName}
              </Text>
              <View style={styles.scores}>
                <Dot color={color} size={8} />
                <Text kind="body" style={styles.scoresText}>
                  {yourClean === null ? 'No Clean score' : `Clean ${yourClean}`} · {second}
                </Text>
              </View>
            </View>
          </View>
        </Card>

        <View style={styles.head}>
          <Text kind="label" style={type.label}>A SWAP HAS TO BEAT</Text>
          <Text kind="body" style={styles.checked}>{checkedLine(swaps, counts.checked)}</Text>
        </View>
        <Card style={styles.needs}>
          {rows.map((r, i) => (
            <View key={r.title} style={[styles.need, i > 0 && styles.divider]} testID={`beat-${i}`}>
              <View style={styles.text}>
                <Text kind="body" style={type.rowTitle}>{r.title}</Text>
                <Text kind="body" style={type.secondary}>{r.detail}</Text>
              </View>
              <Text kind="body" style={styles.count}>{doCount(r.count)}</Text>
            </View>
          ))}
        </Card>
        <Text kind="body" style={[type.secondary, styles.foot]}>{offline ? 'Priced picks only.' : 'None do both. Rechecked weekly.'}</Text>
      </View>

      <View style={[styles.footer, { paddingBottom: Math.max(insets.bottom - 4, 16) }]}>
        {offline && onRetry ? (
          <PillButton label="Try again" onPress={onRetry} testID="try-again" />
        ) : (
          <PillButton label="Scan another" onPress={() => nav.dismissTo('/')} testID="scan-another" />
        )}
        <Text kind="body" accessibilityRole="button" onPress={() => nav.back()} style={styles.backLink} testID="back-to-result">
          Back to result
        </Text>
      </View>
      <SwapTopBar title={title} back="Back to result" />
    </View>
  );
}

const styles = StyleSheet.create({
  body: { flex: 1, paddingHorizontal: layout.side },
  mascot: { alignItems: 'center' },
  title: { marginTop: 14, textAlign: 'center' },
  lead: { marginTop: 10, textAlign: 'center', paddingHorizontal: 8 },
  product: { marginTop: 24 },
  productRow: { minHeight: 72, paddingVertical: 12, flexDirection: 'row', alignItems: 'center', gap: 12 },
  text: { flex: 1, minWidth: 0 },
  name: { fontFamily: fonts.manrope800, fontSize: 15, lineHeight: 20, color: colors.text },
  scores: { marginTop: 3, flexDirection: 'row', alignItems: 'center', gap: 6 },
  scoresText: { fontFamily: fonts.manrope700, fontSize: 12, color: colors.text, fontVariant: ['tabular-nums'] },
  head: { marginTop: 26, flexDirection: 'row', alignItems: 'baseline', justifyContent: 'space-between' },
  checked: { fontFamily: fonts.manrope600, fontSize: 12, color: colors.muted, fontVariant: ['tabular-nums'] },
  needs: { marginTop: 8 },
  need: { minHeight: 58, paddingVertical: 12, flexDirection: 'row', alignItems: 'center', gap: 12 },
  divider: { borderTopWidth: 1, borderTopColor: colors.line },
  count: { fontFamily: fonts.manrope800, fontSize: 14, color: colors.muted, fontVariant: ['tabular-nums'] },
  foot: { marginTop: 14, textAlign: 'center' },
  footer: { paddingHorizontal: layout.side, gap: 14 },
  backLink: { textAlign: 'center', fontFamily: fonts.manrope700, fontSize: 15, lineHeight: 24, color: colors.text, paddingBottom: 6 },
});
