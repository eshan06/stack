/**
 * The frame every first-run screen shares (approved M6 boards 1 to 7 and 11, onboarding v2
 * boards 1 to 16, commit-version boards 2 to 17): an optional back button with the step bar,
 * content that scrolls when a small phone needs it, and a footer pinned to the bottom holding the
 * main pill and, under it, an optional text link. The content fades out under the footer.
 */
import { LinearGradient } from 'expo-linear-gradient';
import { useState, type ReactNode } from 'react';
import { Pressable, ScrollView, StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { IconButton } from '../../ui/components';
import { keepHyphens } from '../../ui/copy';
import { colors, fonts, layout, tint, type, unbounded } from '../../ui/theme';
import type { Said } from './answers';
import { Text } from '../../ui/Text';

export function Frame({
  back,
  progress,
  children,
  footer,
  overlay,
  testID,
  contentStyle,
  besideBar = false,
  topRight,
  onFooterHeight,
}: {
  back?: { label: string; onPress: () => void };
  /** How far through onboarding this screen is, from 0 to 1, as one continuous bar. */
  progress?: number;
  children: ReactNode;
  /** The pinned pill and its link; Building (onboarding v2 board 11) has none. */
  footer?: ReactNode;
  /** Drawn over everything, such as a toast. */
  overlay?: ReactNode;
  testID?: string;
  contentStyle?: StyleProp<ViewStyle>;
  /** Content starts level with the back button, for a centered top that clears it (board 5). */
  besideBar?: boolean;
  /** A text button at the top right, level with where the back button would be: the paywall's Restore. */
  topRight?: ReactNode;
  /** The pinned footer's height as it lays out, for content sized to the space above it (the paywall's phone). */
  onFooterHeight?: (height: number) => void;
}) {
  const insets = useSafeAreaInsets();
  const [footerHeight, setFooterHeight] = useState(0);
  const barTop = insets.top + 6;
  const hasBar = !!back || progress !== undefined;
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
          {progress !== undefined ? <StepBar fill={progress} /> : null}
        </View>
      ) : null}
      {topRight ? <View style={[styles.topRight, { top: barTop }]}>{topRight}</View> : null}
      {footer ? (
        <View
          style={[styles.footer, { paddingBottom: Math.max(insets.bottom - 4, 16) }]}
          onLayout={(e) => {
            setFooterHeight(e.nativeEvent.layout.height);
            onFooterHeight?.(e.nativeEvent.layout.height);
          }}
        >
          <LinearGradient pointerEvents="none" colors={[tint(colors.background, 0), colors.background]} style={styles.fade} />
          {footer}
        </View>
      ) : null}
      {overlay}
    </View>
  );
}

/**
 * One continuous bar (onboarding v2): no "N of 10", since a count that long reads as a chore,
 * while the bar still shows the way through moving.
 */
function StepBar({ fill }: { fill: number }) {
  const pct = Math.round(Math.min(1, Math.max(0, fill)) * 100);
  return (
    <View
      style={styles.step}
      accessible
      accessibilityRole="progressbar"
      accessibilityLabel="Setup progress"
      accessibilityValue={{ min: 0, max: 100, now: pct }}
      testID="step-bar"
    >
      <View style={[styles.stepFill, { width: `${pct}%` }]} />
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
      <Text kind="body" style={styles.linkText}>{label}</Text>
    </Pressable>
  );
}

/**
 * A footer link asked as a question: "Sign in later? Skip", "Already have an account? Sign in".
 * The question in muted text and the action in bold, underlined, as one run of text with a real
 * space between them, so the space always shows and the line wraps as one at large text sizes.
 * The whole line is the button.
 */
export function FooterAsk({ question, action, onPress, disabled, testID }: { question: string; action: string; onPress: () => void; disabled?: boolean; testID?: string }) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`${question} ${action}`}
      onPress={onPress}
      disabled={disabled}
      hitSlop={10}
      testID={testID}
      style={({ pressed }) => [styles.link, styles.askLink, (pressed || disabled) && { opacity: 0.6 }]}
    >
      <Text kind="body" style={[styles.linkText, styles.askText]}>
        <Text kind="body" style={styles.askQuestion}>{question}</Text> <Text kind="body" style={styles.askAction}>{action}</Text>
      </Text>
    </Pressable>
  );
}

/** The screen's heading and the line under it. */
export function Heading({ title, body, center, style }: { title: string; body?: string; center?: boolean; style?: StyleProp<ViewStyle> }) {
  return (
    <View style={style}>
      <Text kind="title" style={[type.screenTitle, center && styles.center]} accessibilityRole="header">
        {title}
      </Text>
      {body ? <Text kind="body" style={[type.body, styles.body, center && styles.center]}>{body}</Text> : null}
    </View>
  );
}

