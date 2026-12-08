/**
 * A page under a centred top bar (back button, short title), as Scan history and Subscription
 * are drawn: scrolling content with the scrim fading in under the bar once it scrolls.
 */
import type { ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';
import Animated, { useAnimatedScrollHandler, useSharedValue } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { SCRIM, SwapTopBar, useBarBottom } from '../features/swaps/SwapParts';
import { colors, layout } from './theme';
import { TopScrim } from './TopScrim';

export function BarPage({ title, children, overlay, testID }: { title: string; children: ReactNode; overlay?: ReactNode; testID?: string }) {
  const insets = useSafeAreaInsets();
  const barBottom = useBarBottom();
  const scrollY = useSharedValue(0);
  const onScroll = useAnimatedScrollHandler((ev) => {
    scrollY.value = ev.contentOffset.y;
  });
  return (
    <View style={styles.screen} testID={testID}>
      <Animated.ScrollView
        onScroll={onScroll}
        scrollEventThrottle={16}
        showsVerticalScrollIndicator={false}
        contentContainerStyle={[styles.content, { paddingTop: barBottom + 18, paddingBottom: Math.max(insets.bottom, 16) + 24 }]}
      >
        {children}
      </Animated.ScrollView>
      <TopScrim scrollY={scrollY} height={barBottom + SCRIM.extra} solid={SCRIM.solid} fadeOver={SCRIM.fadeOver} />
      <SwapTopBar title={title} back="Back" />
      {overlay}
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.background },
  content: { paddingHorizontal: layout.side },
});
