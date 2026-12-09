/**
 * A plain settings-style page (Profile, Avoid list, How we score): a back button at the top,
 * an Unbounded 24 title, then scrolling cards. A scrim fades in under the back button once
 * content scrolls beneath it, and the bottom edge fades into the background.
 */
import { LinearGradient } from 'expo-linear-gradient';
import type { ReactNode, RefObject } from 'react';
import { StyleSheet, View } from 'react-native';
import Animated, { type AnimatedRef, useAnimatedScrollHandler, useSharedValue } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { IconButton } from './components';
import { colors, layout, tint, type } from './theme';
import { TopScrim } from './TopScrim';
import { nav } from './nav';
import { Text } from './Text';

export function Page({
  title,
  back,
  children,
  scrollRef,
  overlay,
  testID,
}: {
  title: string;
  back: string;
  children: ReactNode;
  /** Drawn over the page, above the bar and the bottom fade: a toast. */
  overlay?: ReactNode;
  /** To scroll the page from outside, to a section measured with onLayout. */
  scrollRef?: AnimatedRef<Animated.ScrollView> | RefObject<Animated.ScrollView | null>;
  testID?: string;
}) {
  const insets = useSafeAreaInsets();
  const scrollY = useSharedValue(0);
  const onScroll = useAnimatedScrollHandler((event) => {
    scrollY.value = event.contentOffset.y;
  });
  const barTop = insets.top + 6;
  return (
    <View style={styles.screen} testID={testID}>
      <Animated.ScrollView
        ref={scrollRef}
        onScroll={onScroll}
        scrollEventThrottle={16}
        showsVerticalScrollIndicator={false}
        contentContainerStyle={[
          styles.content,
          { paddingTop: barTop + layout.iconButton + 16, paddingBottom: Math.max(insets.bottom, 16) + 40 },
        ]}
      >
        <Text kind="title" style={type.screenTitle} accessibilityRole="header">
          {title}
        </Text>
        {children}
      </Animated.ScrollView>
      <TopScrim scrollY={scrollY} height={barTop + layout.iconButton + 28} solid={0.75} fadeOver={40} />
      <View style={[styles.bar, { top: barTop }]}>
        <IconButton icon="back" label={back} strokeWidth={2.2} onPress={() => nav.back()} testID="back" />
      </View>
      <LinearGradient
        pointerEvents="none"
        colors={[tint(colors.background, 0), colors.background]}
        locations={[0, 0.85]}
        style={styles.bottomFade}
      />
      {overlay}
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.background },
  content: { paddingHorizontal: layout.side },
  bar: { position: 'absolute', left: layout.side },
  bottomFade: { position: 'absolute', left: 0, right: 0, bottom: 0, height: 56 },
});
