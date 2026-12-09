/** Milestone 2 building blocks, sized from the approved designs (data/stack-m2-clean-score/design). */
import type { ReactNode } from 'react';
import { Pressable, StyleSheet, Switch, View, type StyleProp, type TextStyle, type ViewStyle } from 'react-native';

import type { Level } from '../core/clean';
import type { EvidenceGrade } from '../core/rules';
import { EVIDENCE_GRADES } from '../core/rules';
import { TintIcon } from './components';
import { Icon, type IconName } from './Icon';
import { colors, fonts, pillBox, tint, type } from './theme';
import { Text, useAccessibilityText } from './Text';

export const GRADE_NAMES: Record<EvidenceGrade, string> = {
  opinion: 'Opinion',
  weak: 'Weak',
  moderate: 'Moderate',
  strong: 'Strong',
};

export function Chevron() {
  return <Icon name="chevron" size={18} color={colors.chevron} strokeWidth={2.4} />;
}

export function Dot({ color, size = 10 }: { color: string; size?: number }) {
  return <View style={{ width: size, height: size, borderRadius: 999, backgroundColor: color }} />;
}

/** Points on the right of a row: "−15" in the row's colour, "0" muted. */
export function Points({ text, color }: { text: string; color: string }) {
  return <Text kind="body" style={[styles.points, { color }]}>{text}</Text>;
}

/** Small capsule, as in "YOUR LIST". */
export function Badge({ text, color = colors.caution }: { text: string; color?: string }) {
  return (
    <View style={[styles.badge, { backgroundColor: tint(color, 0.16) }]}>
      <Text kind="label" style={[styles.badgeText, { color }]}>{text}</Text>
    </View>
  );
}

/** Low, Medium, High: FDA's front-of-pack bands, one lit segment. */
export function LevelMeter({ level }: { level: Level }) {
  const levels: Level[] = ['low', 'medium', 'high'];
  const lit = [colors.good, colors.caution, colors.bad];
  return (
    <View
      accessible
      accessibilityRole="image"
      accessibilityLabel={level.charAt(0).toUpperCase() + level.slice(1)}
      style={styles.levelMeter}
    >
      {levels.map((l, i) => (
        <View key={l} style={[styles.levelSeg, { backgroundColor: l === level ? lit[i] : colors.line }]} />
      ))}
    </View>
  );
}

/** Four small squares, lit up to the evidence grade. */
export function GradeMini({ grade }: { grade: EvidenceGrade }) {
  const upTo = EVIDENCE_GRADES.indexOf(grade);
  return (
    <View
      accessible
      accessibilityRole="image"
      accessibilityLabel={`Evidence: ${GRADE_NAMES[grade]}`}
      style={styles.gradeMini}
    >
      {EVIDENCE_GRADES.map((g, i) => (
        <View key={g} style={[styles.gradeSquare, { backgroundColor: i <= upTo ? colors.text : colors.line }]} />
      ))}
    </View>
  );
}

/** The flag detail's evidence meter: four bars with their names under them. */
export function GradeMeter({ grade }: { grade: EvidenceGrade }) {
  const upTo = EVIDENCE_GRADES.indexOf(grade);
  return (
    <View>
      <View
        accessible
        accessibilityRole="image"
        accessibilityLabel={`Evidence grade: ${GRADE_NAMES[grade]}`}
        style={styles.meterRow}
      >
        {EVIDENCE_GRADES.map((g, i) => (
          <View key={g} style={[styles.meterBar, { backgroundColor: i <= upTo ? colors.text : colors.line }]} />
        ))}
      </View>
      <View
        style={[styles.meterRow, { marginTop: 8 }]}
        importantForAccessibility="no-hide-descendants"
        accessibilityElementsHidden
      >
        {EVIDENCE_GRADES.map((g) => (
          <Text kind="body" key={g} style={[styles.meterLabel, { color: g === grade ? colors.text : colors.muted }]}>
            {GRADE_NAMES[g]}
          </Text>
        ))}
      </View>
    </View>
  );
}

/** The phone's own switch, in Sage. */
export function Toggle({
  value,
  onChange,
  label,
  testID,
}: {
  value: boolean;
  onChange: (on: boolean) => void;
  label: string;
  testID?: string;
}) {
  return (
    <Switch
      value={value}
      onValueChange={onChange}
      accessibilityLabel={label}
      testID={testID}
      trackColor={{ false: colors.line, true: colors.good }}
      thumbColor={colors.text}
      ios_backgroundColor={colors.line}
    />
  );
}

