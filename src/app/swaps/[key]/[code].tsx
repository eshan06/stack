/**
 * Swap pick (approved boards 2a, 2b, 2c and 5): both scores against yours, then the price card
 * for a priced pick (price per gram, the pack, and the day the price was read) or, for a pick
 * with no price yet, where its label comes from and when that was updated. Then what you drop,
 * and the button that makes the swap: the store, or a web search.
 */
import { LinearGradient } from 'expo-linear-gradient';
import { useLocalSearchParams } from 'expo-router';
import { useMemo } from 'react';
import { ActivityIndicator, StyleSheet, View } from 'react-native';
import Animated, { useAnimatedScrollHandler, useSharedValue } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { searchLink } from '../../../core/candidates';
import { storeDomain } from '../../../core/catalog';
import { CompareCard, DropList, InfoRow, makeSwap, PaidLinkLabel, SwapTopBar, swapStyles, useBarBottom, SCRIM } from '../../../features/swaps/SwapParts';
import { buyButton, labelSourceTitle, longDate, money, servingsText, shownNoPrice, shownPriced, type ShownPick } from '../../../features/swaps/swapCopy';
import { useSwaps, type SwapSubject } from '../../../features/swaps/useSwaps';
import { Card, PillButton } from '../../../ui/components';
import { Mascot } from '../../../ui/Mascot';
import { colors, fonts, layout, tint, type, unbounded } from '../../../ui/theme';
import { useLayoutHeight } from '../../../ui/useLayoutHeight';
import { TopScrim } from '../../../ui/TopScrim';
import type { Swaps } from '../../../core/swaps';
import { Redirect } from '../../../ui/nav';
import { Text, useAccessibilityText } from '../../../ui/Text';

function PriceCard({ pick }: { pick: NonNullable<ShownPick['priced']> }) {
  const { entry } = pick;
  const old = pick.age === 'old';
  const price = entry.price;
  const big = pick.perGram !== null ? money(pick.perGram) : money(pick.perServing);
  const per = pick.perGram !== null ? 'per gram of protein' : `a ${price.unit}`;
  // At the accessibility sizes "per gram of protein" wraps under the price when it has no room beside it.
  const large = useAccessibilityText();
  return (
    <Card style={styles.priceCard}>
      <View style={[styles.priceHead, large && styles.priceHeadWrap]}>
        <Text kind="display" style={[styles.bigPrice, old && { color: colors.caution }]} testID="price-big">
          {big}
        </Text>
        <Text kind="body" style={[styles.per, large && styles.perShrink]}>{per}</Text>
      </View>
      <Text kind="body" style={[type.secondary, styles.tabular, { marginTop: 4 }]}>
        {money(price.amount)} for {servingsText(price.servings, price.unit)}
        {pick.perGram !== null ? ` · ${money(pick.perServing)} a ${price.unit}` : ''}
      </Text>
      <View style={styles.priceDate}>
        <InfoRow
          first
          icon="clock"
          height={44}
          color={old ? colors.caution : colors.muted}
          title={old ? `Price from ${longDate(price.checked)}` : `Price as of ${longDate(price.checked)}`}
          detail={old ? 'Over 30 days old. It may have changed.' : `${entry.store.name} store, ${storeDomain(entry.store.url)}`}
          testID="price-date"
        />
      </View>
    </Card>
  );
}

function instead(name: string): string {
  return `INSTEAD OF YOUR ${name.toUpperCase()}`;
}

