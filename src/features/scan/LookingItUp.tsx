/**
 * Approved design 2: the sheet between the beep and the result. Each step ticks off as it
 * really happens, so a slow lookup never looks frozen.
 */
import { useEffect } from 'react';
import { StyleSheet, View } from 'react-native';
import Animated, {
  cancelAnimation,
  Easing,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withRepeat,
  withTiming,
} from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { formatBarcode, type NormalizedBarcode } from '../../core/barcode';
import { TintIcon } from '../../ui/components';
import { colors, fonts, layout, type } from '../../ui/theme';
import { Text } from '../../ui/Text';

export type LookupStep = 'finding' | 'scoring' | 'done';

const STEPS: { id: Exclude<LookupStep, 'done'> | 'read'; text: string }[] = [
  { id: 'read', text: 'Barcode read' },
  { id: 'finding', text: 'Finding its label' },
  { id: 'scoring', text: 'Working out both scores' },
];

function stateOf(stepIndex: number, current: LookupStep): 'done' | 'now' | 'next' {
  const currentIndex = current === 'finding' ? 1 : current === 'scoring' ? 2 : 3;
  if (stepIndex < currentIndex) return 'done';
  return stepIndex === currentIndex ? 'now' : 'next';
}

export function Spinner() {
  const reduceMotion = useReducedMotion();
  const turn = useSharedValue(0);
  useEffect(() => {
    turn.value = 0;
    turn.value = withRepeat(withTiming(1, { duration: reduceMotion ? 2400 : 800, easing: Easing.linear }), -1);
    return () => cancelAnimation(turn);
  }, [turn, reduceMotion]);
  const style = useAnimatedStyle(() => ({ transform: [{ rotate: `${turn.value * 360}deg` }] }));
  return <Animated.View style={[styles.spinner, style]} />;
}

export function StepMark({ state }: { state: 'done' | 'now' | 'next' }) {
  if (state === 'done') return <TintIcon icon="check" alpha={0.18} size={22} iconSize={13} strokeWidth={3} />;
  return <View style={styles.mark}>{state === 'now' ? <Spinner /> : <View style={styles.dot} />}</View>;
}

export function LookingItUp({ barcode, step, scoring = 'Working out both scores' }: { barcode: NormalizedBarcode; step: LookupStep; scoring?: string }) {
  const insets = useSafeAreaInsets();
  return (
    <View
      accessibilityRole="summary"
      accessibilityLiveRegion="polite"
      style={[styles.sheet, { paddingBottom: insets.bottom + 30 }]}
      testID="looking-it-up"
    >
      <View style={styles.headRow}>
        <Text kind="label" style={type.label}>LOOKING IT UP</Text>
        <View style={styles.chip}>
          <Text kind="body" style={styles.chipText}>{barcode.format}</Text>
        </View>
      </View>
      <Text kind="title" style={styles.code} accessibilityLabel={`Barcode ${barcode.code.split('').join(' ')}`}>
        {formatBarcode(barcode)}
      </Text>
      <View style={styles.steps}>
        {STEPS.map((s, i) => {
          const state = stateOf(i, step);
          return (
            <View key={s.id} style={styles.step}>
              <StepMark state={state} />
              <Text kind="body" style={[styles.stepText, state === 'next' && { color: colors.muted }]}>{s.id === 'scoring' ? scoring : s.text}</Text>
            </View>
          );
        })}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  sheet: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
    paddingTop: 22,
    paddingHorizontal: layout.side,
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    backgroundColor: colors.surface,
  },
  headRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  chip: {
    height: 24,
    paddingHorizontal: 10,
    borderRadius: 999,
    backgroundColor: colors.surface2,
    justifyContent: 'center',
  },
  chipText: { fontFamily: fonts.manrope800, fontSize: 12, color: colors.muted },
  code: {
    marginTop: 6,
    fontFamily: fonts.manrope800,
    fontSize: 22,
    lineHeight: 30,
    letterSpacing: 0.88,
    color: colors.text,
    fontVariant: ['tabular-nums'],
  },
  steps: { marginTop: 16, paddingTop: 10, borderTopWidth: 1, borderTopColor: colors.line },
  step: { flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 44 },
  stepText: { fontFamily: fonts.manrope700, fontSize: 15, color: colors.text },
  mark: { width: 22, height: 22, alignItems: 'center', justifyContent: 'center' },
  dot: { width: 8, height: 8, borderRadius: 999, backgroundColor: colors.line },
  spinner: {
    width: 18,
    height: 18,
    borderRadius: 999,
    borderWidth: 2.5,
    borderColor: colors.line,
    borderTopColor: colors.text,
  },
});
