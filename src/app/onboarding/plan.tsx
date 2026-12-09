/**
 * Onboarding, "Building your stack" then "Your plan is ready" (approved commit-version boards 12
 * and 13), one route in two phases, so nothing is taken off the stack of screens while it fades.
 *
 * Building: the answers tick off one by one as a bar fills over about 3 seconds, each row's
 * circle filling all the way round before its tick shows, then the plan shows by itself. The
 * estimate behind it was worked out while the questions were read (useEstimate.ts). The bar and
 * the circles are the one moving thing in onboarding (timing in building.ts), and with Reduce
 * Motion they show full at once.
 *
 * The plan (onboarding v3 board 15): the why said back, then the hero, the stack's Clean score today
 * (a placeholder for the beta) in Sand and after every swap (real) in Sage, then the answers said
 * back with what stack does with each, the weekly target first and only the leading worry, with
 * what the swaps really save on prices when "Clean stuff costs more" was picked. Back goes to
 * "stack creates long-term results", past Building.
 */
import { useNavigation, type NativeStackNavigationProp } from 'expo-router';
import { memo, useEffect, useState } from 'react';
import { StyleSheet, useWindowDimensions, View } from 'react-native';
import Animated, {
  cancelAnimation,
  Easing,
  FadeIn,
  useAnimatedProps,
  useAnimatedReaction,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withTiming,
  type SharedValue,
} from 'react-native-reanimated';
import Svg, { Circle } from 'react-native-svg';
import { scheduleOnRN } from 'react-native-worklets';

import { useAccess } from '../../data/Access';
import { useAppState } from '../../data/AppState';
import { buildingRows, planRows, planTarget, planWhy, type BuildingRow, type PlanRow } from '../../features/onboarding/answers';
import { BUILD_MS, HOLD_MS, percentOf, rowFill, rowState, START_FALLBACK_MS, STILL_MS, type RowState } from '../../features/onboarding/building';
import { Frame } from '../../features/onboarding/Frame';
import { useEstimate } from '../../features/onboarding/useEstimate';
import { useStep } from '../../features/onboarding/useStep';
import { Card, PillButton, TintIcon } from '../../ui/components';
import { Icon } from '../../ui/Icon';
import { Mascot } from '../../ui/Mascot';
import { colors, fonts, type, unbounded, unboundedFigures } from '../../ui/theme';
import { nav } from '../../ui/nav';
import { Text, useAccessibilityText } from '../../ui/Text';

export default function YourPlan() {
  const [phase, setPhase] = useState<'building' | 'ready'>('building');
  const building = useStep('building', phase === 'building');
  const plan = useStep('plan', phase === 'ready');

  if (phase === 'building') {
    return (
      <Building
        onDone={() => {
          building.advance();
          setPhase('ready');
        }}
      />
    );
  }
  return (
    <Ready
      progress={plan.progress}
      onNext={() => {
        plan.advance();
        nav.push('/onboarding/result');
      }}
    />
  );
}

// ---------------------------------------------------------------- 12. Building your stack

