/**
 * Pieces the milestone 5 screens share, sized from the approved boards
 * (data/stack-m5-your-stack/design): the tab screens' header, product rows, score numbers and
 * the bottom fade behind the tab bar.
 */
import { LinearGradient } from 'expo-linear-gradient';
import type { ReactNode } from 'react';
import { Pressable, StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { bandFor } from '../../core/gains';
import { IconButton, OutlinePill, PillButton } from '../../ui/components';
import type { IconName } from '../../ui/Icon';
import { Mascot, type MascotFace } from '../../ui/Mascot';
import { Chevron } from '../../ui/parts';
import { Swatch, type SwatchForm } from '../../ui/Swatch';
import { bandColor, colors, fonts, layout, tint, type, unbounded } from '../../ui/theme';
import { nav } from '../../ui/nav';
import { Text, useAccessibilityText } from '../../ui/Text';

export function scoreColor(score: number): string {
  return bandColor[bandFor(score)];
}

/** A score in Unbounded 600, in its band's colour unless `color` says otherwise. */
export function Score({ value, size = 16, color, testID }: { value: number; size?: number; color?: string; testID?: string }) {
  return (
    <Text kind="title" testID={testID} style={[unbounded(size, Math.round(size * 1.24)), styles.tabular, { color: color ?? scoreColor(value) }]}>
      {value}
    </Text>
  );
}

/** Where a tab screen's content starts: the header's top, as the result screens' top bar. */
export function useHeaderTop(): number {
  const insets = useSafeAreaInsets();
  return insets.top + 6;
}

/** Profile and settings, top right on Home and Swaps. */
export const PROFILE_BUTTON = {
  icon: 'user',
  label: 'Profile and settings',
  onPress: () => nav.push('/profile'),
  testID: 'open-profile',
} as const;

/** The tab screens' header: the date over an Unbounded 24 title, a 40 px round button on the right. */
export function TabHeader({
  date,
  title,
  button,
}: {
  date: string;
  title: string;
  button?: { icon: IconName; label: string; onPress: () => void; testID: string };
}) {
  return (
    <View style={styles.header}>
      <View style={styles.headerText}>
        <Text kind="body" style={styles.date}>{date}</Text>
        <Text kind="title" style={[type.screenTitle, styles.title]} accessibilityRole="header">
          {title}
        </Text>
      </View>
      {button ? <IconButton size={40} iconSize={18} {...button} /> : null}
    </View>
  );
}

/**
 * A product in a list: its package, title over a second line, and its Clean score. The title
 * stays on one line and ends with an ellipsis, so every row is the same height.
 */
export function ProductRow({
  seed,
  form,
  title,
  detail,
  score,
  muted,
  onPress,
  first,
  height = 58,
  below,
  right,
  chevron = true,
  label,
  testID,
}: {
  seed: string;
  form: SwatchForm;
  title: string;
  detail: ReactNode;
  score?: number | null;
  /** A repeat scan: the score shows muted, as it does not count again. */
  muted?: boolean;
  onPress?: () => void;
  first?: boolean;
  height?: number;
  /** A line under the second line, such as "Swapped for ...". */
  below?: ReactNode;
  /** Replaces the score on the right. */
  right?: ReactNode;
  /** The chevron after a row that opens something; off when `right` is the row's action. */
  chevron?: boolean;
  label?: string;
  testID?: string;
}) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      onPress={onPress}
      disabled={!onPress}
      testID={testID}
      style={({ pressed }) => [styles.row, { minHeight: height }, !first && styles.divider, pressed && { opacity: 0.6 }]}
    >
      <Swatch seed={seed} size="small" form={form} />
      <View style={styles.rowText}>
        <Text kind="body" style={[type.rowTitle, styles.rowTitle]} lines={1}>
          {title}
        </Text>
        {typeof detail === 'string' ? (
          <Text kind="body" style={[type.secondary, styles.tabular]} lines={1}>
            {detail}
          </Text>
        ) : (
          detail
        )}
        {below}
      </View>
      {right ?? (score === null || score === undefined ? null : <Score value={score} color={muted ? colors.muted : undefined} />)}
      {onPress && chevron ? <Chevron /> : null}
    </Pressable>
  );
}

/** A Surface card holding rows, as the design's `.card`. */
export function ListCard({ children, style }: { children: ReactNode; style?: StyleProp<ViewStyle> }) {
  return <View style={[styles.card, style]}>{children}</View>;
}

