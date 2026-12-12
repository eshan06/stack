/**
 * Tiles and rows for the onboarding questions (approved commit-version boards 4 to 10) and Home's
 * start list.
 */
import type { ReactNode } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import Svg, { Circle } from 'react-native-svg';

import type { Blocker, Gender, Goal, Kind, WeeklyTarget, Why, Workouts } from '../../core/onboarding';
import { TintIcon } from '../../ui/components';
import { Icon, type IconName } from '../../ui/Icon';
import { Swatch, type SwatchForm } from '../../ui/Swatch';
import { colors, fonts, tint, type } from '../../ui/theme';
import { Text } from '../../ui/Text';

export const KIND_COPY: Record<Kind, { title: string; detail: string; form: SwatchForm; seed: string }> = {
  powder: { title: 'Protein powder', detail: 'Whey, casein or plant', form: 'tub', seed: 'gold standard whey' },
  bar: { title: 'Protein bars', detail: 'And protein snacks', form: 'wrapper', seed: 'quest bar' },
  shake: { title: 'Ready-to-drink shakes', detail: 'Bottles, cans and cartons', form: 'can', seed: 'slate milk' },
  preworkout: { title: 'Pre-workout', detail: 'Caffeine, blends, banned stimulants', form: 'can', seed: 'bucked up' },
  other: { title: 'Other supplements', detail: 'Creatine, aminos, vitamins', form: 'tub', seed: 'creatine' },
};

type Look = { icon: IconName; color: string; title: string; detail: string };

/** "What are you after?" (board 6). */
export const GOAL_COPY: Record<Goal, Look> = {
  feel: { icon: 'heart', color: colors.good, title: 'Feel better day to day', detail: 'Fewer additives, dyes and sweeteners' },
  lean: { icon: 'target', color: colors.caution, title: 'Look leaner', detail: 'Less added sugar, more protein per calorie' },
  energy: { icon: 'flash', color: colors.bad, title: 'More energy to train', detail: 'Pre-workouts that pass the safety checks' },
  muscle: { icon: 'dumbbell', color: colors.good, title: 'Recover and build muscle', detail: 'More protein, from better sources' },
};

/**
 * "Which fits you?" (onboarding v3 board 3): each answer's tile, a letter or the lock in its
 * circle, and the word the plan's training row starts with (none for prefer not to say).
 */
export const GENDER_COPY: Record<Gender, { title: string; detail?: string; letter?: string; said: string | null }> = {
  male: { title: 'Male', letter: 'M', said: 'Male' },
  female: { title: 'Female', letter: 'F', said: 'Female' },
  unsaid: { title: 'Prefer not to say', detail: 'Your plan works the same', said: null },
};

/**
 * "Why does it matter to you?" (onboarding v3 board 11): each reason's tile, what the plan says
 * it as ("You said you want to feel more confident."), and the words Building and the result
 * give it ("Built for more confidence"). Something else is never said back.
 */
export const WHY_COPY: Record<Why, Look & { want: string | null; built: string | null }> = {
  confident: { icon: 'sun', color: colors.caution, title: 'Feel more confident', detail: 'In how I look and feel', want: 'feel more confident', built: 'Built for more confidence' },
  event: { icon: 'calendar', color: colors.bad, title: 'Something coming up', detail: 'A trip, a meet, a big day', want: "be ready for what's coming up", built: "Built for what's coming up" },
  health: { icon: 'heart', color: colors.good, title: 'Long-term health', detail: 'Habits that last', want: 'stay healthy for the long run', built: 'Built for the long run' },
  perform: { icon: 'dumbbell', color: colors.good, title: 'Perform better', detail: 'Stronger sessions in the gym', want: 'perform better in the gym', built: 'Built for better sessions' },
  other: { icon: 'pencil', color: colors.muted, title: 'Something else', detail: 'My own reason', want: null, built: null },
};

/** "How often do you train?" (board 4): each answer, and how many dots its icon has. */
export const WORKOUT_COPY: Record<Workouts, { title: string; detail: string; dots: 1 | 3 | 6; said: string }> = {
  low: { title: '0 to 2 a week', detail: 'Now and then', dots: 1, said: '0 to 2 workouts a week' },
  mid: { title: '3 to 5 a week', detail: 'Most weeks', dots: 3, said: '3 to 5 workouts a week' },
  high: { title: '6 or more', detail: 'Basically live there', dots: 6, said: '6 or more workouts a week' },
};

/** "How many labels a week?" (board 5): each target, and how hard it is, in a word. */
export const WEEKLY_COPY: Record<WeeklyTarget, { title: string; detail: string }> = {
  3: { title: '3 labels a week', detail: 'Casual' },
  5: { title: '5 labels a week', detail: 'Regular' },
  10: { title: '10 labels a week', detail: 'Serious' },
  all: { title: 'Every label I buy', detail: 'No exceptions' },
};

/**
 * "What's stopping you?" (board 8), what the plan says back to each (board 13), and each one's
 * short name on Building (board 12) and in the mascot's line.
 */
export const BLOCKER_COPY: Record<Blocker, { icon: IconName; title: string; detail: string; short: string; color: string; answer: string }> = {
  labels: {
    icon: 'page',
    title: 'Labels are hard to read',
    detail: 'Half of it is unpronounceable',
    short: 'labels',
    color: colors.muted,
    answer: 'One score, one line. I read the rest.',
  },
  compare: {
    icon: 'swaps',
    title: 'Too many products to compare',
    detail: 'Every aisle, every tub, every flavor',
    short: 'choices',
    color: colors.good,
    answer: 'One swap for each, the best I found.',
  },
  price: {
    icon: 'coin',
    title: 'Clean stuff costs more',
    detail: 'Or it looks that way',
    short: 'prices',
    color: colors.bad,
    answer: 'Every swap shows its price per serving.',
  },
  trust: {
    icon: 'shield',
    title: "I don't trust the marketing",
    detail: 'Every brand says it\'s the cleanest',
    short: 'hype',
    color: colors.caution,
    answer: 'I score the label, never the claims on the front.',
  },
  time: {
    icon: 'timer',
    title: 'No time to research',
    detail: "I'd rather be lifting",
    short: 'time',
    color: colors.muted,
    answer: 'One scan, a second each.',
  },
};

