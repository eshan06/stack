/**
 * The frame every first-run screen shares (approved M6 boards 1 to 7 and 11): an optional back
 * button with the step bar, content that scrolls when a small phone needs it, and a footer
 * pinned to the bottom holding the main pill and, under it, an optional text link. The content
 * fades out under the footer.
 */
import { LinearGradient } from 'expo-linear-gradient';
import { useState, type ReactNode } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View, type StyleProp, type ViewStyle } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { IconButton } from '../../ui/components';
import { colors, fonts, layout, tint, type } from '../../ui/theme';

export function Frame({
  back,
  step,
  children,
  footer,
  overlay,
  testID,
  contentStyle,
  besideBar = false,
}: {
  back?: { label: string; onPress: () => void };
  /** "1 of 2" with its bar. */
  step?: { at: number; of: number };
  children: ReactNode;
  footer: ReactNode;
  /** Drawn over everything, such as a toast. */
  overlay?: ReactNode;
  testID?: string;
  contentStyle?: StyleProp<ViewStyle>;
  /** Content starts level with the back button, for a centered top that clears it (board 5). */
  besideBar?: boolean;
}) {
  const insets = useSafeAreaInsets();
  const [footerHeight, setFooterHeight] = useState(0);
  const barTop = insets.top + 6;
  const hasBar = !!back || !!step;
  const contentTop = hasBar && !besideBar ? barTop + layout.iconButton + 16 : barTop;
  // Solid behind the status bar and the step bar, then a fade down to where the content starts,
  // so scrolled content never draws through them and the top of the scroll is unchanged.
  const backing = hasBar && !besideBar ? barTop + layout.iconButton : insets.top;
  return (
    <View style={styles.screen} testID={testID}>
      <ScrollView
        bounces={false}
        showsVerticalScrollIndicator={false}
        contentContainerStyle={[
          styles.content,
          { paddingTop: contentTop, paddingBottom: footerHeight + 16 },
          contentStyle,
        ]}
      >
        {children}
      </ScrollView>
      <View pointerEvents="none" style={[styles.topBacking, { height: backing }]} testID="top-backing">
        <LinearGradient
          pointerEvents="none"
          colors={[colors.background, tint(colors.background, 0)]}
          style={[styles.topFade, { top: backing, height: contentTop - backing }]}
        />
      </View>
      {hasBar ? (
        <View style={[styles.bar, { top: barTop }]}>
          {back ? (
            <IconButton icon="back" label={back.label} strokeWidth={2.2} onPress={back.onPress} testID="back" />
          ) : (
            <View style={styles.barSpacer} />
          )}
          {step ? <StepBar at={step.at} of={step.of} /> : null}
        </View>
      ) : null}
      <View
        style={[styles.footer, { paddingBottom: Math.max(insets.bottom - 4, 16) }]}
        onLayout={(e) => setFooterHeight(e.nativeEvent.layout.height)}
      >
        <LinearGradient pointerEvents="none" colors={[tint(colors.background, 0), colors.background]} style={styles.fade} />
        {footer}
      </View>
      {overlay}
    </View>
  );
}

function StepBar({ at, of }: { at: number; of: number }) {
  return (
    <View
      style={styles.step}
      accessible
      accessibilityRole="progressbar"
      accessibilityLabel={`Step ${at} of ${of}`}
      accessibilityValue={{ min: 1, max: of, now: at }}
    >
      <View style={styles.segments}>
        {Array.from({ length: of }, (_, i) => (
          <View key={i} style={[styles.segment, { backgroundColor: i < at ? colors.good : colors.line }]} />
        ))}
      </View>
      <Text style={[type.secondary, styles.tabular]}>
        {at} of {of}
      </Text>
    </View>
  );
}

/** The text link under a footer's pill: "Restore a purchase", "Not now", "None of these". */
export function FooterLink({ label, onPress, disabled, testID }: { label: string; onPress: () => void; disabled?: boolean; testID?: string }) {
  return (
    <Pressable
      accessibilityRole="button"
      onPress={onPress}
      disabled={disabled}
      hitSlop={10}
      testID={testID}
      style={({ pressed }) => [styles.link, (pressed || disabled) && { opacity: 0.6 }]}
    >
      <Text style={styles.linkText}>{label}</Text>
    </Pressable>
  );
}

/** The screen's heading and the line under it. */
export function Heading({ title, body, center, style }: { title: string; body?: string; center?: boolean; style?: StyleProp<ViewStyle> }) {
  return (
    <View style={style}>
      <Text style={[type.screenTitle, center && styles.center]} accessibilityRole="header">
        {title}
      </Text>
      {body ? <Text style={[type.body, styles.body, center && styles.center]}>{body}</Text> : null}
    </View>
  );
}

/**
 * A question's heading (boards 3a to 4b): the title, kept clear of the mascot's reaction on the
 * right, then the line under it at full width, 72 below the title's top as the boards place it.
 */
export function QuestionHeading({ title, body, mascot }: { title: string; body: string; mascot: ReactNode }) {
  return (
    <View>
      <View style={styles.questionMascot}>{mascot}</View>
      <View style={styles.questionTitle}>
        <Text style={type.screenTitle} accessibilityRole="header">
          {title}
        </Text>
      </View>
      <Text style={[type.body, styles.questionBody]}>{body}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.background },
  content: { flexGrow: 1, paddingHorizontal: layout.side },
  bar: { position: 'absolute', left: layout.side, right: layout.side, flexDirection: 'row', alignItems: 'center', gap: 16 },
  topBacking: { position: 'absolute', left: 0, right: 0, top: 0, backgroundColor: colors.background },
  topFade: { position: 'absolute', left: 0, right: 0 },
  barSpacer: { width: layout.iconButton, height: layout.iconButton },
  step: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: 16 },
  segments: { flex: 1, flexDirection: 'row', gap: 6 },
  segment: { flex: 1, height: 5, borderRadius: 999 },
  tabular: { fontVariant: ['tabular-nums'] },
  footer: { position: 'absolute', left: 0, right: 0, bottom: 0, paddingHorizontal: layout.side, backgroundColor: colors.background },
  fade: { position: 'absolute', left: 0, right: 0, top: -32, height: 32 },
  link: { marginTop: 18, height: 24, alignSelf: 'center', justifyContent: 'center' },
  linkText: { fontFamily: fonts.manrope700, fontSize: 15, color: colors.text },
  body: { marginTop: 10 },
  center: { textAlign: 'center' },
  // The board's mascot sits 16 from the screen's edge and 8 above the title.
  questionMascot: { position: 'absolute', right: -4, top: -8 },
  questionTitle: { marginRight: 96, minHeight: 58 },
  questionBody: { marginTop: 14 },
});
