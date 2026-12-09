/**
 * The bottom sheet from the approved designs: the screen behind dims to rgba(8,8,10,0.66),
 * and a Background sheet with 24 px top corners and a grabber slides up. Tapping the dim
 * closes it. Each sheet is its own route, presented as a transparent modal.
 */
import { useState, type ReactNode } from 'react';
import {
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  View,
  useWindowDimensions,
} from 'react-native';
import Animated, { FadeIn, SlideInDown } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { IconButton } from './components';
import { colors, fonts, layout, type, unbounded } from './theme';
import { nav } from './nav';
import { Text } from './Text';

/**
 * `fill`: the sheet reaches up to just under the status bar (How this score works, Report).
 * Otherwise it is as tall as its content, up to that height, and scrolls beyond it.
 */
export function Sheet({
  children,
  footer,
  label,
  fill,
  toast,
  testID,
}: {
  children: ReactNode;
  /** Kept at the bottom of the sheet, outside the scrolling content (a pill button). */
  footer?: ReactNode;
  label: string;
  fill?: boolean;
  /**
   * A toast for this sheet, its `bottom` counted up from the sheet's top edge: it floats over the
   * dim and covers none of the sheet, and screen readers reach it with the sheet.
   */
  toast?: ReactNode;
  testID?: string;
}) {
  const insets = useSafeAreaInsets();
  const { height } = useWindowDimensions();
  const top = insets.top + 10;
  const bottom = Math.max(insets.bottom, 16) + 14;
  const [sheetHeight, setSheetHeight] = useState(0);
  return (
    <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={StyleSheet.absoluteFill}>
      <Animated.View entering={FadeIn.duration(180)} style={[StyleSheet.absoluteFill, styles.dim]}>
        <Pressable
          accessibilityLabel="Close"
          accessibilityRole="button"
          style={StyleSheet.absoluteFill}
          onPress={() => nav.back()}
        />
      </Animated.View>
      {/* The sheet and its toast; screen readers stay in here, never behind it. */}
      <View accessibilityViewIsModal pointerEvents="box-none" style={StyleSheet.absoluteFill}>
        <Animated.View
          entering={SlideInDown.duration(260)}
          accessibilityLabel={label}
          testID={testID}
          onLayout={toast ? (e) => setSheetHeight(e.nativeEvent.layout.height) : undefined}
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
        {toast && sheetHeight > 0 ? (
          <View pointerEvents="box-none" style={[styles.above, { bottom: sheetHeight }]}>
            {toast}
          </View>
        ) : null}
      </View>
    </KeyboardAvoidingView>
  );
}

/** Title in Unbounded 20 with a 40 px close button, centred on each other. */
export function SheetHead({
  title,
  sub,
  onClose = () => nav.back(),
}: {
  title: string;
  sub?: string;
  onClose?: () => void;
}) {
  return (
    <View style={styles.head}>
      <View style={styles.headText}>
        <Text kind="title" style={styles.title} accessibilityRole="header">
          {title}
        </Text>
        {sub ? <Text kind="body" style={[type.secondary, { marginTop: 4 }]}>{sub}</Text> : null}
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

/** The quiet way out under a sheet's pill: "Keep it", "Stay signed in". */
export function SheetLink({ label, onPress, disabled, testID }: { label: string; onPress: () => void; disabled?: boolean; testID?: string }) {
  return (
    <Pressable
      accessibilityRole="button"
      onPress={onPress}
      disabled={disabled}
      hitSlop={{ top: 10, bottom: 10, left: 16, right: 16 }}
      testID={testID}
      style={({ pressed }) => [styles.link, (pressed || disabled) && { opacity: 0.6 }]}
    >
      <Text kind="body" style={styles.linkText}>{label}</Text>
    </Pressable>
  );
}

export const sheetType = StyleSheet.create({
  title: { ...unbounded(20, 25, -0.2), color: colors.text },
});

const styles = StyleSheet.create({
  dim: { backgroundColor: 'rgba(8,8,10,0.66)' },
  link: { marginTop: 14, minHeight: 24, alignSelf: 'center', justifyContent: 'center' },
  linkText: { fontFamily: fonts.manrope700, fontSize: 15, lineHeight: 24, color: colors.text, textAlign: 'center' },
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
  /** A line along the sheet's top edge that a toast sits on. */
  above: { position: 'absolute', left: 0, right: 0, height: 0 },
  content: { paddingHorizontal: layout.side },
  footer: { paddingHorizontal: layout.side, paddingTop: 12 },
  head: { marginTop: 12, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 12 },
  headText: { flex: 1, minWidth: 0 },
  title: sheetType.title,
});
