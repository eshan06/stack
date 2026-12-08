/**
 * Onboarding, "Your kind of stack." (approved M6 board 5): the estimate from the answers, worked
 * out on the phone from the kinds picked, the avoid list, the goals, and the catalog and rules in
 * use (src/core/estimate.ts). A typical product of each kind against its top swap: the stack's
 * Clean average week by week, and up to three label facts tied to the goals. When nothing can be
 * estimated, it says so and what a scan will check instead: never a made-up number.
 */
import { router } from 'expo-router';
import { useEffect } from 'react';
import { StyleSheet, Text, View } from 'react-native';

import { swapsBy, type EstimateFact } from '../../core/estimate';
import { bandFor } from '../../core/gains';
import type { Kind } from '../../core/onboarding';
import { shortDate } from '../../core/plans';
import { whenIdle } from '../../core/transitions';
import { useAccess } from '../../data/Access';
import { useAppState } from '../../data/AppState';
import { track } from '../../data/telemetry';
import { EstimateChart } from '../../features/onboarding/EstimateChart';
import { Frame } from '../../features/onboarding/Frame';
import { FACT_LOOK, GOAL_COPY, KIND_COPY, KindSwatch } from '../../features/onboarding/parts';
import { useEstimate } from '../../features/onboarding/useEstimate';
import { Card, PillButton, Row, RowText, TintIcon } from '../../ui/components';
import { Mascot } from '../../ui/Mascot';
import { bandColor, colors, fonts, tint, type, unbounded } from '../../ui/theme';

/** What a scan of each kind checks, for the screen without an estimate. */
const CHECKS: Record<Kind, string> = {
  powder: 'Clean and Gains, then cleaner swaps',
  bar: 'Clean and Gains, then cleaner swaps',
  shake: 'Clean and Gains, then cleaner swaps',
  preworkout: 'Clean, five safety checks, then cleaner swaps',
  other: 'Clean and five safety checks',
};

/** The accent mixed toward white, for small text on its own tint (the board's lighten()). */
function lighten(hex: string, t = 0.35): string {
  const c = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));
  return `#${c.map((v) => Math.round(v + (255 - v) * t).toString(16).padStart(2, '0').toUpperCase()).join('')}`;
}

function look(goal: EstimateFact['goal']) {
  return goal === 'avoid' || goal === 'other' ? FACT_LOOK[goal] : GOAL_COPY[goal];
}