/**
 * A question asked by the mascot (approved commit-version boards 4 to 10): the mascot on the
 * left, its line in a speech bubble on the right. The line is the question until something is
 * picked, then the pick said back. `every` is each line the screen can say: laid out unseen
 * under the one showing, they make the bubble as tall as the tallest on this phone, so the
 * bubble keeps one size and the answers under it never move under a finger. A shorter line
 * leaves room at the bubble's foot, never a gap above the answers.
 */
export function Says({ asking, said, every, mascot }: { asking: Said; said: Said | null; every: readonly Said[]; mascot: ReactNode }) {
  return (
    <View style={styles.says}>
      {[asking, ...every].map((line, i) => (
        <View
          key={i}
          style={[styles.saysLayer, i > 0 && styles.saysOver, styles.unseen]}
          pointerEvents="none"
          accessibilityElementsHidden
          importantForAccessibility="no-hide-descendants"
        >
          <Bubble line={line} />
        </View>
      ))}
      <View style={[styles.saysLayer, styles.saysOver, styles.saysShown]}>
        <View style={styles.saysMascot}>{mascot}</View>
        <Bubble line={said ?? asking} testID="says" fill />
      </View>
    </View>
  );
}

function Bubble({ line, testID, fill }: { line: Said; testID?: string; fill?: boolean }) {
  return (
    <View style={[styles.bubble, fill && styles.fill]} testID={testID}>
      <View style={styles.tail} />
      <Text kind="title" style={styles.saysHead} accessibilityRole={testID ? 'header' : undefined} testID={testID && `${testID}-head`}>
        {keepHyphens(line.head)}
      </Text>
      <Text kind="body" style={[type.body, styles.saysBody]} testID={testID && `${testID}-body`}>
        {keepHyphens(line.body)}
      </Text>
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
  // The board's bar: 6 tall, rounded, 4 short of the right edge.
  step: { flex: 1, height: 6, marginRight: 4, borderRadius: 999, backgroundColor: colors.line, overflow: 'hidden' },
  stepFill: { height: '100%', borderRadius: 999, backgroundColor: colors.good },
  topRight: { position: 'absolute', right: layout.side, height: layout.iconButton, justifyContent: 'center' },
  footer: { position: 'absolute', left: 0, right: 0, bottom: 0, paddingHorizontal: layout.side, backgroundColor: colors.background },
  fade: { position: 'absolute', left: 0, right: 0, top: -32, height: 32 },
  link: { marginTop: 18, minHeight: 24, alignSelf: 'center', justifyContent: 'center' },
  linkText: { fontFamily: fonts.manrope700, fontSize: 15, color: colors.text },
  // At large text sizes the line wraps, so it grows past the link's usual 24.
  askLink: { height: undefined, minHeight: 24 },
  askText: { textAlign: 'center' },
  askQuestion: { color: colors.muted },
  askAction: { fontFamily: fonts.manrope800, textDecorationLine: 'underline' },
  body: { marginTop: 10 },
  center: { textAlign: 'center' },
  // The boards' bubble row: the mascot 70 wide, 6 out past the content's edge and 4 down; the
  // bubble 80 in, padded 14, 16 and 15, its tail a 14 px square turned 45 degrees, 34 down.
  // Layers side by side, each pulled back over the one before, make the row as tall as the
  // tallest line it can say.
  says: { flexDirection: 'row', alignItems: 'flex-start' },
  saysLayer: { width: '100%', minHeight: 96, paddingLeft: 80 },
  saysOver: { marginLeft: '-100%' },
  saysShown: { alignSelf: 'stretch' },
  unseen: { opacity: 0 },
  fill: { flexGrow: 1 },
  saysMascot: { position: 'absolute', left: -6, top: 4 },
  bubble: { paddingTop: 14, paddingHorizontal: 16, paddingBottom: 15, borderRadius: 20, backgroundColor: colors.surface2 },
  tail: { position: 'absolute', left: -6, top: 34, width: 14, height: 14, borderRadius: 3, backgroundColor: colors.surface2, transform: [{ rotate: '45deg' }] },
  // The boards' line heights exactly: 1.25 and 1.45 of the size.
  saysHead: { ...unbounded(19, 23.75, -0.38), color: colors.text },
  saysBody: { marginTop: 6, lineHeight: 21.75 },
});