export function KindSwatch({ kind }: { kind: Kind }) {
  const k = KIND_COPY[kind];
  return <Swatch seed={k.seed} form={k.form} size="small" />;
}

const DOTS: Record<1 | 3 | 6, [number, number][]> = {
  1: [[12, 12]],
  3: [
    [12, 7],
    [7, 16],
    [17, 16],
  ],
  6: [
    [7, 6],
    [17, 6],
    [7, 12],
    [17, 12],
    [7, 18],
    [17, 18],
  ],
};

/** A workouts answer's icon (board 4): 1, 3 or 6 dots in a tinted circle, Sage when picked. */
export function DotsIcon({ dots, on }: { dots: 1 | 3 | 6; on: boolean }) {
  const color = on ? colors.good : colors.muted;
  return (
    <View style={[styles.dots, { backgroundColor: tint(color, on ? 0.16 : 0.12) }]}>
      <Svg width={22} height={22} viewBox="0 0 24 24">
        {DOTS[dots].map(([cx, cy]) => (
          <Circle key={`${cx}-${cy}`} cx={cx} cy={cy} r={dots === 6 ? 2.2 : 2.6} fill={color} />
        ))}
      </Svg>
    </View>
  );
}

/**
 * A weekly target's icon (board 5): its number in a tinted circle, or the barcode for every
 * label, Sage when picked.
 */
export function WeeklyIcon({ target, on }: { target: WeeklyTarget; on: boolean }) {
  const color = on ? colors.good : colors.muted;
  if (target === 'all') return <TintIcon icon="barcode" color={color} alpha={on ? 0.16 : 0.12} size={40} iconSize={20} strokeWidth={2} />;
  return (
    <View style={[styles.dots, { backgroundColor: tint(color, on ? 0.16 : 0.12) }]}>
      <Text kind="body" style={[styles.number, { color }]}>{target}</Text>
    </View>
  );
}

/** A gender's icon (onboarding v3 board 3): its letter, or the lock, in a tinted circle, Sage when picked. */
export function GenderIcon({ gender, on }: { gender: Gender; on: boolean }) {
  const color = on ? colors.good : colors.muted;
  const letter = GENDER_COPY[gender].letter;
  if (!letter) return <TintIcon icon="lock" color={color} alpha={on ? 0.16 : 0.12} size={40} iconSize={20} strokeWidth={2.2} />;
  return (
    <View style={[styles.dots, { backgroundColor: tint(color, on ? 0.16 : 0.12) }]}>
      <Text kind="body" style={[styles.number, { color }]}>{letter}</Text>
    </View>
  );
}

/** A blocker's icon (board 8): Sand when picked. */
export function BlockerIcon({ blocker, on }: { blocker: Blocker; on: boolean }) {
  return <TintIcon icon={BLOCKER_COPY[blocker].icon} color={on ? colors.caution : colors.muted} alpha={on ? 0.16 : 0.12} size={40} iconSize={20} strokeWidth={2.1} />;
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

/** The 26 px radio (board 3): an 8 px Sage ring around the background when picked, an outline when not. */
export function RadioDot({ on }: { on: boolean }) {
  return <View style={[styles.radio, on ? styles.radioOn : styles.boxOff]} />;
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
        <Text kind="body" style={type.rowTitle}>{title}</Text>
        <Text kind="body" style={[type.secondary, styles.detail]}>{detail}</Text>
      </View>
      <CheckBox on={on} />
    </Pressable>
  );
}

/**
 * A tile you tick (boards 3a to 4b): its own rounded card, lit Sage with a 2 px Sage edge and a
 * ticked box when picked. Still: the tap only changes the state. A radio tile (board 3) is one of
 * a group where only one is picked.
 */
export function PickTile({
  lead,
  title,
  detail,
  on,
  onPress,
  height = 60,
  radio = false,
  testID,
}: {
  lead: ReactNode;
  title: string;
  /** The line under the title; a tile with none centres its title (onboarding v3 board 3). */
  detail?: string;
  on: boolean;
  onPress: () => void;
  height?: number;
  radio?: boolean;
  testID?: string;
}) {
  return (
    <Pressable
      accessibilityRole={radio ? 'radio' : 'checkbox'}
      accessibilityState={radio ? { selected: on } : { checked: on }}
      accessibilityLabel={detail ? `${title}. ${detail}` : title}
      onPress={onPress}
      testID={testID}
      style={({ pressed }) => [styles.tile, { minHeight: height }, on && styles.tileOn, pressed && { opacity: 0.7 }]}
    >
      {lead}
      <View style={styles.text}>
        <Text kind="body" style={type.rowTitle}>{title}</Text>
        {detail ? <Text kind="body" style={[type.secondary, styles.detail]}>{detail}</Text> : null}
      </View>
      {radio ? <RadioDot on={on} /> : <CheckBox on={on} />}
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
  radio: { width: 26, height: 26, borderRadius: 13 },
  radioOn: { borderWidth: 8, borderColor: colors.good, backgroundColor: colors.background },
  dots: { width: 40, height: 40, borderRadius: 20, alignItems: 'center', justifyContent: 'center' },
  number: { fontFamily: fonts.manrope800, fontSize: 15, lineHeight: 20, fontVariant: ['tabular-nums'] },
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