function Building({ onDone }: { onDone: () => void }) {
  const access = useAccess();
  const { catalog } = useAppState();
  const reduceMotion = useReducedMotion();
  const navigation = useNavigation<NativeStackNavigationProp<Record<string, object | undefined>>>();
  const rows = buildingRows(access, catalog.products.length);
  // A phone as short as an SE (Welcome's rule) tightens the spacing so nothing hides under the footer.
  const small = useWindowDimensions().height < 740;
  const [pct, setPct] = useState(reduceMotion ? 100 : 0);
  // The one clock: the bar, every circle and the percentage are read from it (building.ts).
  const progress = useSharedValue(reduceMotion ? 1 : 0);

  // The percentage and the rows' ticks follow the progress, once per whole percent.
  useAnimatedReaction(
    () => percentOf(progress.value),
    (now, before) => {
      if (now !== before) scheduleOnRN(setPct, now);
    },
  );

  useEffect(() => {
    if (reduceMotion) {
      const done = setTimeout(onDone, STILL_MS);
      return () => clearTimeout(done);
    }
    let started = false;
    let left = false;
    let done: ReturnType<typeof setTimeout> | undefined;
    const filled = () => {
      if (!left) done = setTimeout(onDone, HOLD_MS);
    };
    const start = () => {
      if (started || left) return;
      started = true;
      // The plan waits for the bar itself to be full, not for a timer that might run ahead of it.
      progress.set(
        withTiming(1, { duration: BUILD_MS, easing: Easing.linear }, (finished) => {
          if (finished) scheduleOnRN(filled);
        }),
      );
    };
    // Building fades in over "stack creates long-term results": start once it has, so the first
    // circle fills where it can be seen. A screen that shows with no fade starts a moment later.
    const unsubscribe = navigation.addListener('transitionEnd', (e) => {
      if (!e.data.closing) start();
    });
    const fallback = setTimeout(start, START_FALLBACK_MS);
    return () => {
      left = true;
      unsubscribe();
      clearTimeout(fallback);
      if (done) clearTimeout(done);
      cancelAnimation(progress);
    };
    // Once, as Building shows.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const bar = useAnimatedStyle(() => ({ width: `${progress.value * 100}%` }));

  return (
    <Frame testID="onboarding-building" contentStyle={styles.buildingContent}>
      <View style={[styles.buildingMascot, small && styles.buildingMascotSmall]}>
        <Mascot width={small ? 72 : 96} face="down" />
      </View>
      <View accessible accessibilityRole="header" accessibilityLabel={`Building your stack. ${pct}%`}>
        <Text kind="score" style={[styles.pct, small && styles.pctSmall]} testID="building-pct">
          {pct}%
        </Text>
        <Text kind="title" style={styles.buildingTitle}>Building your stack.</Text>
      </View>
      <View
        style={[styles.buildBar, small && styles.buildBarSmall]}
        accessible
        accessibilityRole="progressbar"
        accessibilityLabel="Building your stack"
        accessibilityValue={{ min: 0, max: 100, now: pct }}
      >
        <Animated.View style={[styles.buildFill, bar]} />
      </View>
      <Text kind="body" style={[type.secondary, styles.caption, small && styles.captionSmall]}>{"Reading labels so you don't have to."}</Text>
      <Card style={[styles.buildingCard, small && styles.buildingCardSmall]}>
        {rows.map((r, i) => (
          <BuildRow key={r.key} row={r} first={i === 0} state={rowState(i, rows.length, pct)} index={i} count={rows.length} progress={progress} />
        ))}
      </Card>
    </Frame>
  );
}

/** The working circle's radius and the length of its ring, in its 24 by 24 box. */
const RING_R = 10;
const RING_LENGTH = 2 * Math.PI * RING_R;

const AnimatedCircle = Animated.createAnimatedComponent(Circle);

const BuildRow = memo(function BuildRow({
  row,
  first,
  state,
  index,
  count,
  progress,
}: {
  row: BuildingRow;
  first: boolean;
  state: RowState;
  index: number;
  count: number;
  progress: SharedValue<number>;
}) {
  const detail = (state === 'done' && row.done) || (state === 'now' && row.now) || row.detail;
  const said = state === 'done' ? 'Done' : state === 'now' ? 'In progress' : 'Up next';
  return (
    <View
      style={[styles.buildRow, !first && styles.divider]}
      accessible
      accessibilityLabel={detail === said ? `${row.title}. ${detail}` : `${row.title}. ${detail}. ${said}`}
      testID={`building-${row.key}`}
    >
      {state === 'done' ? (
        <View style={styles.doneMark}>
          <Icon name="check" size={14} color={colors.background} strokeWidth={3} />
        </View>
      ) : state === 'now' ? (
        <WorkingRing index={index} count={count} progress={progress} />
      ) : (
        <View style={styles.laterMark} />
      )}
      <View style={styles.rowText}>
        <Text kind="body" style={[type.rowTitle, state === 'later' && styles.later]}>{row.title}</Text>
        <Text kind="body" style={[type.secondary, styles.rowDetail]}>{detail}</Text>
      </View>
    </View>
  );
});

/** The row being worked on: its ring fills clockwise from the top, all the way round, on the UI thread. */
function WorkingRing({ index, count, progress }: { index: number; count: number; progress: SharedValue<number> }) {
  const arc = useAnimatedProps(() => {
    const fill = rowFill(index, count, progress.value);
    // A round cap would show a dot before the ring starts, so nothing shows until it does.
    return { strokeDashoffset: RING_LENGTH * (1 - fill), strokeOpacity: fill > 0 ? 1 : 0 };
  });
  return (
    <Svg width={24} height={24} viewBox="0 0 24 24">
      <Circle cx={12} cy={12} r={RING_R} fill="none" stroke={colors.line} strokeWidth={3} />
      <AnimatedCircle
        cx={12}
        cy={12}
        r={RING_R}
        fill="none"
        stroke={colors.good}
        strokeWidth={3}
        strokeLinecap="round"
        strokeDasharray={[RING_LENGTH, RING_LENGTH]}
        transform="rotate(-90 12 12)"
        animatedProps={arc}
      />
    </Svg>
  );
}

// ---------------------------------------------------------------- 13. Your plan is ready

const TONE: Record<PlanRow['color'], string> = { good: colors.good, caution: colors.caution, bad: colors.bad, muted: colors.muted };

function Ready({ progress, onNext }: { progress: number; onNext: () => void }) {
  const access = useAccess();
  const estimate = useEstimate();
  const rows = planRows(access, estimate, new Date());
  const why = planWhy(access.why);
  const target = planTarget(estimate);
  // A phone as short as an SE (Welcome's rule) tightens the spacing so nothing hides under the footer.
  const small = useWindowDimensions().height < 740;
  const big = useAccessibilityText();

  return (
    <Frame
      testID="onboarding-plan"
      back={{ label: 'Back', onPress: () => nav.back() }}
      progress={progress}
      footer={<PillButton label="See my target" onPress={onNext} testID="next" />}
    >
      <Animated.View entering={FadeIn.duration(240)}>
        <View style={styles.readyMark}>
          <Icon name="check" size={22} color={colors.background} strokeWidth={3} />
        </View>
        <Text kind="title" style={[type.screenTitle, styles.center, styles.readyTitle]} accessibilityRole="header">
          Your plan is ready.
        </Text>
        {why ? (
          <Text kind="body" style={[type.body, styles.why, small && styles.whySmall]} lineBreakStrategyIOS="push-out" testID="plan-why">
            {why.before}
            <Text kind="body" style={styles.whyBold}>{why.bold}</Text>
            {why.after}
          </Text>
        ) : null}
        {target ? (
          <View
            style={[styles.hero, small && styles.heroSmall]}
            accessible
            accessibilityLabel={`Your stack's Clean score: ${target.before} typical today, ${target.after} yours by ${target.by}. ${target.swaps}`}
            testID="plan-target"
          >
            <Card style={styles.heroCard}>
              <Text kind="label" style={[type.label, styles.center]}>{"YOUR STACK'S CLEAN SCORE"}</Text>
              <View style={styles.heroRow}>
                <View style={[styles.heroSide, big && styles.heroSideBig]}>
                  <Text kind="score" style={[styles.heroNumber, { color: colors.caution }]}>{target.before}</Text>
                  <Text kind="body" style={[type.secondary, styles.heroCaption, big && styles.center]}>Typical today</Text>
                </View>
                <View style={styles.heroArrow}>
                  <Icon name="arrow" size={22} color={colors.muted} strokeWidth={2.2} />
                </View>
                <View style={[styles.heroSide, big && styles.heroSideBig]}>
                  <Text kind="score" style={[styles.heroNumber, { color: colors.good }]}>{target.after}</Text>
                  <Text kind="body" style={[type.secondary, styles.heroCaption, big && styles.center]}>Yours by {target.by}</Text>
                </View>
              </View>
              <Text kind="body" style={[type.secondary, styles.center, styles.heroSwaps]}>{target.swaps}</Text>
            </Card>
          </View>
        ) : null}
        <Text kind="label" style={[type.label, styles.planLabel, small && styles.planLabelSmall]}>{"WHAT YOU TOLD ME, WHAT I'LL DO"}</Text>
        <Card style={styles.planCard}>
          {rows.map((r, i) => (
            <View
              key={r.key}
              style={[styles.planRow, small && styles.planRowSmall, i > 0 && styles.divider]}
              accessible
              accessibilityLabel={`${r.said}. ${r.does}`}
              testID={`plan-${r.key}`}
            >
              <TintIcon icon={r.icon} color={TONE[r.color]} alpha={0.16} size={36} iconSize={18} strokeWidth={2.2} />
              <View style={styles.rowText}>
                <Text kind="body" style={type.rowTitle}>{r.said}</Text>
                <Text kind="body" style={[type.secondary, styles.planDetail]}>{r.does}</Text>
              </View>
            </View>
          ))}
        </Card>
      </Animated.View>
    </Frame>
  );
}

const styles = StyleSheet.create({
  // Building sits on the board's 390 by 844 frame: the mascot 96 down, the card 444 down.
  buildingContent: { alignItems: 'stretch' },
  buildingMascot: { marginTop: 43, alignItems: 'center' },
  buildingMascotSmall: { marginTop: 8 },
  pct: { ...unboundedFigures(56, 56, -2.24, { above: 23 }), color: colors.text, textAlign: 'center', fontVariant: ['tabular-nums'] },
  pctSmall: unboundedFigures(56, 56, -2.24, { above: 12 }),
  buildingTitle: { ...unbounded(22, 26, -0.44), color: colors.text, textAlign: 'center', marginTop: 14 },
  buildBar: { marginTop: 34, marginHorizontal: 8, height: 8, borderRadius: 999, backgroundColor: colors.line, overflow: 'hidden' },
  buildBarSmall: { marginTop: 24 },
  buildFill: { height: '100%', borderRadius: 999, backgroundColor: colors.good },
  caption: { marginTop: 14, textAlign: 'center' },
  captionSmall: { marginTop: 12 },
  buildingCard: { marginTop: 38, paddingHorizontal: 16, paddingVertical: 4 },
  buildingCardSmall: { marginTop: 22 },
  buildRow: { flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 50, paddingVertical: 10 },
  divider: { borderTopWidth: 1, borderTopColor: colors.line },
  doneMark: { width: 24, height: 24, borderRadius: 12, backgroundColor: colors.good, alignItems: 'center', justifyContent: 'center' },
  laterMark: { width: 24, height: 24, borderRadius: 12, borderWidth: 2, borderColor: colors.line },
  rowText: { flex: 1, minWidth: 0 },
  rowDetail: { marginTop: 1 },
  planDetail: { marginTop: 2 },
  later: { color: colors.muted },
  readyMark: { alignSelf: 'center', width: 40, height: 40, borderRadius: 20, backgroundColor: colors.good, alignItems: 'center', justifyContent: 'center' },
  center: { textAlign: 'center' },
  readyTitle: { marginTop: 14 },
  // The why, centred under the title (onboarding v3 board 15), its reason in bold.
  why: { marginTop: 10, marginHorizontal: 12, textAlign: 'center' },
  whySmall: { marginTop: 8 },
  // The hero: Clean today, an arrow, Clean after the swaps, 44 high figures in Sand and Sage.
  hero: { marginTop: 24 },
  heroSmall: { marginTop: 16 },
  heroCard: { paddingTop: 16, paddingBottom: 15, paddingHorizontal: 16 },
  heroRow: { marginTop: 10, flexDirection: 'row', justifyContent: 'center', alignItems: 'flex-start', gap: 18 },
  heroSide: { alignItems: 'center' },
  // At the accessibility sizes each side takes half the card, so its caption wraps inside it.
  heroSideBig: { flex: 1 },
  heroArrow: { marginTop: 11 },
  heroNumber: { ...unboundedFigures(44, 44, -1.76), fontVariant: ['tabular-nums'] },
  heroCaption: { marginTop: 6 },
  heroSwaps: { marginTop: 12 },
  whyBold: { fontFamily: fonts.manrope800, color: colors.text },
  planLabel: { marginTop: 29 },
  planLabelSmall: { marginTop: 18 },
  planCard: { marginTop: 10, paddingHorizontal: 16, paddingVertical: 2 },
  planRow: { flexDirection: 'row', alignItems: 'flex-start', gap: 12, minHeight: 62, paddingVertical: 12 },
  planRowSmall: { minHeight: 58, paddingVertical: 10 },
});
