/**
 * Swaps (approved boards 1a, 4a and 4b): the best swap up top, then the priced picks from the
 * catalog, then cleaner products from the label databases with no checked price yet. When
 * nothing qualifies, priced or not, "No better swap yet" (board 6) says so and shows what a
 * swap would need. A worse product is never offered.
 */
import { useLocalSearchParams } from 'expo-router';
import { useMemo, useState } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, View } from 'react-native';
import Animated, { useAnimatedScrollHandler, useSharedValue } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { NO_PRICE_PREVIEW, searchLink } from '../../../core/candidates';
import { NoSwap } from '../../../features/swaps/NoSwap';
import { makeSwap, PickRow, SectionHead, SortChips, SwapCard, SwapTopBar, swapStyles, useBarBottom, InfoRow, SCRIM } from '../../../features/swaps/SwapParts';
import {
  kindWords,
  shownNoPrice,
  shownPriced,
  sortChoices,
  sortPicks,
  swapsTitle,
  type ShownPick,
  type SwapSort,
} from '../../../features/swaps/swapCopy';
import { useSwaps, type SwapSubject } from '../../../features/swaps/useSwaps';
import { Card, IconButton } from '../../../ui/components';
import { Mascot } from '../../../ui/Mascot';
import { colors, fonts, layout, type } from '../../../ui/theme';
import { TopScrim } from '../../../ui/TopScrim';
import { nav, Redirect } from '../../../ui/nav';
import { Text } from '../../../ui/Text';

