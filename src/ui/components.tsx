/** Small building blocks shared by the screens, sized from the design handoff. */
import type { ReactNode } from 'react';
import { Pressable, StyleSheet, Text, View, type StyleProp, type ViewStyle } from 'react-native';

import { Icon, type IconName } from './Icon';
import { colors, layout, tint, type } from './theme';

/** The four rounded corner brackets of the scanner frame. */
export function Brackets({
  color,
  width = layout.bracketBox.width,
  height = layout.bracketBox.height,
  arm = 40,
  radius = 24,
  style,
}: {
  color: string;
  width?: number;
  height?: number;
  arm?: number;
  radius?: number;
  style?: StyleProp<ViewStyle>;
}) {
  const corner = { position: 'absolute', width: arm, height: arm, borderColor: color } as const;
  return (
    <View pointerEvents="none" style={[{ width, height }, style]}>
      <View style={[corner, { left: 0, top: 0, borderLeftWidth: 4, borderTopWidth: 4, borderTopLeftRadius: radius }]} />
      <View style={[corner, { right: 0, top: 0, borderRightWidth: 4, borderTopWidth: 4, borderTopRightRadius: radius }]} />
      <View style={[corner, { left: 0, bottom: 0, borderLeftWidth: 4, borderBottomWidth: 4, borderBottomLeftRadius: radius }]} />
      <View style={[corner, { right: 0, bottom: 0, borderRightWidth: 4, borderBottomWidth: 4, borderBottomRightRadius: radius }]} />
    </View>
  );
}

/** 44 px round icon button at 10 percent white (40 px with an 18 px icon in sheets). */
export function IconButton({
  icon,
  label,
  onPress,
  disabled,
  strokeWidth = 2,
  size = layout.iconButton,
  iconSize = 20,
  testID,
}: {
  icon: IconName;
  label: string;
  onPress?: () => void;
  disabled?: boolean;
  strokeWidth?: number;
  size?: number;
  iconSize?: number;
  testID?: string;
}) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ disabled: !!disabled }}
      disabled={disabled}
      onPress={onPress}
      hitSlop={6}
      testID={testID}
      style={({ pressed }) => [styles.iconButton, { width: size, height: size }, disabled && { opacity: 0.35 }, pressed && { opacity: 0.7 }]}
    >
      <Icon name={icon} size={iconSize} strokeWidth={strokeWidth} />
    </Pressable>
  );
}

/**
 * The primary 56 px pill: Text background, Ink label. `color` changes the fill (Terracotta
 * for "Delete my data"); disabled pills use Surface 2 with a muted label.
 */
export function PillButton({
  label,
  onPress,
  color = colors.text,
  disabled,
  icon,
  iconAfter,
  role = 'button',
  style,
  testID,
}: {
  label: string;
  onPress: () => void;
  color?: string;
  /** An icon before the label (Snap the label's camera). */
  icon?: IconName;
  /** An icon after the label (a link's external mark). */
  iconAfter?: IconName;
  role?: 'button' | 'link';
  disabled?: boolean;
  style?: StyleProp<ViewStyle>;
  testID?: string;
}) {
  return (
    <Pressable
      accessibilityRole={role}
      accessibilityState={{ disabled: !!disabled }}
      disabled={disabled}
      onPress={onPress}
      testID={testID}
      style={({ pressed }) => [
        styles.pill,
        { backgroundColor: disabled ? colors.surface2 : color },
        pressed && { opacity: 0.85 },
        style,
      ]}
    >
      {icon ? <Icon name={icon} size={20} color={colors.ink} strokeWidth={2.2} /> : null}
      <Text style={[type.button, disabled && { color: colors.muted }, styles.tabular]}>{label}</Text>
      {iconAfter ? <Icon name={iconAfter} size={16} color={colors.ink} strokeWidth={2.4} /> : null}
    </Pressable>
  );
}

/** A round tinted badge holding an icon, as in the permission and not-found rows. */
export function TintIcon({
  icon,
  color = colors.good,
  alpha = 0.14,
  size = 40,
  iconSize = 20,
  strokeWidth = 2.2,
}: {
  icon: IconName;
  color?: string;
  alpha?: number;
  size?: number;
  iconSize?: number;
  strokeWidth?: number;
}) {
  return (
    <View style={[styles.tintIcon, { width: size, height: size, backgroundColor: tint(color, alpha) }]}>
      <Icon name={icon} size={iconSize} color={color} strokeWidth={strokeWidth} />
    </View>
  );
}

export function SectionLabel({ children, style }: { children: string; style?: StyleProp<ViewStyle> }) {
  return (
    <View style={style}>
      <Text style={type.label}>{children.toUpperCase()}</Text>
    </View>
  );
}

/** Surface card with 4 px top and bottom padding; rows inside get 1 px Line dividers. */
export function Card({ children, style }: { children: ReactNode; style?: StyleProp<ViewStyle> }) {
  return <View style={[styles.card, style]}>{children}</View>;
}

export function Row({
  children,
  first,
  height = 52,
  style,
}: {
  children: ReactNode;
  first?: boolean;
  height?: number;
  style?: StyleProp<ViewStyle>;
}) {
  return <View style={[styles.row, { minHeight: height }, !first && styles.rowDivider, style]}>{children}</View>;
}

/** Row title over a muted second line. */
export function RowText({ title, detail }: { title: string; detail?: string }) {
  return (
    <View style={styles.rowText}>
      <Text style={type.rowTitle}>{title}</Text>
      {detail ? <Text style={type.secondary}>{detail}</Text> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  iconButton: {
    width: layout.iconButton,
    height: layout.iconButton,
    borderRadius: 999,
    backgroundColor: 'rgba(255,255,255,0.10)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  pill: {
    height: layout.pillHeight,
    paddingHorizontal: 24,
    borderRadius: 999,
    backgroundColor: colors.text,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
  },
  tintIcon: { borderRadius: 999, alignItems: 'center', justifyContent: 'center' },
  card: { backgroundColor: colors.surface, borderRadius: layout.cardRadius, paddingHorizontal: 14, paddingVertical: 4 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 12 },
  rowDivider: { borderTopWidth: 1, borderTopColor: colors.line },
  rowText: { flex: 1, minWidth: 0 },
  tabular: { fontVariant: ['tabular-nums'] },
});
