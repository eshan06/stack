/**
 * The bottom sheet from the approved designs: the screen behind dims to rgba(8,8,10,0.66),
 * and a Background sheet with 24 px top corners and a grabber slides up. Tapping the dim
 * closes it. Each sheet is its own route, presented as a transparent modal.
 */
import { router } from 'expo-router';
import type { ReactNode } from 'react';
import {
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
  useWindowDimensions,
} from 'react-native';
import Animated, { FadeIn, SlideInDown } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { IconButton } from './components';
import { colors, fonts, layout, type } from './theme';

/**
 * `fill`: the sheet reaches up to just under the status bar (How this score works, Report).
 * Otherwise it is as tall as its content, up to that height, and scrolls beyond it.
 */
export function Sheet({
  children,
  footer,
  label,
  fill,
  testID,
}: {
  children: ReactNode;
  /** Kept at the bottom of the sheet, outside the scrolling content (a pill button). */
  footer?: ReactNode;
  label: string;
  fill?: boolean;
  testID?: string;
}) {
  const insets = useSafeAreaInsets();
  const { height } = useWindowDimensions();
  const top = insets.top + 10;
  const bottom = Math.max(insets.bottom, 16) + 14;
  return (
    <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={StyleSheet.absoluteFill}>
      <Animated.View entering={FadeIn.duration(180)} style={[StyleSheet.absoluteFill, styles.dim]}>
        <Pressable
          accessibilityLabel="Close"
          accessibilityRole="button"
          style={StyleSheet.absoluteFill}
          onPress={() => router.back()}
        />
      </Animated.View>
      <Animated.View
        entering={SlideInDown.duration(260)}
        accessibilityViewIsModal
        accessibilityLabel={label}
        testID={testID}
        style={[styles.sheet, fill ? { top } : { maxHeight: height - top }]}
      >
        <View style={styles.grabber} />
        <ScrollView
          style={fill ? styles.fill : undefined}
          contentContainerStyle={[styles.content, !footer && { paddingBottom: bottom }]}
          showsVerticalScrollIndicator={false}
          keyboardShouldPersistTaps="handled"
          bounces={false}
        >
          {children}
        </ScrollView>
        {footer ? <View style={[styles.footer, { paddingBottom: bottom }]}>{footer}</View> : null}
      </Animated.View>
    </KeyboardAvoidingView>
  );
}

/** Title in Unbounded 20 with a 40 px close button, centred on each other. */
export function SheetHead({
  title,
  sub,
  onClose = () => router.back(),
}: {
  title: string;
  sub?: string;
  onClose?: () => void;
}) {
  return (
    <View style={styles.head}>
      <View style={styles.headText}>
        <Text style={styles.title} accessibilityRole="header">
          {title}
        </Text>
        {sub ? <Text style={[type.secondary, { marginTop: 4 }]}>{sub}</Text> : null}
      </View>
      <IconButton
        icon="close"
        label="Close"
        size={40}
        iconSize={18}
        strokeWidth={2.2}
        onPress={onClose}
        testID="sheet-close"
      />
    </View>
  );
}

export const sheetType = StyleSheet.create({
  title: { fontFamily: fonts.unbounded600, fontSize: 20, lineHeight: 25, letterSpacing: -0.2, color: colors.text },
});

const styles = StyleSheet.create({
  dim: { backgroundColor: 'rgba(8,8,10,0.66)' },
  sheet: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
    backgroundColor: colors.background,
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    borderTopWidth: 1,
    borderColor: colors.line,
    shadowColor: '#000',
    shadowOpacity: 0.5,
    shadowRadius: 30,
    shadowOffset: { width: 0, height: -24 },
  },
  grabber: {
    alignSelf: 'center',
    marginTop: 8,
    width: 36,
    height: 5,
    borderRadius: 999,
    backgroundColor: 'rgba(167,168,173,0.4)',
  },
  fill: { flex: 1 },
  content: { paddingHorizontal: layout.side },
  footer: { paddingHorizontal: layout.side, paddingTop: 12 },
  head: { marginTop: 12, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 12 },
  headText: { flex: 1, minWidth: 0 },
  title: sheetType.title,
});
