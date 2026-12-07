/**
 * The background that fades in at the top of a scrolling screen, so text scrolled up doesn't
 * run under the status bar or a fixed back button. Solid down to `solid` of its height, then
 * fading out; invisible until the content has scrolled, fully there after `fadeOver` points.
 */
import { LinearGradient } from 'expo-linear-gradient';
import { StyleSheet } from 'react-native';
import Animated, { interpolate, useAnimatedStyle, type SharedValue } from 'react-native-reanimated';

import { colors, tint } from './theme';

export function TopScrim({
  scrollY,
  height,
  solid = 0.6,
  fadeOver = 48,
}: {
  scrollY: SharedValue<number>;
  height: number;
  solid?: number;
  fadeOver?: number;
}) {
  const style = useAnimatedStyle(() => ({ opacity: interpolate(scrollY.value, [0, fadeOver], [0, 1], 'clamp') }));
  return (
    <Animated.View pointerEvents="none" style={[styles.scrim, { height }, style]}>
      <LinearGradient
        colors={[colors.background, colors.background, tint(colors.background, 0)]}
        locations={[0, solid, 1]}
        style={StyleSheet.absoluteFill}
      />
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  scrim: { position: 'absolute', left: 0, right: 0, top: 0 },
});
