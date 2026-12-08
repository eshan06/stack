/** Tiles and rows for the onboarding questions (approved M6 boards 3a to 4b) and Home's start list. */
import type { ReactNode } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import type { Goal, Kind } from '../../core/onboarding';
import { Icon, type IconName } from '../../ui/Icon';
import { Swatch, type SwatchForm } from '../../ui/Swatch';
import { colors, tint, type } from '../../ui/theme';

/** Onboarding's steps after Welcome: the scan, what you take, what you avoid, what you are after. */
export const STEPS = 4;

export const KIND_COPY: Record<Kind, { title: string; detail: string; form: SwatchForm; seed: string }> = {
  powder: { title: 'Protein powder', detail: 'Whey, casein or plant', form: 'tub', seed: 'gold standard whey' },
  bar: { title: 'Protein bars', detail: 'And protein snacks', form: 'wrapper', seed: 'quest bar' },
  shake: { title: 'Ready-to-drink shakes', detail: 'Bottles, cans and cartons', form: 'can', seed: 'slate milk' },
  preworkout: { title: 'Pre-workout', detail: 'Caffeine, blends, banned stimulants', form: 'can', seed: 'bucked up' },
  other: { title: 'Other supplements', detail: 'Creatine, aminos, vitamins', form: 'tub', seed: 'creatine' },
};

type Look = { icon: IconName; color: string; title: string; detail: string; tag: string };

/** "What are you after?" (board 4b), and each goal's tag on the estimate (board 5). */
export const GOAL_COPY: Record<Goal, Look> = {
  feel: { icon: 'heart', color: colors.good, title: 'Feel better day to day', detail: 'Fewer additives, dyes and sweeteners', tag: 'Feel better' },
  lean: { icon: 'target', color: colors.caution, title: 'Look leaner', detail: 'Less added sugar, more protein per calorie', tag: 'Look leaner' },
  energy: { icon: 'flash', color: colors.bad, title: 'More energy to train', detail: 'Pre-workouts that pass the safety checks', tag: 'More energy' },
  muscle: { icon: 'dumbbell', color: colors.good, title: 'Recover and build muscle', detail: 'More protein, from better sources', tag: 'Build muscle' },
};

/** The estimate's row for the avoid list, and for anything no goal covers. */
export const FACT_LOOK: Record<'avoid' | 'other', Pick<Look, 'icon' | 'color' | 'tag'>> = {
  avoid: { icon: 'ban', color: colors.good, tag: 'Avoid list' },
  other: { icon: 'check', color: colors.good, tag: 'Also better' },
};

export function KindSwatch({ kind }: { kind: Kind }) {
  const k = KIND_COPY[kind];
  return <Swatch seed={k.seed} form={k.form} size="small" />;
}

/** The 26 px tick box: Sage with an Ink tick when picked, an outline when not. */
export function CheckBox({ on }: { on: boolean }) {
  return on ? (
    <View style={[styles.box, styles.boxOn]}>
      <Icon name="check" size={16} color={colors.ink} strokeWidth={3} />
    </View>
  ) : (
    <View style={[styles.box, styles.boxOff]} />
  );
}

/** A row you tick: its lead, title and detail, and the box on the right. */
export function CheckRow({
  lead,
  title,
  detail,
  on,
  onPress,
  first,
  height = 62,
  role = 'checkbox',
  testID,
}: {
  lead: ReactNode;
  title: string;
  detail: string;
  on: boolean;
  onPress?: () => void;
  first?: boolean;
  height?: number;
  /** A row that opens something rather than ticking itself says so. */
  role?: 'checkbox' | 'button';
  testID?: string;
}) {
  return (
    <Pressable
      accessibilityRole={role}
      accessibilityState={role === 'checkbox' ? { checked: on, disabled: !onPress } : { disabled: !onPress }}
      accessibilityLabel={`${title}. ${detail}`}
      onPress={onPress}
      disabled={!onPress}
      testID={testID}
      style={({ pressed }) => [styles.row, { minHeight: height }, !first && styles.divider, pressed && { opacity: 0.7 }]}
    >
      {lead}
      <View style={styles.text}>
        <Text style={type.rowTitle}>{title}</Text>
        <Text style={[type.secondary, styles.detail]}>{detail}</Text>
      </View>
      <CheckBox on={on} />
    </Pressable>
  );
}

/**
 * A tile you tick (boards 3a to 4b): its own rounded card, lit Sage with a 2 px Sage edge and a
 * ticked box when picked. Still: the tap only changes the state.
 */
export function PickTile({
  lead,
  title,
  detail,
  on,
  onPress,
  height = 60,
  testID,
}: {
  lead: ReactNode;
  title: string;
  detail: string;
  on: boolean;
  onPress: () => void;
  height?: number;
  testID?: string;
}) {
  return (
    <Pressable
      accessibilityRole="checkbox"
      accessibilityState={{ checked: on }}
      accessibilityLabel={`${title}. ${detail}`}
      onPress={onPress}
      testID={testID}
      style={({ pressed }) => [styles.tile, { minHeight: height }, on && styles.tileOn, pressed && { opacity: 0.7 }]}
    >
      {lead}
      <View style={styles.text}>
        <Text style={type.rowTitle}>{title}</Text>
        <Text style={[type.secondary, styles.detail]}>{detail}</Text>
      </View>
      <CheckBox on={on} />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 11 },
  divider: { borderTopWidth: 1, borderTopColor: colors.line },
  text: { flex: 1, minWidth: 0 },
  detail: { marginTop: 2 },
  box: { width: 26, height: 26, borderRadius: 8, alignItems: 'center', justifyContent: 'center' },
  boxOn: { backgroundColor: colors.good },
  boxOff: { borderWidth: 1.5, borderColor: '#55575D' },
  // The 2 px edge is always there (clear when off), so ticking never moves the content.
  tile: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingVertical: 8,
    paddingHorizontal: 12,
    borderRadius: 16,
    borderWidth: 2,
    borderColor: 'transparent',
    backgroundColor: colors.surface,
  },
  tileOn: { backgroundColor: tint(colors.good, 0.1), borderColor: colors.good },
});
