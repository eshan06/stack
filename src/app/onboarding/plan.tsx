/**
 * Onboarding, "Building your stack" then "Your plan is ready" (approved commit-version boards 12
 * and 13), one route in two phases, so nothing is taken off the stack of screens while it fades.
 *
 * Building: the answers tick off one by one as a bar fills over about 3 seconds, then the plan
 * shows by itself. The estimate behind it was worked out while the questions were read
 * (useEstimate.ts); the bar is the one moving thing in onboarding, and with Reduce Motion it
 * shows full at once.
 *
 * The plan: the stack's Clean target, then each answer said back with what stack does with it,
 * the weekly target first, including what the swaps really save on prices when "Clean stuff
 * costs more" was picked. Back goes to "stack creates long-term results", past Building.
 */
import { router } from 'expo-router';
import { useEffect, useState } from 'react';
import { StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import Animated, { Easing, FadeIn, useAnimatedStyle, useReducedMotion, useSharedValue, withTiming } from 'react-native-reanimated';
import Svg, { Circle, Path } from 'react-native-svg';

import { shortDate } from '../../core/plans';
import { useAccess } from '../../data/Access';
import { useAppState } from '../../data/AppState';
import { buildingRows, planRows, type BuildingRow, type PlanRow } from '../../features/onboarding/answers';
import { Frame } from '../../features/onboarding/Frame';
import { useEstimate } from '../../features/onboarding/useEstimate';
import { useStep } from '../../features/onboarding/useStep';
import { Card, PillButton, TintIcon } from '../../ui/components';
import { Icon } from '../../ui/Icon';
import { Mascot } from '../../ui/Mascot';
import { colors, fonts, tint, type, unbounded } from '../../ui/theme';

/** How long the bar takes to fill. */
const BUILD_MS = 3000;
/** How long the full bar stays before the plan shows: long enough to see every row ticked. */
const HOLD_MS = 600;
/** With Reduce Motion the bar is full at once; this long to read it before the plan shows. */
const STILL_MS = 1400;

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
        router.push('/onboarding/result');
      }}
    />
  );
}

// ---------------------------------------------------------------- 12. Building your stack

function Building({ onDone }: { onDone: () => void }) {
  const access = useAccess();
  const { catalog } = useAppState();
  const reduceMotion = useReducedMotion();
  const rows = buildingRows(access, catalog.products.length);
  // A phone as short as an SE (Welcome's rule) tightens the spacing so nothing hides under the footer.
  const small = useWindowDimensions().height < 740;
  const [pct, setPct] = useState(reduceMotion ? 100 : 0);
  const fill = useSharedValue(reduceMotion ? 1 : 0);

  useEffect(() => {
    if (reduceMotion) {
      const done = setTimeout(onDone, STILL_MS);
      return () => clearTimeout(done);
    }
    fill.value = withTiming(1, { duration: BUILD_MS, easing: Easing.linear });
    const start = Date.now();
    let done: ReturnType<typeof setTimeout> | undefined;
    const tick = setInterval(() => {
      const next = Math.min(100, Math.floor(((Date.now() - start) / BUILD_MS) * 100));
      setPct(next);
      if (next >= 100) {
        clearInterval(tick);
        done = setTimeout(onDone, HOLD_MS);
      }
    }, 30);
    return () => {
      clearInterval(tick);
      if (done) clearTimeout(done);
    };
    // Once, as Building shows.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const bar = useAnimatedStyle(() => ({ width: `${fill.value * 100}%` }));

  return (
    <Frame testID="onboarding-building" contentStyle={styles.buildingContent}>
      <View style={[styles.buildingMascot, small && styles.buildingMascotSmall]}>
        <Mascot width={small ? 72 : 96} face="down" />
      </View>
      <View accessible accessibilityRole="header" accessibilityLabel={`Building your stack. ${pct}%`}>
        <Text style={[styles.pct, small && styles.pctSmall]} testID="building-pct">
          {pct}%
        </Text>
        <Text style={styles.buildingTitle}>Building your stack.</Text>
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
      <Text style={[type.secondary, styles.caption, small && styles.captionSmall]}>{"Reading labels so you don't have to."}</Text>
      <Card style={[styles.buildingCard, small && styles.buildingCardSmall]}>
        {rows.map((r, i) => (
          <BuildRow key={r.key} row={r} first={i === 0} state={rowState(i, rows.length, pct)} />
        ))}
      </Card>
    </Frame>
  );
}

/** Row `i` of `n` ticks off as the bar passes its share; the first not yet ticked is the one being worked on. */
function rowState(i: number, n: number, pct: number): 'done' | 'now' | 'later' {
  const doneAt = ((i + 1) / n) * 100;
  if (pct >= doneAt) return 'done';
  return pct >= (i / n) * 100 ? 'now' : 'later';
}

function BuildRow({ row, first, state }: { row: BuildingRow; first: boolean; state: 'done' | 'now' | 'later' }) {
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
        <Svg width={24} height={24} viewBox="0 0 24 24">
          <Circle cx={12} cy={12} r={10} fill="none" stroke={colors.line} strokeWidth={3} />
          <Path d="M12 2 A10 10 0 0 1 21.5 15" fill="none" stroke={colors.good} strokeWidth={3} strokeLinecap="round" />
        </Svg>
      ) : (
        <View style={styles.laterMark} />
      )}
      <View style={styles.rowText}>
        <Text style={[type.rowTitle, state === 'later' && styles.later]}>{row.title}</Text>
        <Text style={[type.secondary, styles.rowDetail]}>{detail}</Text>
      </View>
    </View>
  );
}