export default function YourEstimate() {
  const { kinds, goals, finishOnboarding } = useAccess();
  const { avoidList } = useAppState();
  const estimate = useEstimate();

  useEffect(() => {
    track({ name: 'onboarding_step', props: { step: 'estimate' } });
  }, []);

  const go = () => {
    track({
      name: 'onboarding_answers',
      props: { kinds, avoid: [...avoidList.picked, ...avoidList.switchedOff.map((id) => `${id}-off`)], goals },
    });
    router.push('/paywall');
    void whenIdle(finishOnboarding);
  };

  const first = estimate?.path[0];
  const last = estimate?.path[estimate.path.length - 1];

  return (
    <Frame testID="onboarding-estimate" back={{ label: 'Back', onPress: () => router.back() }} footer={<PillButton label="Continue" onPress={go} testID="next" />}>
      <View>
        <View style={styles.mascot}>
          {estimate ? <Mascot width={84} face="huh" pose="tilt" /> : <Mascot width={84} face="flat" />}
        </View>
        <Text style={styles.title} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.85} accessibilityRole="header">
          Your kind of stack.
        </Text>
        <Text style={[type.body, styles.sub]} testID="estimate-by">
          {estimate ? swapsBy(estimate, shortDate) : kinds.length === 0 ? 'Nothing picked, so no estimate yet.' : 'Nothing to compare yet, so no estimate.'}
        </Text>
      </View>

      {estimate && first !== undefined && last !== undefined ? (
        <>
          <View style={styles.chartCard} testID="estimate-card">
            <View style={styles.chartHead}>
              <Text style={[type.label, { color: colors.good }]}>YOUR ESTIMATE</Text>
              <Text style={styles.range}>
                Clean <Text style={{ color: bandColor[bandFor(first)] }}>{first}</Text> to <Text style={{ color: colors.good }}>{last}</Text>
              </Text>
            </View>
            <View style={styles.chart}>
              <EstimateChart path={estimate.path} dates={estimate.dates} />
            </View>
          </View>
          {estimate.facts.length > 0 ? (
            <Card style={styles.facts}>
              {estimate.facts.map((f, i) => {
                const l = look(f.goal);
                return (
                  <View
                    key={f.goal}
                    style={[styles.fact, i > 0 && styles.divider]}
                    accessible
                    accessibilityLabel={`${f.title}. ${l.tag}. ${f.detail}`}
                    testID={`fact-${f.goal}`}
                  >
                    <TintIcon icon={l.icon} color={l.color} alpha={0.16} size={36} iconSize={18} strokeWidth={2.2} />
                    <View style={styles.factText}>
                      <View style={styles.factHead}>
                        <Text style={[type.rowTitle, styles.factTitle]}>{f.title}</Text>
                        <View style={[styles.tag, { backgroundColor: tint(l.color, 0.16) }]}>
                          <Text style={[styles.tagText, { color: lighten(l.color) }]}>{l.tag}</Text>
                        </View>
                      </View>
                      <Text style={[type.secondary, styles.factDetail]}>{f.detail}</Text>
                    </View>
                  </View>
                );
              })}
            </Card>
          ) : null}
          <Text style={[type.secondary, styles.note]}>
            <Text style={styles.noteHead}>How we got this:</Text> for each kind you take, the middle-scoring product in our catalog that has a better
            swap, against its top swap, at one of each a day. An estimate about products, not a promise about your body.
          </Text>
        </>
      ) : (
        <>
          <View style={styles.chartCard} testID="estimate-none">
            <Text style={type.label}>ONCE YOU SCAN</Text>
            <View style={styles.checks}>
              {kinds.length > 0 ? (
                kinds.map((k, i) => (
                  <Row key={k} first={i === 0} height={62}>
                    <KindSwatch kind={k} />
                    <RowText title={KIND_COPY[k].title} detail={CHECKS[k]} />
                  </Row>
                ))
              ) : (
                <Row first height={62}>
                  <TintIcon icon="barcode" color={colors.muted} alpha={0.12} size={40} iconSize={20} strokeWidth={2} />
                  <RowText title="Whatever you reach for first" detail="Bars, powders, shakes, pre-workouts" />
                </Row>
              )}
            </View>
          </View>
          <Text style={[type.secondary, styles.note]}>
            <Text style={styles.noteHead}>Why no estimate:</Text>{' '}
            {kinds.length === 0
              ? "it starts from the kinds you take, and none are picked. Every scan still gets its scores, and swaps where there's a better one."
              : "our swap catalog has nothing to compare these with yet. Every scan still gets its scores, and swaps where there's a better one."}
          </Text>
        </>
      )}
    </Frame>
  );
}

const styles = StyleSheet.create({
  // The board's mascot sits 16 from the screen's edge, level with the back button.
  mascot: { position: 'absolute', right: -4, top: -68 },
  title: { ...unbounded(20, 24, -0.4), color: colors.text, marginRight: 92 },
  sub: { marginTop: 8 },
  chartCard: { marginTop: 20, paddingTop: 14, paddingHorizontal: 16, paddingBottom: 6, borderRadius: 24, backgroundColor: colors.surface },
  chartHead: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'baseline', gap: 8 },
  range: { fontFamily: fonts.manrope800, fontSize: 13, lineHeight: 16, color: '#D9D8D4', fontVariant: ['tabular-nums'] },
  chart: { marginTop: 8, alignItems: 'center' },
  checks: { marginTop: 4 },
  facts: { marginTop: 14, paddingVertical: 2, paddingHorizontal: 16 },
  fact: { flexDirection: 'row', alignItems: 'flex-start', gap: 12, paddingVertical: 12 },
  divider: { borderTopWidth: 1, borderTopColor: colors.line },
  factText: { flex: 1, minWidth: 0 },
  factHead: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 },
  factTitle: { flexShrink: 1 },
  factDetail: { marginTop: 2 },
  tag: { flex: 0, height: 22, paddingHorizontal: 8, borderRadius: 999, justifyContent: 'center' },
  tagText: { fontFamily: fonts.manrope800, fontSize: 11 },
  note: { marginTop: 14, lineHeight: 19 },
  noteHead: { fontFamily: fonts.manrope800, color: '#D9D8D4' },
});
