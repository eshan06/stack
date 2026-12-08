/**
 * The floating tab bar (handoff Home A): a 266 px pill holding Home, Stack and Swaps, and the
 * separate 60 px scan button on the right. Both float over the screen; screens leave room
 * under their content with `TAB_BAR_SPACE` and fade into the background behind it.
 */
import { router } from 'expo-router';
import type { BottomTabBarProps } from 'expo-router/js-tabs';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Icon, type IconName } from './Icon';
import { colors, fonts, layout } from './theme';

const TABS: Record<string, { id: string; label: string; icon: IconName }> = {
  index: { id: 'home', label: 'Home', icon: 'home' },
  stack: { id: 'stack', label: 'Stack', icon: 'stack' },
  swaps: { id: 'swaps', label: 'Swaps', icon: 'swaps' },
};

const BAR_HEIGHT = 60;

/** How far above the screen's bottom edge the bar sits: as the result screens' bottom pill. */
export function useTabBarBottom(): number {
  const insets = useSafeAreaInsets();
  return Math.max(insets.bottom - 4, 16);
}

/** Room for scrolling content to clear the bar. */
export function useTabBarSpace(): number {
  return useTabBarBottom() + BAR_HEIGHT + 24;
}

export function TabBar({ state, navigateToTab }: Pick<BottomTabBarProps, 'state' | 'navigateToTab'>) {
  const bottom = useTabBarBottom();
  return (
    <View pointerEvents="box-none" style={[styles.wrap, { bottom }]}>
      <View style={styles.bar} accessibilityRole="tablist">
        {state.routes.map((route, i) => {
          const tab = TABS[route.name];
          if (!tab) return null;
          const on = i === state.index;
          const color = on ? colors.text : colors.muted;
          return (
            <Pressable
              key={route.key}
              accessibilityRole="tab"
              accessibilityLabel={tab.label}
              accessibilityState={{ selected: on }}
              // As in UIKit's tab bars, the label keeps its size at large text settings and a long
              // press shows it large instead: the 48 px tab has no room for "Home" at AX sizes.
              accessibilityShowsLargeContentViewer
              accessibilityLargeContentTitle={tab.label}
              onPress={() => navigateToTab(route.key)}
              testID={`tab-${tab.id}`}
              style={({ pressed }) => [styles.tab, on && styles.tabOn, pressed && !on && { opacity: 0.7 }]}
            >
              <Icon name={tab.icon} size={20} color={color} />
              <Text style={[styles.label, { color }]} maxFontSizeMultiplier={1}>
                {tab.label}
              </Text>
            </Pressable>
          );
        })}
      </View>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel="Scan a product"
        onPress={() => router.push('/scan')}
        testID="open-scanner"
        style={({ pressed }) => [styles.scan, pressed && { opacity: 0.85 }]}
      >
        <Icon name="scanBars" size={26} color={colors.ink} strokeWidth={2.4} />
      </Pressable>
    </View>
  );
}

const shadow = { shadowColor: '#000', shadowOpacity: 0.4, shadowRadius: 15, shadowOffset: { width: 0, height: 12 } } as const;

const styles = StyleSheet.create({
  wrap: { position: 'absolute', left: layout.side, right: layout.side, flexDirection: 'row', justifyContent: 'space-between' },
  bar: {
    width: 266,
    height: BAR_HEIGHT,
    // 1 px border plus 5 px padding: the design's 6 px padding with an inset border.
    padding: 5,
    gap: 4,
    borderRadius: 999,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.line,
    flexDirection: 'row',
    ...shadow,
  },
  tab: { flex: 1, height: 48, borderRadius: 999, alignItems: 'center', justifyContent: 'center', gap: 2 },
  tabOn: { backgroundColor: colors.surface2 },
  label: { fontFamily: fonts.manrope800, fontSize: 11, lineHeight: 14 },
  scan: {
    width: BAR_HEIGHT,
    height: BAR_HEIGHT,
    borderRadius: 999,
    backgroundColor: colors.text,
    alignItems: 'center',
    justifyContent: 'center',
    ...shadow,
  },
});
