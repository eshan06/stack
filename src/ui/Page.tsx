/**
 * A plain settings-style page (Profile, Avoid list, How we score): a back button at the top,
 * an Unbounded 24 title, then scrolling cards. A scrim fades in under the back button once
 * content scrolls beneath it, and the bottom edge fades into the background.
 */
import { LinearGradient } from 'expo-linear-gradient';
import { router } from 'expo-router';
import type { ReactNode, RefObject } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import Animated, {
  type AnimatedRef,
  interpolate,
  useAnimatedScrollHandler,
  useAnimatedStyle,
  useSharedValue,
} from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { IconButton } from './components';
import { colors, layout, tint, type } from './theme';

export function Page({
  title,
  back,
  children,
  scrollRef,
  testID,
}: {
  title: string;
  back: string;
  children: ReactNode;
  /** To scroll the page from outside, to a section measured with onLayout. */
  scrollRef?: AnimatedRef<Animated.ScrollView> | RefObject<Animated.ScrollView | null>;
  testID?: string;
}) {
  const insets = useSafeAreaInsets();
  const scrollY = useSharedValue(0);
  const onScroll = useAnimatedScrollHandler((event) => {
    scrollY.value = event.contentOffset.y;
  });
  const scrimStyle = useAnimatedStyle(() => ({ opacity: interpolate(scrollY.value, [0, 40], [0, 1], 'clamp') }));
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
        <Text style={type.screenTitle} accessibilityRole="header">
          {title}
        </Text>
        {children}
      </Animated.ScrollView>
      <Animated.View
        pointerEvents="none"
        style={[styles.scrim, { height: barTop + layout.iconButton + 28 }, scrimStyle]}
      >
        <LinearGradient
          colors={[colors.background, colors.background, tint(colors.background, 0)]}
          locations={[0, 0.75, 1]}
          style={StyleSheet.absoluteFill}
        />
      </Animated.View>
      <View style={[styles.bar, { top: barTop }]}>
        <IconButton icon="back" label={back} strokeWidth={2.2} onPress={() => router.back()} testID="back" />
      </View>
      <LinearGradient
        pointerEvents="none"
        colors={[tint(colors.background, 0), colors.background]}
        locations={[0, 0.85]}
        style={styles.bottomFade}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.background },
  content: { paddingHorizontal: layout.side },
  scrim: { position: 'absolute', left: 0, right: 0, top: 0 },
  bar: { position: 'absolute', left: layout.side },
  bottomFade: { position: 'absolute', left: 0, right: 0, bottom: 0, height: 56 },
});