/** A card row that opens something: 1 px Line divider above every row but the first. */
export function PressRow({
  children,
  onPress,
  first,
  height = 52,
  label,
  role = 'button',
  testID,
  style,
}: {
  children: ReactNode;
  onPress?: () => void;
  first?: boolean;
  height?: number;
  label?: string;
  role?: 'button' | 'link';
  testID?: string;
  style?: StyleProp<ViewStyle>;
}) {
  return (
    <Pressable
      accessibilityRole={role}
      accessibilityLabel={label}
      onPress={onPress}
      disabled={!onPress}
      testID={testID}
      style={({ pressed }) => [
        styles.row,
        { minHeight: height },
        !first && styles.divider,
        pressed && { opacity: 0.6 },
        style,
      ]}
    >
      {children}
    </Pressable>
  );
}

/** Profile row: tinted icon, title and detail, optional value and chevron. */
export function NavRow({
  icon,
  title,
  detail,
  value,
  onPress,
  first,
  danger,
  action,
  testID,
}: {
  icon: IconName;
  title: string;
  detail: string;
  value?: string;
  onPress: () => void;
  first?: boolean;
  danger?: boolean;
  /** Does something here (Restore, a system sheet) instead of opening a screen: no chevron. */
  action?: boolean;
  testID?: string;
}) {
  return (
    <PressRow first={first} height={62} onPress={onPress} testID={testID}>
      <TintIcon icon={icon} color={colors.muted} alpha={0.12} size={36} iconSize={18} strokeWidth={2} />
      <View style={styles.text}>
        <Text kind="body" style={[type.rowTitle, danger && { color: colors.bad }]}>{title}</Text>
        <Text kind="body" style={type.secondary}>{detail}</Text>
      </View>
      {value ? <Text kind="body" style={type.secondary}>{value}</Text> : null}
      {danger || action ? null : <Chevron />}
    </PressRow>
  );
}

/**
 * A row's name with a short muted detail on its right ("Read the full method ... v1.2"), taking
 * the room between the row's icon and chevron. At the standard sizes the two texts are the row's
 * own children, laid out exactly as the design has them; at the accessibility sizes the detail goes
 * under the name, which keeps the name's words whole.
 */
export function NameAndDetail({ name, detail, nameStyle }: { name: string; detail: string; nameStyle?: StyleProp<TextStyle> }) {
  const big = useAccessibilityText();
  const texts = (
    <>
      <Text kind="body" style={[type.rowTitle, !big && styles.text, nameStyle]}>{name}</Text>
      <Text kind="body" style={type.secondary}>{detail}</Text>
    </>
  );
  return big ? <View style={styles.text}>{texts}</View> : texts;
}

/** A section label with a muted note on the right: "STARTS AT 100 ... Per serving". */
export function LabelRow({ label, aside, style }: { label: string; aside: string; style?: StyleProp<ViewStyle> }) {
  return (
    <View style={[styles.labelRow, useAccessibilityText() && styles.labelRowWrap, style]}>
      <Text kind="label" style={[type.label, styles.shrink]}>{label.toUpperCase()}</Text>
      <Text kind="body" style={type.secondary}>{aside}</Text>
    </View>
  );
}

/** Progress bar for the Gains parts. */
export function Bar({ fraction, color }: { fraction: number; color: string }) {
  return (
    <View style={styles.barTrack}>
      <View
        style={[
          styles.barFill,
          { width: `${Math.round(Math.max(0, Math.min(1, fraction)) * 100)}%`, backgroundColor: color },
        ]}
      />
    </View>
  );
}

export const partStyles = StyleSheet.create({
  text: { flex: 1, minWidth: 0 },
});

const styles = StyleSheet.create({
  points: { fontFamily: fonts.manrope800, fontSize: 15, fontVariant: ['tabular-nums'] },
  badge: { ...pillBox(20, { fontSize: 11 }), paddingHorizontal: 8, borderRadius: 999, justifyContent: 'center' },
  badgeText: { fontFamily: fonts.manrope800, fontSize: 11, letterSpacing: 0.66 },
  levelMeter: { flexDirection: 'row', gap: 3 },
  levelSeg: { width: 14, height: 4, borderRadius: 2 },
  gradeMini: { flexDirection: 'row', gap: 2 },
  gradeSquare: { width: 8, height: 8, borderRadius: 2 },
  meterRow: { flexDirection: 'row', gap: 4 },
  meterBar: { flex: 1, height: 6, borderRadius: 999 },
  meterLabel: { flex: 1, textAlign: 'center', fontFamily: fonts.manrope800, fontSize: 11 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 12 },
  divider: { borderTopWidth: 1, borderTopColor: colors.line },
  text: { flex: 1, minWidth: 0 },
  labelRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'baseline' },
  // At the accessibility sizes the aside goes under a label too long to share its line.
  labelRowWrap: { flexWrap: 'wrap', columnGap: 12 },
  shrink: { flexShrink: 1 },
  barTrack: { height: 6, borderRadius: 999, backgroundColor: colors.line, overflow: 'hidden' },
  barFill: { height: '100%', borderRadius: 999 },
});
