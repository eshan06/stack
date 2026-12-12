/**
 * Onboarding, "Here's what a scan shows" (approved M6 board 2, onboarding v2 board 2): one real
 * bar, scored by the engine and rules in use right now, with its three biggest deductions, after
 * the gender (onboarding v3 board 3) and before the other questions. The mascot side-eyes it.
 */
import { LinearGradient } from 'expo-linear-gradient';
import { useMemo } from 'react';
import { StyleSheet, View } from 'react-native';

import { catchLine, demoScan, DEMO_VERDICT } from '../../core/demoScan';
import { useAppState } from '../../data/AppState';
import { Frame, Heading } from '../../features/onboarding/Frame';
import { useStep } from '../../features/onboarding/useStep';
import { Card, PillButton, Row, TintIcon } from '../../ui/components';
import { gainsLine, signed } from '../../ui/copy';
import { Mascot } from '../../ui/Mascot';
import { Dot, Points } from '../../ui/parts';
import { bandColor, colors, fonts, tint, type, unbounded } from '../../ui/theme';
import { nav } from '../../ui/nav';
import { Text } from '../../ui/Text';

export default function ScanDemo() {
  const { rules } = useAppState();
  const demo = useMemo(() => demoScan(rules), [rules]);

  const { progress, advance } = useStep('scan');

  const next = (
    <PillButton
      label="Next"
      onPress={() => {
        advance();
        nav.push('/onboarding/workouts');
      }}
      testID="next"
    />
  );
  if (!demo) {
    // Only a rules change that stops scoring this bar gets here; the step is skipped rather than faked.
    return (
      <Frame back={{ label: 'Back', onPress: () => nav.back() }} progress={progress} footer={next} testID="onboarding-scan">
        <Heading title="Here's what a scan shows." body="Two scores from the label, and every flag with why." />
      </Frame>
    );
  }
  const { clean, gains } = demo;
  const color = bandColor[clean.band];

  return (
    <Frame back={{ label: 'Back', onPress: () => nav.back() }} progress={progress} footer={next} testID="onboarding-scan">
      <Heading title="Here's what a scan shows." body="A real bar, scored with the public method. Every flag says why, with its sources." />
      <View style={styles.card} testID="demo-card">
        <LinearGradient pointerEvents="none" colors={[tint(color, 0.22), tint(colors.surface, 0)]} style={styles.glow} />
        <View style={styles.hero}>
          <Mascot width={76} face={clean.band === 'bad' ? 'side-eye' : 'default'} lid={color} />
          <View
            style={styles.text}
            accessible
            accessibilityLabel={`Clean score ${clean.score} out of 100. ${DEMO_VERDICT[clean.band]}`}
            testID="demo-clean"
          >
            <Text kind="label" style={type.label}>CLEAN SCORE</Text>
            <Text kind="score" style={[styles.score, { color }]}>{clean.score}</Text>
            <Text kind="title" style={styles.verdict}>{DEMO_VERDICT[clean.band]}</Text>
          </View>
        </View>
        <Text kind="body" style={[type.secondary, styles.name]}>ON Deliciously Whipped Protein Snack</Text>
        <View style={styles.gains} accessible accessibilityLabel={`Gains ${gains.score}. ${gainsLine(gains, 20)}`}>
          <TintIcon icon="dumbbell" color={bandColor[gains.band]} alpha={0.16} size={36} iconSize={18} />
          <View style={styles.text}>
            <Text kind="body" style={styles.gainsTitle}>Gains {gains.score}</Text>
            <Text kind="body" style={type.secondary}>{gainsLine(gains, 20)}</Text>
          </View>
        </View>
        <Text kind="label" style={[type.label, styles.catchLabel]}>THE CATCH</Text>
        <Card style={styles.catch}>
          {demo.catch.map((f, i) => {
            const c = f.standardPoints >= 10 ? colors.bad : colors.caution;
            return (
              <Row key={f.rule.id} first={i === 0}>
                <Dot color={c} />
                <View style={styles.text}>
                  <Text kind="body" style={type.rowTitle}>{f.rule.title}</Text>
                  <Text kind="body" style={type.secondary}>{catchLine(f)}</Text>
                </View>
                <Points text={signed(-f.standardPoints)} color={c} />
              </Row>
            );
          })}
        </Card>
      </View>
    </Frame>
  );
}

const styles = StyleSheet.create({
  card: { marginTop: 36, borderRadius: 24, backgroundColor: colors.surface, overflow: 'hidden', paddingBottom: 6 },
  glow: { position: 'absolute', left: 0, right: 0, top: 0, height: 170 },
  hero: { flexDirection: 'row', alignItems: 'center', gap: 14, paddingTop: 18, paddingHorizontal: 16 },
  text: { flex: 1, minWidth: 0 },
  score: { ...unbounded(52, 54, -2.08), marginTop: 2, fontVariant: ['tabular-nums'] },
  verdict: { ...unbounded(16, 20, -0.16), marginTop: 6, color: colors.text },
  name: { paddingHorizontal: 16, marginTop: 8 },
  gains: { marginTop: 14, marginHorizontal: 14, paddingVertical: 10, paddingHorizontal: 12, borderRadius: 14, backgroundColor: colors.surface2, flexDirection: 'row', alignItems: 'center', gap: 12 },
  gainsTitle: { fontFamily: fonts.manrope800, fontSize: 15, lineHeight: 20, color: colors.text },
  catchLabel: { marginTop: 16, marginHorizontal: 16 },
  catch: { backgroundColor: 'transparent', paddingHorizontal: 16 },
});
