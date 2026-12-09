/**
 * See all: every no-price pick for this product, up to 50, in the order the Swaps list was in
 * (Clean then Gains, or most protein).
 */
import { useLocalSearchParams } from 'expo-router';
import { useMemo } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, View } from 'react-native';
import Animated, { useAnimatedScrollHandler, useSharedValue } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { searchLink } from '../../../core/candidates';
import { makeSwap, PickRow, SectionHead, SwapTopBar, swapStyles, useBarBottom, SCRIM } from '../../../features/swaps/SwapParts';
import { shownNoPrice, sortPicks, swapsTitle, type ShownPick, type SwapSort } from '../../../features/swaps/swapCopy';
import { useSwaps, type SwapSubject } from '../../../features/swaps/useSwaps';
import { Card } from '../../../ui/components';
import { colors, layout, type } from '../../../ui/theme';
import { TopScrim } from '../../../ui/TopScrim';
import { nav, Redirect } from '../../../ui/nav';
import { Text } from '../../../ui/Text';

export default function AllNoPrice() {
  const insets = useSafeAreaInsets();
  const barBottom = useBarBottom();
  const scrollY = useSharedValue(0);
  const onScroll = useAnimatedScrollHandler((event) => {
    scrollY.value = event.contentOffset.y;
  });
  const { key, kind, sort } = useLocalSearchParams<{ key: string; kind: SwapSubject; sort?: SwapSort }>();
  const subject = kind === 'supplement' ? 'supplement' : 'food';
  const view = useSwaps(subject, key);
  const picks = useMemo(() => {
    if (view?.noPrice.status !== 'ready') return [];
    const order = !sort || sort === 'cheapest' ? 'cleanest' : sort;
    return sortPicks(view.noPrice.picks.map(shownNoPrice), order);
  }, [view, sort]);
  if (!view) return <Redirect href="/" />;
  if (view.noPrice.status !== 'ready') {
    const failed = view.noPrice.status === 'failed';
    return (
      <View style={[swapStyles.screen, styles.center]} testID="swaps-all-pending">
        {failed ? (
          <Pressable accessibilityRole="button" onPress={view.retry} style={({ pressed }) => [styles.retry, pressed && { opacity: 0.6 }]}>
            <Text kind="body" style={[type.rowTitle, styles.retryText]}>Couldn’t check the label database</Text>
            <Text kind="body" style={[type.secondary, styles.retryText]}>Tap to try again</Text>
          </Pressable>
        ) : (
          <ActivityIndicator color={colors.muted} />
        )}
        <SwapTopBar title={swapsTitle(view.swaps.category)} back="Back to swaps" />
      </View>
    );
  }

  const open = (p: ShownPick) => nav.push({ pathname: '/swaps/[key]/[code]', params: { key: key!, kind: subject, code: p.key } });
  const store = (p: ShownPick) => void makeSwap(view.fromCode, p.key, searchLink(p.noPrice!.candidate));

  return (
    <View style={swapStyles.screen} testID="swaps-all">
      <Animated.ScrollView
        onScroll={onScroll}
        scrollEventThrottle={16}
        showsVerticalScrollIndicator={false}
        contentContainerStyle={{ paddingTop: barBottom + 20, paddingBottom: Math.max(insets.bottom, 16) + 24, paddingHorizontal: layout.side }}
      >
        <SectionHead title={`ALSO CLEANER, NO PRICE YET`} />
        <Card style={styles.card}>
          {picks.map((p, i) => (
            <PickRow key={p.key} pick={p} first={i === 0} onOpen={() => open(p)} onStore={() => store(p)} idPrefix="all-" />
          ))}
        </Card>
        <Text kind="body" style={[type.secondary, swapStyles.footnote, styles.note]}>
          Labels from USDA FoodData Central and NIH DSLD. No store price checked yet.
        </Text>
      </Animated.ScrollView>
      <TopScrim scrollY={scrollY} height={barBottom + SCRIM.extra} solid={SCRIM.solid} fadeOver={SCRIM.fadeOver} />
      <SwapTopBar title={swapsTitle(view.swaps.category)} back="Back to swaps" />
    </View>
  );
}

const styles = StyleSheet.create({
  center: { alignItems: 'center', justifyContent: 'center' },
  retry: { paddingHorizontal: layout.side, paddingVertical: 16, gap: 4 },
  retryText: { textAlign: 'center' },
  card: { marginTop: 8 },
  note: { marginTop: 16 },
});