// ---------------------------------------------------------------- 13. Your plan is ready

const TONE: Record<PlanRow['color'], string> = { good: colors.good, caution: colors.caution, bad: colors.bad, muted: colors.muted };

function Ready({ progress, onNext }: { progress: number; onNext: () => void }) {
  const access = useAccess();
  const estimate = useEstimate();
  const rows = planRows(access, estimate, new Date());
  const target = estimate && estimate.swaps.length > 0 ? estimate : null;
  // A phone as short as an SE (Welcome's rule) tightens the spacing so nothing hides under the footer.
  const small = useWindowDimensions().height < 740;

  return (
    <Frame
      testID="onboarding-plan"
      back={{ label: 'Back', onPress: () => router.back() }}
      progress={progress}
      footer={<PillButton label="See my target" onPress={onNext} testID="next" />}
    >
      <Animated.View entering={FadeIn.duration(240)}>
        <View style={styles.readyMark}>
          <Icon name="check" size={22} color={colors.background} strokeWidth={3} />
        </View>
        <Text style={[type.screenTitle, styles.center, styles.readyTitle]} accessibilityRole="header">
          Your plan is ready.
        </Text>
        {target ? (
          <View style={styles.pillRow}>
            <View style={styles.pill} accessible testID="plan-target">
              <Text style={styles.pillText}>
                Clean {target.path[0]} to {target.path[target.path.length - 1]} by {shortDate(target.dates[target.dates.length - 1])}
              </Text>
            </View>
          </View>
        ) : null}
        <Text style={[type.label, styles.planLabel, small && styles.planLabelSmall]}>{"WHAT YOU TOLD ME, WHAT I'LL DO"}</Text>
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
                <Text style={type.rowTitle}>{r.said}</Text>
                <Text style={[type.secondary, styles.planDetail]}>{r.does}</Text>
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
  pct: { ...unbounded(56, 56, -2.24), color: colors.text, textAlign: 'center', marginTop: 23, fontVariant: ['tabular-nums'] },
  pctSmall: { marginTop: 12 },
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
  pillRow: { marginTop: 14, alignItems: 'center' },
  pill: { height: 34, paddingHorizontal: 14, borderRadius: 999, backgroundColor: tint(colors.good, 0.12), justifyContent: 'center' },
  pillText: { fontFamily: fonts.manrope800, fontSize: 14, color: colors.good, fontVariant: ['tabular-nums'] },
  planLabel: { marginTop: 29 },
  planLabelSmall: { marginTop: 18 },
  planCard: { marginTop: 10, paddingHorizontal: 16, paddingVertical: 2 },
  planRow: { flexDirection: 'row', alignItems: 'flex-start', gap: 12, minHeight: 62, paddingVertical: 12 },
  planRowSmall: { minHeight: 58, paddingVertical: 10 },
});