export default function SwapPick() {
  const insets = useSafeAreaInsets();
  const barBottom = useBarBottom();
  const scrollY = useSharedValue(0);
  const onScroll = useAnimatedScrollHandler((event) => {
    scrollY.value = event.contentOffset.y;
  });
  const { key, kind, code } = useLocalSearchParams<{ key: string; kind: SwapSubject; code: string }>();
  const view = useSwaps(kind === 'supplement' ? 'supplement' : 'food', key);
  const pick = useMemo<ShownPick | null>(() => {
    if (!view) return null;
    const priced = view.swaps.picks.find((p) => p.entry.code === code);
    if (priced) return shownPriced(priced);
    if (view.noPrice.status !== 'ready') return null;
    const noPrice = view.noPrice.picks.find((p) => p.candidate.code === code);
    return noPrice ? shownNoPrice(noPrice) : null;
  }, [view, code]);
  // The footer grows when large text wraps the pill and the line under it; the page stays clear.
  const [footerHeight, onFooterLayout] = useLayoutHeight(0);

  if (!view) return <Redirect href="/" />;
  if (!pick) {
    if (view.noPrice.status === 'loading') {
      return (
        <View style={[swapStyles.screen, styles.center]}>
          <ActivityIndicator color={colors.muted} />
          <SwapTopBar title="Swap pick" back="Back to swaps" />
        </View>
      );
    }
    return <Redirect href="/" />;
  }

  const swaps: Swaps = view.swaps;
  const priced = pick.priced;
  const url = priced ? priced.link.url : searchLink(pick.noPrice!.candidate);
  const buy = priced ? buyButton(priced.link.paid, priced.entry.store.name) : null;
  const go = () => void makeSwap(view.fromCode, pick.key, url);
  const bottomPad = Math.max(insets.bottom - 4, 16);
  const candidate = pick.noPrice?.candidate;

  return (
    <View style={swapStyles.screen} testID="swap-detail">
      <Animated.ScrollView
        onScroll={onScroll}
        scrollEventThrottle={16}
        showsVerticalScrollIndicator={false}
        contentContainerStyle={{ paddingTop: barBottom + 16, paddingBottom: Math.max(bottomPad + layout.pillHeight + 60, footerHeight - FOOTER_FADE + 16), paddingHorizontal: layout.side }}
      >
        <LinearGradient
          pointerEvents="none"
          colors={[tint(colors.good, 0.16), tint(colors.good, 0.16), tint(colors.good, 0.05), tint(colors.background, 0)]}
          locations={WASH_STOPS}
          style={styles.wash}
        />
        <View style={styles.head}>
          <Mascot width={52} face="shades" />
          <View style={styles.headText}>
            <Text kind="label" style={type.label} lines={1}>
              {instead(view.yourName)}
            </Text>
            <Text kind="title" style={styles.name} testID="pick-name">
              {pick.name}
            </Text>
          </View>
        </View>

        <View style={styles.compare}>
          <CompareCard swaps={swaps} pick={pick} />
        </View>

        {priced ? (
          <PriceCard pick={priced} />
        ) : (
          <Card style={styles.priceCard}>
            <InfoRow first height={64} icon="info" title="No price yet" detail="We haven’t checked a store for this one." testID="no-price" />
            <InfoRow
              height={64}
              icon="database"
              title={labelSourceTitle(candidate!.source)}
              detail={`Updated ${longDate(candidate!.labelDate)}`}
              testID="label-source"
            />
          </Card>
        )}

        <DropList swaps={swaps} pick={pick} style={styles.drop} />
      </Animated.ScrollView>

      <TopScrim scrollY={scrollY} height={barBottom + SCRIM.extra} solid={SCRIM.solid} fadeOver={SCRIM.fadeOver} />
      <SwapTopBar title="Swap pick" back="Back to swaps" />

      <LinearGradient
        pointerEvents="box-none"
        colors={[tint(colors.background, 0), colors.background]}
        locations={[0, 0.36]}
        style={[styles.footer, { paddingBottom: bottomPad }]}
        onLayout={onFooterLayout}
      >
        {buy?.showPaidLabel ? <PaidLinkLabel testID="paid-link" style={styles.paidLabel} /> : null}
        {buy ? (
          <PillButton
            label={buy.label}
            iconAfter="external"
            role="link"
            onPress={go}
            testID="store-button"
          />
        ) : (
          <PillButton label="Search for it" icon="search" role="link" onPress={go} testID="search-button" />
        )}
        <Text kind="body" style={[swapStyles.footnote, styles.footnote]}>
          {priced
            ? priced.link.paid
              ? 'We may earn a commission when you buy. Scores are never for sale.'
              : `Opens ${storeDomain(priced.entry.store.url)} in your browser.`
            : 'Opens a Google search for it in your browser.'}
        </Text>
      </LinearGradient>
    </View>
  );
}

/** The footer's fade above its pill. */
const FOOTER_FADE = 60;
const WASH_ABOVE = 400;
const WASH_STOPS = [0, WASH_ABOVE / (WASH_ABOVE + 320), (WASH_ABOVE + 0.55 * 320) / (WASH_ABOVE + 320), 1] as const;

const styles = StyleSheet.create({
  paidLabel: { textAlign: 'center', marginBottom: 8 },
  center: { alignItems: 'center', justifyContent: 'center' },
  // The board's 320 pt glow (0.16 at the top, 0.05 at 55%, gone at 320) starts at the screen's
  // top edge; the 400 pt above it keep the colour when the page is pulled down.
  wash: { position: 'absolute', left: -layout.side, right: -layout.side, top: -WASH_ABOVE, height: WASH_ABOVE + 320 },
  head: { flexDirection: 'row', alignItems: 'center', gap: 16 },
  headText: { flex: 1, minWidth: 0 },
  name: { ...unbounded(19, 24, -0.19), marginTop: 6, color: colors.text },
  compare: { marginTop: 18 },
  priceCard: { marginTop: 12 },
  priceHead: { flexDirection: 'row', alignItems: 'baseline', gap: 8, paddingTop: 10 },
  bigPrice: { ...unbounded(28, 34, -0.56), color: colors.text, fontVariant: ['tabular-nums'] },
  per: { fontFamily: fonts.manrope700, fontSize: 13, color: colors.text },
  priceHeadWrap: { flexWrap: 'wrap' },
  perShrink: { flexShrink: 1 },
  tabular: { fontVariant: ['tabular-nums'] },
  priceDate: { marginTop: 10, borderTopWidth: 1, borderTopColor: colors.line, paddingBottom: 2 },
  drop: { marginTop: 16 },
  footer: { position: 'absolute', left: 0, right: 0, bottom: 0, paddingTop: FOOTER_FADE, paddingHorizontal: layout.side },
  footnote: { marginTop: 14 },
});