export default function SwapsScreen() {
  const insets = useSafeAreaInsets();
  const barBottom = useBarBottom();
  const scrollY = useSharedValue(0);
  const onScroll = useAnimatedScrollHandler((event) => {
    scrollY.value = event.contentOffset.y;
  });
  const { key, kind } = useLocalSearchParams<{ key: string; kind: SwapSubject }>();
  const view = useSwaps(kind === 'supplement' ? 'supplement' : 'food', key);
  const [chosen, setChosen] = useState<SwapSort | null>(null);

  const priced = useMemo(() => (view ? view.swaps.picks.map(shownPriced) : []), [view]);
  const noPrice = useMemo(() => (view?.noPrice.status === 'ready' ? view.noPrice.picks.map(shownNoPrice) : []), [view]);
  if (!view) return <Redirect href="/" />;

  const { swaps, noPrice: state } = view;
  const title = swapsTitle(swaps.category);
  const subject = kind === 'supplement' ? 'supplement' : 'food';
  const filter = (
    <IconButton icon="filter" label="Filter swaps: your avoid list" strokeWidth={2.2} onPress={() => nav.push('/avoid-list')} testID="filter-swaps" />
  );

  if (priced.length === 0 && state.status !== 'ready') {
    return state.status === 'loading' ? (
      <View style={swapStyles.screen} testID="swaps-loading">
        <View style={styles.loading}>
          <Mascot width={88} face="shades" />
          <Text kind="body" style={[type.body, styles.loadingText]}>Checking the label database…</Text>
          <ActivityIndicator color={colors.muted} />
        </View>
        <SwapTopBar title={title} back="Back to result" />
      </View>
    ) : (
      <NoSwap view={view} title={title} offline onRetry={view.retry} />
    );
  }
  if (priced.length === 0 && noPrice.length === 0) {
    return <NoSwap view={view} title={title} />;
  }

  const choices = sortChoices(swaps.kind, priced.length > 0);
  const sort = chosen && choices.some((c) => c.id === chosen) ? chosen : choices[0].id;
  const best = priced[0] ?? noPrice[0];
  const shownPricedList = sortPicks(priced, sort);
  // Cheapest orders only the priced picks; the no-price ones keep Clean, then Gains.
  const shownNoPriceList = sortPicks(noPrice, sort === 'cheapest' ? 'cleanest' : sort);
  const anyPaid = priced.some((p) => p.priced!.link.paid);

  const open = (p: ShownPick) =>
    nav.push({ pathname: '/swaps/[key]/[code]', params: { key: key!, kind: subject, code: p.key } });
  const store = (p: ShownPick) => {
    const url = p.priced ? p.priced.link.url : searchLink(p.noPrice!.candidate);
    void makeSwap(view.fromCode, p.key, url);
  };
  const seeAll = () => nav.push({ pathname: '/swaps/[key]/all', params: { key: key!, kind: subject, sort } });

  return (
    <View style={swapStyles.screen} testID="swaps">
      <Animated.ScrollView
        onScroll={onScroll}
        scrollEventThrottle={16}
        showsVerticalScrollIndicator={false}
        contentContainerStyle={{ paddingTop: barBottom + 28, paddingBottom: Math.max(insets.bottom, 16) + 24, paddingHorizontal: layout.side }}
      >
        <SwapCard swaps={swaps} yourName={view.yourName} pick={best} onPress={() => open(best)} />
        <SortChips choices={choices} value={sort} onChange={setChosen} style={styles.chips} />

        <View style={styles.list}>
          {priced.length > 0 ? (
            <Card>
              {shownPricedList.map((p, i) => (
                <PickRow key={p.key} pick={p} first={i === 0} onOpen={() => open(p)} onStore={() => store(p)} />
              ))}
            </Card>
          ) : (
            <Card>
              <InfoRow
                first
                icon="info"
                title="No priced pick beats it yet"
                detail={`${swaps.checked} ${kindWords(swaps, swaps.checked)} with a checked price`}
                testID="no-priced-pick"
              />
            </Card>
          )}

          {state.status === 'ready' && noPrice.length > 0 ? (
            <>
              <SectionHead
                title="ALSO CLEANER, NO PRICE YET"
                link={noPrice.length > NO_PRICE_PREVIEW ? `See all ${noPrice.length}` : undefined}
                onLink={seeAll}
                style={styles.section}
              />
              <Card style={styles.sectionCard}>
                {shownNoPriceList.slice(0, NO_PRICE_PREVIEW).map((p, i) => (
                  <PickRow key={p.key} pick={p} first={i === 0} onOpen={() => open(p)} onStore={() => store(p)} />
                ))}
              </Card>
            </>
          ) : state.status === 'loading' ? (
            <>
              <SectionHead title="ALSO CLEANER, NO PRICE YET" style={styles.section} />
              <Card style={styles.sectionCard}>
                <View style={styles.pending} testID="no-price-loading">
                  <ActivityIndicator color={colors.muted} />
                  <Text kind="body" style={type.secondary}>Checking the label database…</Text>
                </View>
              </Card>
            </>
          ) : state.status === 'failed' ? (
            <>
              <SectionHead title="ALSO CLEANER, NO PRICE YET" style={styles.section} />
              <Card style={styles.sectionCard}>
                <Pressable
                  accessibilityRole="button"
                  onPress={view.retry}
                  testID="no-price-retry"
                  style={({ pressed }) => [styles.pending, pressed && { opacity: 0.6 }]}
                >
                  <View style={{ flex: 1 }}>
                    <Text kind="body" style={type.rowTitle}>Couldn’t check the label database</Text>
                    <Text kind="body" style={type.secondary}>Tap to try again</Text>
                  </View>
                </Pressable>
              </Card>
            </>
          ) : null}

          {priced.length > 0 ? (
            <Text kind="body" style={[swapStyles.footnote, styles.footnote]}>
              {anyPaid
                ? 'We may earn a commission when you buy. Scores are never for sale.'
                : 'Prices checked by hand at each store. Scores are never for sale.'}
            </Text>
          ) : null}
        </View>
      </Animated.ScrollView>
      <TopScrim scrollY={scrollY} height={barBottom + SCRIM.extra} solid={SCRIM.solid} fadeOver={SCRIM.fadeOver} />
      <SwapTopBar title={title} back="Back to result" right={filter} />
    </View>
  );
}

const styles = StyleSheet.create({
  chips: { marginTop: 20 },
  list: { marginTop: 16 },
  section: { marginTop: 18 },
  sectionCard: { marginTop: 8 },
  pending: { minHeight: 58, flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 12 },
  footnote: { marginTop: 16 },
  loading: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: 14 },
  loadingText: { fontFamily: fonts.manrope600 },
});