/** A section label with an optional link on its right ("See all", "Edit"). */
export function SectionHead({
  label,
  link,
  aside,
  style,
}: {
  label: string;
  link?: { text: string; onPress: () => void; testID?: string };
  /** Plain text on the right, such as "Stack score 93". */
  aside?: string;
  style?: StyleProp<ViewStyle>;
}) {
  return (
    <View style={[styles.sectionHead, useAccessibilityText() && styles.sectionHeadWrap, style]}>
      <Text kind="label" style={[type.label, styles.shrink]}>{label}</Text>
      {link ? (
        <Pressable accessibilityRole="button" onPress={link.onPress} hitSlop={10} testID={link.testID}>
          {({ pressed }) => <Text kind="body" style={[styles.link, pressed && { opacity: 0.6 }]}>{link.text}</Text>}
        </Pressable>
      ) : aside ? (
        <Text kind="body" style={[styles.aside]}>{aside}</Text>
      ) : null}
    </View>
  );
}

/**
 * An empty screen (boards 7a to 7e): the mascot, a title, one line and up to two buttons, all
 * centred under the header.
 */
export function EmptyState({
  title,
  body,
  face = 'default',
  primary,
  secondary,
  testID,
  children,
}: {
  title: string;
  body: string;
  face?: MascotFace;
  primary?: { label: string; onPress: () => void; testID?: string };
  secondary?: { label: string; onPress: () => void; testID?: string };
  testID?: string;
  children?: ReactNode;
}) {
  return (
    <View style={styles.empty} testID={testID}>
      <Mascot width={face === 'shades' ? 100 : 112} face={face} />
      <View style={styles.emptyText}>
        <Text kind="title" style={styles.emptyTitle} accessibilityRole="header">
          {title}
        </Text>
        <Text kind="body" style={[type.body, styles.emptyBody]}>{body}</Text>
        {primary ? <PillButton {...primary} style={styles.emptyPrimary} /> : null}
        {secondary ? <OutlinePill {...secondary} style={styles.emptySecondary} /> : null}
      </View>
      {children}
    </View>
  );
}

/** The fade behind the tab bar, so rows scroll under it softly. */
export function NavFade() {
  return (
    <LinearGradient
      pointerEvents="none"
      colors={[tint(colors.background, 0), tint(colors.background, 0.92), colors.background]}
      locations={[0, 0.45, 1]}
      style={styles.navFade}
    />
  );
}

const styles = StyleSheet.create({
  tabular: { fontVariant: ['tabular-nums'] },
  header: { flexDirection: 'row', alignItems: 'flex-start', justifyContent: 'space-between', gap: 12 },
  headerText: { flex: 1, minWidth: 0 },
  date: { fontFamily: fonts.manrope700, fontSize: 13, lineHeight: 18, color: colors.muted },
  title: { marginTop: 2 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 12 },
  divider: { borderTopWidth: 1, borderTopColor: colors.line },
  rowText: { flex: 1, minWidth: 0 },
  rowTitle: { lineHeight: 20 },
  card: { backgroundColor: colors.surface, borderRadius: layout.cardRadius, paddingHorizontal: 14, paddingVertical: 4 },
  sectionHead: { flexDirection: 'row', alignItems: 'baseline', justifyContent: 'space-between' },
  // At the accessibility sizes the link goes under a label too long to share its line.
  sectionHeadWrap: { flexWrap: 'wrap', columnGap: 12 },
  shrink: { flexShrink: 1 },
  link: { fontFamily: fonts.manrope700, fontSize: 13, color: colors.muted },
  aside: { fontFamily: fonts.manrope600, fontSize: 12, color: colors.muted, fontVariant: ['tabular-nums'] },
  navFade: { position: 'absolute', left: 0, right: 0, bottom: 0, height: 130 },
  empty: { marginTop: 32, alignItems: 'center' },
  emptyText: { marginTop: 14, paddingHorizontal: 12, alignSelf: 'stretch', alignItems: 'center' },
  emptyTitle: { ...unbounded(22, 26, -0.44), color: colors.text, textAlign: 'center' },
  emptyBody: { marginTop: 10, textAlign: 'center' },
  emptyPrimary: { marginTop: 22, alignSelf: 'stretch' },
  emptySecondary: { marginTop: 12, alignSelf: 'stretch' },
});
