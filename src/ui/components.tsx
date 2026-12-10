/** Small building blocks shared by the screens, sized from the design handoff. */
import { useCallback, useState, type ReactNode } from 'react';
import {
  Pressable,
  StyleSheet,
  Text,
  View,
  type LayoutChangeEvent,
  type StyleProp,
  type TextLayoutEvent,
  type TextStyle,
  type ViewStyle,
} from 'react-native';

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
 * The most a pill label grows with the system text size: twice its 16 pt, which is the first
 * accessibility size (AX2). Larger settings keep that size, and the label wraps instead.
 */
export const PILL_MAX_FONT_SCALE = 2;

/**
 * The primary 56 px pill: Text background, Ink label. `color` changes the fill (Terracotta
 * for "Delete my data") and `labelColor` the label and icons (sage on a sage tint for "In your
 * stack"); disabled pills use Surface 2 with a muted label.
 *
 * The pill is at least 56 px tall and grows when large text wraps the label, so the whole label
 * always shows. At the default text size it is one line, exactly 56 px.
 */
export function PillButton({
  label,
  onPress,
  color = colors.text,
  labelColor = colors.ink,
  disabled,
  selected,
  icon,
  iconAfter,
  role = 'button',
  accessibilityLabel,
  style,
  onLayout,
  testID,
}: {
  label: string;
  onPress: () => void;
  color?: string;
  labelColor?: string;
  /** A toggle that is on, such as "In your stack". */
  selected?: boolean;
  /** What VoiceOver says, when it is more than the label. */
  accessibilityLabel?: string;
  /** An icon before the label (Snap the label's camera). */
  icon?: IconName;
  /** An icon after the label (a link's external mark). */
  iconAfter?: IconName;
  role?: 'button' | 'link';
  disabled?: boolean;
  style?: StyleProp<ViewStyle>;
  /** Reports the pill's size, which grows when large text wraps the label. */
  onLayout?: (e: LayoutChangeEvent) => void;
  testID?: string;
}) {
  return (
    <Pressable
      accessibilityRole={role}
      accessibilityLabel={accessibilityLabel}
      onLayout={onLayout}
      accessibilityState={selected === undefined ? { disabled: !!disabled } : { disabled: !!disabled, selected }}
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
      {icon ? <Icon name={icon} size={20} color={labelColor} strokeWidth={2.2} /> : null}
      <PillLabel label={label} color={disabled ? colors.muted : labelColor} />
      {iconAfter ? <Icon name={iconAfter} size={16} color={labelColor} strokeWidth={2.4} /> : null}
    </Pressable>
  );
}

/**
 * A pill's label. It never truncates: large text wraps it onto more lines, centred. A label on
 * one line keeps the plain layout, since centring it moves the glyphs by a fraction of a pixel.
 * `textStyle` sizes a smaller pill's label, such as Home's 48 px card pill.
 */
export function PillLabel({ label, color, textStyle }: { label: string; color: string; textStyle?: StyleProp<TextStyle> }) {
  const [wrapped, setWrapped] = useState(false);
  const onTextLayout = useCallback((e: TextLayoutEvent) => {
    const next = e.nativeEvent.lines.length > 1;
    setWrapped((prev) => (prev === next ? prev : next));
  }, []);
  return (
    <Text
      style={[type.button, textStyle, styles.pillLabel, { color }, wrapped && styles.pillLabelWrapped]}
      maxFontSizeMultiplier={PILL_MAX_FONT_SCALE}
      onTextLayout={onTextLayout}
    >
      {label}
    </Text>
  );
}

/** A pill with a 1.5 px outline and no fill: the second button of an empty state and Share. */
export function OutlinePill({ label, onPress, style, testID }: { label: string; onPress: () => void; style?: StyleProp<ViewStyle>; testID?: string }) {
  return (
    <Pressable
      accessibilityRole="button"
      onPress={onPress}
      testID={testID}
      style={({ pressed }) => [styles.pill, styles.outline, pressed && { opacity: 0.7 }, style]}
    >
      <PillLabel label={label} color={colors.text} />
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
  testID,
}: {
  children: ReactNode;
  first?: boolean;
  height?: number;
  style?: StyleProp<ViewStyle>;
  testID?: string;
}) {
  return (
    <View style={[styles.row, { minHeight: height }, !first && styles.rowDivider, style]} testID={testID}>
      {children}
    </View>
  );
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
    minHeight: layout.pillHeight,
    paddingHorizontal: 24,
    // Room above and below a label that large text wraps; a one-line label stays 56 px tall.
    paddingVertical: 12,
    borderRadius: 999,
    backgroundColor: colors.text,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
  },
  outline: { backgroundColor: 'transparent', borderWidth: 1.5, borderColor: '#45474D' },
  // Shrinks to the pill's width so a long label wraps rather than running out of it.
  pillLabel: { flexShrink: 1, fontVariant: ['tabular-nums'] },
  pillLabelWrapped: { textAlign: 'center' },
  tintIcon: { borderRadius: 999, alignItems: 'center', justifyContent: 'center' },
  card: { backgroundColor: colors.surface, borderRadius: layout.cardRadius, paddingHorizontal: 14, paddingVertical: 4 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 12 },
  rowDivider: { borderTopWidth: 1, borderTopColor: colors.line },
  rowText: { flex: 1, minWidth: 0 },
});
